# Compellio Registry and CellTrace API

## Registry adapter

`backend/registry/client.js` is the server-side adapter to the Compellio Registry API. It uses the documented TAR routes:

| Action | Route | Purpose |
| --- | --- | --- |
| Create TAR | `POST /api/v1/TAR` | Register the initial JSON-LD passport |
| Read latest TAR | `GET /api/v1/TAR/{id}` | Read the current passport and version |
| Update TAR | `PUT /api/v1/TAR/{id}` | Publish an inspection or repair as a new version of the same TAR |
| Read one version | `GET /api/v1/TAR/version/{id}:{version}` | Read the version metadata and checksum |
| Read raw version | `GET /api/v1/TAR/version/raw/{id}:{version}` | Verify the stored payload bytes against the checksum |

The adapter requires EIP-155 TAR IDs and checks that the Registry returns the requested ID/version and that its SHA-256 checksum matches the raw version payload. This verifies the Registry API readback and reported checksum; it is not an independent smart-contract checksum read.

For the local demo, Docker Compose gives `celltrace-api` the internal URL `http://registry-api:8080`. The host-side bootstrap script uses `http://127.0.0.1:6061`. The Registry has no API key configured in this local setup. Any future hosted credential must remain server-side.

## CellTrace HTTP API

Base URL: `http://127.0.0.1:3000`. JSON request bodies are limited to 256 KB. Errors return `{ "error": { "code", "message", "requestId" } }`.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET /health/live` | — | Process liveness |
| `GET /health/ready` | — | PostgreSQL readiness |
| `POST /api/v1/passports` | `{ "modelId", "serialNumber", "manufacturingYear" }` | Creates a unit passport TAR after validating the identity and production year (1990 through current UTC year) |
| `GET /api/v1/passports/{batteryId}` | — | Reads the latest TAR from the Registry, verifies it, reconciles PostgreSQL, and returns the passport |
| `POST /api/v1/passports/{batteryId}/inspections` | `{ "locationType?", "componentId?", "locationLabel?", "evidence?", "date", "result", ... }` | Adds an inspection and a required linked defect when result is `service-required` |
| `POST /api/v1/passports/{batteryId}/repairs` | `{ "defectId", "date", "serviceCenter", "description", "evidence?" }` | Resolves the defect, adds a repair and updates the same TAR |
| `POST /api/v1/passports/{batteryId}/defects/{defectId}/corrections` | `{ "reason" }` | Marks an unrepaired open defect as entered-in-error and appends correction audit data in a new version of the same TAR |
| `POST /api/v1/passports/{batteryId}/insights` | `{}` | Staff-only, read-only analysis of the current Registry version; verifies checksum, compares the prior saved version, and returns source-linked facts and documentation steps |
| `POST /api/v1/passports/{batteryId}/inspection-draft` | `{ "note" }` | Staff-only, read-only draft of inspection fields from technician notes; verifies current TAR, quotes source text, validates component IDs, and never saves a service event |
| `POST /api/v1/battery-models/label-draft` | `{ "labelText" }` | Manufacturer-only extraction draft with source quotes and local catalog candidates; does not register a battery or change the catalog |
| `GET /api/v1/passports/{batteryId}/verification` | — | Reads the latest Registry version and reports its ID, version and verified checksum |

The normal registration flow assigns a distinct battery ID and TAR to each physical unit. The automated API smoke flow uses the legacy `CT-BAT-001` fixture. IDs such as `MOD-02`, `INSP-01`, `DEF-01` and `REP-01` are shared across JSON-LD and relational records. PostgreSQL stores the current passport, manufacturing year, version snapshots, components, inspections, defects and repairs. The JSON-LD Registry payload remains authoritative for the public passport and version history.

Inspections and repairs must have a real `YYYY-MM-DD` date from 1990 through the current UTC date. An inspection cannot predate the battery's manufacturing year, and a repair cannot predate its linked defect inspection. Inspection `result` is limited to `passed` or `service-required`; the latter requires a defect description. State of health is 0–100%, voltage is 0–1000 V, and cycle count is an integer from 0 to 1,000,000.

Catalog imports accept 1–100 rows and files no larger than 48 KB. Model/revision pairs must be unique within the file. Device types are `Electric bicycle`, `Electric scooter`, `Cargo bicycle`, `Mobility scooter`, `Utility cart`, or `Other light electric vehicle`; chemistries are `Li-ion NMC`, `Li-ion NCA`, `LiFePO4 LFP`, `Li-ion LTO`, or `Lead-acid`. When a layout is supplied, nominal voltage must be within 10% of the selected chemistry's nominal cell voltage multiplied by the series-group count. Leave both layout columns blank for pack-level models. The current CSV layout describes series groups and parallel-cell counts, matching the 2D schematic. Optional `cellFormat`, `cellXmm`, `cellYmm`, and `cellZmm` columns preserve manufacturer-supplied cell dimensions (X/Z are the cylindrical diameter); optional `packLengthMm`, `packWidthMm`, and `packHeightMm` preserve the outside envelope. Cell dimensions are limited to 1–500 mm and pack dimensions to 20–3000 mm. Blank geometry columns produce an explicitly illustrative 3D layout. The importer still accepts the previous nine-column template for existing CSV files.

AI Insights facts and next steps are calculated from the verified JSON-LD payload in CellTrace; the optional provider only writes the short natural-language summary or extracts a label draft. Label extraction requires a verbatim source quote for each accepted field. Users review and edit draft values in the existing registration form before submission. If `OPENAI_API_KEY` is configured, label text and the minimum passport facts used for the summary are sent server-side to the configured chat-completions provider. Neither operation creates a Registry version.

## Version and failure behavior

An inspection or repair is appended to the latest payload read from the Registry. CellTrace calls `PUT` with the existing TAR ID, requires the response to keep that ID and advance the version, verifies the returned version, then saves the snapshot and normalized event rows in a PostgreSQL transaction. An advisory transaction lock serializes edits for one battery so two API requests do not race the same version.

Registry writes happen outside PostgreSQL's transaction guarantees. If the update response is lost or malformed, CellTrace reads the latest TAR and verifies the returned version/checksum against the exact proposed payload. It accepts the write only when the same TAR advanced and the payload matches; otherwise it reports an uncertain write and does not retry. `GET /api/v1/passports/{batteryId}` also reads the Registry's latest version and reconciles the local snapshot. If initial creation is uncertain and no TAR ID was received, inspect the Registry before clearing or retrying the local reservation.

The numbered migration in `backend/db/migrations/` runs automatically on API startup and can also be invoked with `npm run db:migrate`. The Compose PostgreSQL volume persists local data across restarts and is reachable only from the Compose network. To reset a disposable demo, stop and remove the named `postgres-data` volume only after confirming that its records can be discarded.
# Defect traceability

Inspection requests may identify `locationType` as `component`, `area`, `pack`, or `unknown`. Component locations require a valid `componentId`; area locations require a `locationLabel`. Existing requests that send only `componentId` continue to mean `component`. Optional `evidence` is an array of up to ten public-safe note/reference items, for example `{ "kind": "reference", "description": "Public inspection image", "uri": "https://example.org/evidence/123" }`. Binary uploads are not supported.

The passport TAR and registry payload are publicly readable. Evidence notes, URLs, defect descriptions, and correction reasons become public when included in the TAR. Do not submit personal, confidential, or access-controlled material.

An open defect without a repair can be corrected with `POST /api/v1/passports/:batteryId/defects/:defectId/corrections` and `{ "reason": "..." }`. CellTrace retains the original record, marks it `entered-in-error`, records the actor and correction time, and updates the same TAR to a new registry version. Corrected or repaired defects cannot be corrected through this route.
