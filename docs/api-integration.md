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
| `POST /api/v1/passports` | `{ "batteryId": "CT-BAT-001" }` | Creates the initial passport TAR and stores its ID, profile ID, version, checksum, and payload in PostgreSQL |
| `GET /api/v1/passports/{batteryId}` | — | Reads the latest TAR from the Registry, verifies it, reconciles PostgreSQL, and returns the passport |
| `POST /api/v1/passports/{batteryId}/inspections` | `{ "componentId", "date", "result", "stateOfHealthPercent?", "measuredPackVoltageV?", "cycleCount?", "defectDescription?" }` | Adds an inspection and optional linked defect, updates the same TAR, and saves the new version locally |
| `POST /api/v1/passports/{batteryId}/repairs` | `{ "defectId", "date", "serviceCenter", "description" }` | Resolves the defect, adds a repair and updates the same TAR |
| `GET /api/v1/passports/{batteryId}/verification` | — | Reads the latest Registry version and reports its ID, version and verified checksum |

All writes currently target the `CT-BAT-001` hackathon fixture. IDs such as `MOD-02`, `INSP-01`, `DEF-01` and `REP-01` are shared across JSON-LD and relational records. PostgreSQL stores the current passport, version snapshots, components, inspections, defects and repairs. The JSON-LD Registry payload remains authoritative for the public passport and version history.

## Version and failure behavior

An inspection or repair is appended to the latest payload read from the Registry. CellTrace calls `PUT` with the existing TAR ID, requires the response to keep that ID and advance the version, verifies the returned version, then saves the snapshot and normalized event rows in a PostgreSQL transaction. An advisory transaction lock serializes edits for one battery so two API requests do not race the same version.

Registry writes happen outside PostgreSQL's transaction guarantees. If the HTTP response is lost, CellTrace reports an uncertain write and does not blindly retry. `GET /api/v1/passports/{batteryId}` reads the Registry's latest version and reconciles the local snapshot before another action. If initial creation is uncertain and no TAR ID was received, inspect the Registry before clearing or retrying the local reservation.

The numbered migration in `backend/db/migrations/` runs automatically on API startup and can also be invoked with `npm run db:migrate`. The Compose PostgreSQL volume persists local data across restarts and is reachable only from the Compose network. To reset a disposable demo, stop and remove the named `postgres-data` volume only after confirming that its records can be discarded.
