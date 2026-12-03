# CellTrace 3D

CellTrace 3D is an interactive digital battery passport for the BlockJump hackathon. The demo follows a simulated LMT battery from registration through inspection, repair and verification with Compellio.

The first phase delivers the battery profile, two passport versions and a runnable Registry API integration. The planned React and Three.js frontend will use an Express API backed by PostgreSQL. The registry client lives under `backend/registry/` for that handoff.

## Run from a clean clone

Use Node.js 22 or newer and Docker with Compose. This phase has no npm dependencies. Run these commands in the CellTrace directory.

```powershell
Copy-Item .env.example .env
docker compose up -d ethereum
docker compose logs ethereum
```

Copy the first private key under **Private Keys** in the Anvil logs into `DCAP_SIGNER_PRIVATE_KEY` in `.env`. This signer belongs to the funded local Anvil demo account. Use it only on the local demo chain. Keep the three TAR ID fields blank for bootstrap.

```powershell
docker compose up -d registry-api
npm run registry:demo -- bootstrap
```

The bootstrap creates the Root Profile, Battery Passport Profile and demo passport in Compellio. It publishes version 2 with the inspection and repair, reads back versions 1 and 2, and checks their payload checksums. Repeat the same command to check the existing records. Bootstrap stores IDs in the ignored `.celltrace/registry.json` file.

Registry Swagger is at `http://127.0.0.1:6061/swagger/index.html`. Docker keeps Anvil and the registry running in the background. `docker compose stop` pauses this demo while keeping its data. Keep the Anvil volume, Registry volume and local IDs together.

## Configuration

| Setting | Meaning |
| --- | --- |
| `DCAP_BASE_URL` | The Registry API URL used by Node. The bundled Compose setup uses `http://127.0.0.1:6061`. |
| `DCAP_PORT` | The loopback port published by Docker. If it changes, adjust `DCAP_BASE_URL` to match. |
| `DCAP_SIGNER_PRIVATE_KEY` | Funded Anvil signer, injected into the Registry container through .env. The Node client uses no API key with this local Registry. |
| `DCAP_ROOT_TAR_ID` | Existing root ID for manual run mode. |
| `DCAP_PROFILE_TAR_ID`, `DCAP_PASSPORT_TAR_ID` | Existing profile and passport IDs for manual run mode. These may be blank when creating new records. |

For a previously configured registry, preserve your existing `.env` and run `npm run registry:demo -- run` with its URL and IDs. Anvil uses Chain ID 31337 and only the Registry container connects to its internal RPC in the supplied Compose setup. If a write times out without returning an ID, inspect the registry before repeating it.

Use `npm test` for the offline tests and `npm run validate` for a payload preview with placeholder IDs.

See [registry integration](docs/api-integration.md) for routes and troubleshooting, and [battery passport data](docs/battery-passport-schema.md) for the demo model.
