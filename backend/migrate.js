import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { createPool, withTransaction } from './db.js';

const pool = createPool();
const directory = join(dirname(fileURLToPath(import.meta.url)), 'db', 'migrations');

try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const alreadyApplied = await pool.query('SELECT 1 FROM schema_migrations WHERE version = $1', [file]);
    if (alreadyApplied.rowCount) continue;
    const sql = await readFile(join(directory, file), 'utf8');
    await withTransaction(pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [98267341]);
      const raced = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [file]);
      if (raced.rowCount) return;
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    console.log(`Applied migration ${file}`);
  }
} finally {
  await pool.end();
}
