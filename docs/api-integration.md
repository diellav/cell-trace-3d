# Compellio Registry integration

Keep the registry and chain running together. Start with the Compellio setup already configured for the team, check Swagger at `<DCAP_BASE_URL>/swagger/index.html`, then confirm the configured root with the TAR GET route. Anvil and registry storage must refer to the same deployment after a restart.

| Action | Route | Payload or result |
| --- | --- | --- |
| Read root or latest passport | `GET /api/v1/TAR/{id}` | TAR record including `id`, `receipt`, `version`, `checksum` and `data` |
| Register profile or passport | `POST /api/v1/TAR` | Raw JSON-LD document as the request body |
| Record passport revision | `PUT /api/v1/TAR/{id}` | Complete revised JSON-LD document |
| Read one version | `GET /api/v1/TAR/version/{id}:{version}` | TAR record for the requested version |
| Read stored JSON bytes | `GET /api/v1/TAR/version/raw/{id}:{version}` | Original payload text |

The version suffix uses a colon in the checked-out controller. The client verifies the raw payload SHA-256 against the registry response. This verifies the readback and its reported checksum. An independent on-chain comparison would also read the relevant checksum directly from the TAR contract.

Use the same root, profile and passport IDs when resuming. The script updates only version 1 of the expected demo passport. With version 2 already present, it verifies both versions. An unexpected version or payload is reported for review.

If the registry returns HTTP 404 for a previously documented ID, confirm the configured URL and registry storage. If a write returns HTTP 500, check the registry log and RPC before issuing another write.
