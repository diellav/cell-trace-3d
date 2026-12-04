import { createApp } from './app.js';
import { createPool } from './db.js';
import { RegistryClient, requireTarId } from './registry/client.js';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { configureDemoUsers } from './users.js';
import { seedCatalog } from './catalog-store.js';

const pool = createPool();
const profileTarId = requireTarId(process.env.DCAP_PROFILE_TAR_ID);
const registry = new RegistryClient(process.env.DCAP_BASE_URL || 'http://127.0.0.1:6061');

const migration = spawn(process.execPath, [fileURLToPath(new URL('./migrate.js', import.meta.url))], {
  stdio: 'inherit',
  env: process.env,
});
const migrationExitCode = await new Promise((resolve, reject) => {
  migration.once('error', reject);
  migration.once('exit', resolve);
});
if (migrationExitCode !== 0) {
  await pool.end();
  throw new Error(`Database migrations failed with exit code ${migrationExitCode}.`);
}

await configureDemoUsers(pool);
await seedCatalog(pool);
const app = createApp({ pool, registry, profileTarId });
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '0.0.0.0', () => console.log(`CellTrace API listening on port ${port}.`));

async function shutdown(signal) {
  console.log(`Received ${signal}; closing CellTrace API.`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
