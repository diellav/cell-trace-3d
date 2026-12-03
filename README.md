# CellTrace 3D

CellTrace 3D is an interactive digital battery passport for the BlockJump hackathon. The demo follows a simulated LMT battery from registration through inspection, repair and verification with Compellio.

The first phase delivers the battery profile, two passport versions and a runnable Registry API integration. The planned React and Three.js frontend will use an Express API backed by PostgreSQL. The registry client lives under `backend/registry/` for that handoff.

## Run locally

Use Node.js 22 or newer. This phase has no npm dependencies.

```powershell
npm test
npm run validate
Copy-Item .env.example .env
```

`npm run validate` prints the profile and both payloads using placeholder TAR IDs. Edit `.env` to point at the running DCAP.Web instance and set `DCAP_ROOT_TAR_ID` to the Root Profile TAR in that registry. If the root is missing, initialize it using the Root profile asset schema in the Compellio repository README and use the ID returned by that instance.

```powershell
npm run registry:demo -- run
```

This command creates records in the configured registry. Run it against the local hackathon instance. It prints the profile and passport TAR IDs as soon as each is returned, reads back both versions, and compares their original JSON bytes with the registry checksums. Save the IDs in `.env` to resume or verify the same records on later runs. If a write times out without returning an ID, check the registry before retrying.

See [registry integration](docs/api-integration.md) for routes and troubleshooting, and [battery passport data](docs/battery-passport-schema.md) for the demo model.
