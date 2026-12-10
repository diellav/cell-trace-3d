# CellTrace 3D

CellTrace is a digital battery passport demo for the BlockJump hackathon. This phase provides an Express API backed by PostgreSQL and the Compellio Registry API. It registers the simulated `CT-BAT-001` passport, records inspections and repairs as new versions of the same TAR, and verifies the version and raw-payload checksum returned by the Registry.

The React interface in `frontend/` runs the passport workflow against the CellTrace API. The Three.js explorer shows illustrative battery enclosures with selectable cell groups and BMS when the passport has component data. Staff can orbit, zoom, use the cutaway, and explode the assembly. Open component defects are highlighted in red. Models with pack data only show the enclosure. Optional catalog dimensions are respected, and internal geometry is hidden when the schematic cannot fit the supplied envelope. All demo battery measurements and service events are simulated.

## Pilot for BlockJump Challenge 2

The pilot models a light-mobility battery manufacturer issuing passports for its own product line. The manufacturer registers units by model revision and serial number and can add service history. A buyer or recycler opens the separate reader view for a specific unit and verifies its current record through Compellio. The demo catalog contains only the pilot product line.

Demo sequence: sign in as the pilot manufacturer, register a battery, record an inspection or repair, then select **Open reader view** and **Verify passport**. The verification panel shows the Compellio TAR version, the recomputed SHA-256 of the Registry's off-chain payload, and the result of reading the anchored checksum directly from the TAR contract. In Docker Compose the chain check uses the local Anvil node. If the RPC is unavailable, the panel reports that separately from the Registry API check. Anyone with the unit's reader link can see the public passport. The localhost link works on the machine running the demo.

In the staff **Verification** tab, select an earlier passport version to read it directly from Compellio, compare its service counts and checksum with the latest loaded snapshot, and check its own blockchain anchor. Select **v1** after recording a service event to demonstrate that the original version is still readable under the same TAR.

In the public reader, **Open passport** opens the booklet. Use **Download passport PDF** to save a copy of the version on screen, or open **Battery label** to download a printable QR label with the unit serial. Both QR codes link to the latest public passport for that unit. For a phone demo, set `VITE_PUBLIC_PASSPORT_URL` in `frontend/.env.local` to the deployed or otherwise reachable frontend URL, then restart Vite (or rebuild the frontend). The default uses the current frontend URL, which is only reachable on the host when it uses localhost.

Run `npm run demo:accounts` before starting the API. It fills any missing local passwords in the ignored `.env` and creates `.celltrace/demo-accounts.md`. Each developer can run it to get the same usernames with unique local passwords. Startup seeds or refreshes these PostgreSQL accounts with salted password hashes. Use a secure team channel only if everyone connects to the same running instance and needs its credentials.

| Account | Configuration | Access |
| --- | --- | --- |
| `manufacturer` (or `CELLTRACE_ISSUER_USER`) | `CELLTRACE_ISSUER_PASSWORD` | Inventory, registration, service and verification |
| `inspector` | `CELLTRACE_INSPECTOR_PASSWORD` | Inventory, inspections, repairs and verification |
| `reader` | `CELLTRACE_READER_PASSWORD` | Registered battery list and shared read-only passport views |

A direct reader link also works without sign-in. Only authenticated readers can browse the reader inventory. New inspection and repair records identify the signed-in author on the staff side. Sessions expire after eight hours or on API restart. Production identity management, organization permissions and public deployment are outside this local PoC.

For adoption, propose a pilot with one light-mobility manufacturer and one service or recycling partner. Start with one product line and assess registration time, completion of service records, and whether the partner can retrieve and verify a passport from its link.

## Start the demo with Docker Compose

Requirements: Docker Desktop with Compose. Run these commands in the CellTrace repository.

```powershell
Copy-Item .env.example .env
docker compose up -d ethereum postgres
docker compose logs ethereum
```

For a new local demo chain, set `DCAP_SIGNER_PRIVATE_KEY` in `.env` to the first funded private key printed by Anvil. Keep it local; it is a development key for the disposable demo chain. Start the Registry and create only the Root Profile and Battery Passport Profile:

```powershell
docker compose up -d registry-api
npm run registry:profiles
npm run demo:accounts
```

The command prints `DCAP_ROOT_TAR_ID` and `DCAP_PROFILE_TAR_ID`. Copy both values into `.env`. The profile setup command creates them if they are blank, or verifies the configured records if IDs are present. The Registry API is available at `http://127.0.0.1:6061/swagger/index.html`.

Start PostgreSQL and the CellTrace API:

```powershell
docker compose up -d --build postgres celltrace-api
docker compose ps
Invoke-RestMethod http://127.0.0.1:3000/health/ready
```

The API applies numbered SQL migrations on startup. PostgreSQL stays on the private Compose network; CellTrace is published on loopback only. The local database password in `.env.example` is for development; change it before exposing any service beyond this machine. The Anvil signer and Registry configuration stay in `.env`, which Git ignores. The local Registry API does not require an API key.

## Try the API flow

### Run the frontend

With the API ready on port 3000, use Node.js 22.12 or newer and run the following from the CellTrace repository:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` to `http://127.0.0.1:3000`. If you changed `API_PORT`, set the Vite process environment variable `CELLTRACE_API_TARGET` to match before running Vite. The frontend requires no keys or database access.

Sign in with the issuer credentials from your local `.env`. Open **Batteries** to search for an existing serial or choose a model and register a new unit with its label serial and manufacturing year. Models provide the specifications and schematic. Every registered unit has its own CellTrace ID, TAR and service history. Serial matching ignores letter case within the manufacturer and model family. The catalog contains two simulated light-mobility models.

Manufacturers can expand the PostgreSQL catalog from **Import model catalog**. Download the CSV template, fill in the model revision, rated data and source, then preview and import. `seriesGroups` and `cellsPerGroup` describe the logical component layout; optional cell-format and dimension columns supply known physical dimensions in millimetres. Leave the layout columns blank if the internal layout is unknown; those units get a pack-level view. Imports skip identical revisions and reject conflicting changes to a model revision. Add a new revision to publish updated specifications. Previously registered passports retain the specifications recorded at registration.

Manufacturers can archive a registered unit from **Batteries → Active** and restore it from **Archived**. Archiving hides the unit and temporarily disables its CellTrace passport link. Restore reopens the same unit and TAR with its existing history. The archived serial stays reserved for that passport.

Open the unit, select **MOD-02**, add a service-required inspection with a defect, record a repair and verify the passport. Existing demo records remain available in the inventory.

On the passport page, staff can select **Generate summary** under **AI Insights**. CellTrace reads the latest TAR from Compellio and verifies its version and checksum before creating the insight. Open defect, repair and missing-data lists are calculated by the API; an optional AI provider only writes the short summary. The panel also plots only recorded SoH measurements, compares the latest version with the prior saved version, and suggests documentation steps based on recorded gaps. It never writes a new passport version. **Export Battery Health Brief as PDF** opens the browser print view; choose **Save as PDF**. The report includes its TAR ID, version, checksum, source records, version changes, and a note that it is not a battery test or safety certification. Without a provider key, the same panel shows a factual summary assembled by CellTrace.

Manufacturers can select **Prefill from battery label** in the registration form and paste label text. CellTrace extracts only quoted values it can tie to the input, searches the local model catalog and lets the manufacturer review the suggested model and serial before filling the existing registration form. Registration still requires the normal form submission. If an AI provider is configured, the pasted text is sent to it for extraction; otherwise CellTrace uses local text patterns. For the passport summary, CellTrace sends only the model, chemistry and relevant service facts to the provider; serial number, TAR ID, checksum and full evidence notes are omitted. To enable AI wording and extraction, set `OPENAI_API_KEY` in the ignored `.env`, then recreate the API container with `docker compose up -d --build celltrace-api`. `OPENAI_BASE_URL` and `OPENAI_MODEL` can select a compatible chat-completions provider and model. Passport evidence text and label contents are treated as untrusted input; the user reviews extracted label values before saving.

Inspectors and manufacturers can also choose **Draft from service notes** while adding an inspection. The copilot proposes a location, result, defect description and explicitly stated measurements. Component IDs must exist on the verified passport, and every suggestion is tied to source text. The inspector applies and edits suggestions in the original form, selects a service date and submits the ordinary inspection action. The draft endpoint is read-only; only the normal submission creates a Registry version. If AI is configured, the note is sent to the server-side provider for extraction. Otherwise, local text patterns provide a smaller draft. Any defect description kept in the submitted form becomes part of the public passport.

`npm run build` creates `frontend/dist/`. From `frontend/`, `npm run preview` serves that build with the same API proxy. For another static host, route `/api` to the CellTrace API on the same origin.

### Run the flow from PowerShell

For the automated sequence, run `npm run api:smoke` with the configured issuer credentials. For manual API calls, sign in first and reuse `-WebSession $issuer` on private requests.

```powershell
$cred = Get-Credential -UserName manufacturer -Message 'CellTrace pilot account from .env'
$login = @{ username = $cred.UserName; password = $cred.GetNetworkCredential().Password } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/v1/session -ContentType 'application/json' -Body $login -SessionVariable issuer
```

Register the demo passport. Repeating the request returns `409` rather than silently creating a second TAR.

```powershell
$passport = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/v1/passports -ContentType 'application/json' -Body '{"batteryId":"CT-BAT-001"}' -WebSession $issuer
$passport.passport | Select-Object batteryId, passportTarId, registryVersion, registrationStatus
```

Record an inspection and defect for `MOD-02`, then repair that same defect:

```powershell
$inspection = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/v1/passports/CT-BAT-001/inspections -ContentType 'application/json' -Body '{"componentId":"MOD-02","date":"2026-11-20","stateOfHealthPercent":87,"measuredPackVoltageV":36.4,"cycleCount":245,"result":"service-required","defectDescription":"Intermittent connector fault observed during simulated inspection."}' -WebSession $issuer

$repairBody = @{ defectId = $inspection.defect.id; date = '2026-11-21'; serviceCenter = 'CellTrace Demo Service'; description = 'Connector replaced in the demo scenario.' } | ConvertTo-Json
$repair = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/v1/passports/CT-BAT-001/repairs -ContentType 'application/json' -Body $repairBody -WebSession $issuer
```

Add the post-repair inspection, read the passport and verify the latest Registry version:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/v1/passports/CT-BAT-001/inspections -ContentType 'application/json' -Body '{"componentId":"MOD-02","date":"2026-11-22","stateOfHealthPercent":87,"measuredPackVoltageV":36.5,"cycleCount":246,"result":"passed"}' -WebSession $issuer
Invoke-RestMethod http://127.0.0.1:3000/api/v1/passports/CT-BAT-001 -WebSession $issuer
Invoke-RestMethod http://127.0.0.1:3000/api/v1/passports/CT-BAT-001/verification -WebSession $issuer
```

Each accepted service action updates the same TAR, verifies that the Registry returned a higher version, then stores the returned TAR ID, version, checksum, and payload snapshot in PostgreSQL. If the update response is lost, CellTrace reads back the TAR and accepts the write only when the new version and checksum match the submitted event. Reload the passport before retrying if the API still reports an uncertain write.

On a fresh database, the acceptance flow can also be run with `npm run api:smoke`. It registers the passport, creates an inspection and defect, records the repair, adds the follow-up inspection and verifies the final Registry version. It creates persistent demo data, so run it once per clean database; do not run it in addition to the manual sequence above.

See [API routes and data flow](docs/api-integration.md) for the route contract and [battery passport data](docs/battery-passport-schema.md) for the nine JSON-LD data groups.

## Configuration

| Setting | Purpose |
| --- | --- |
| `DCAP_BASE_URL` | Registry URL for the host-side demo script (default `http://127.0.0.1:6061`). Compose gives the API its internal URL, `http://registry-api:8080`. |
| `DCAP_PORT` | Host port for the Registry API. |
| `DCAP_SIGNER_PRIVATE_KEY` | Funded Anvil demo signer for the Registry container only; keep it in `.env`. |
| `DCAP_PROFILE_TAR_ID` | Battery Passport Profile TAR ID used by the CellTrace API. |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Local PostgreSQL configuration. |
| `API_PORT` | Loopback port published by Compose (default 3000). |
| `CORS_ORIGIN` | Comma-separated allowed browser origins for the future frontend. |

The API has no browser-facing or Registry API key. If a hosted Registry later requires credentials, keep them in server-side environment configuration and never expose them to a browser client.

## Development checks

Use Node.js 22 or newer for local scripts. `npm install` installs the Express and PostgreSQL drivers; `npm run db:migrate` applies database migrations and `npm start` starts the API when `DATABASE_URL` and `DCAP_PROFILE_TAR_ID` are configured. `npm test` runs the offline unit tests, and `npm run validate` previews the demo JSON-LD payload.
