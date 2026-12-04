import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

let source;
try {
  source = await readFile('.env', 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  source = await readFile('.env.example', 'utf8');
}

const settings = parseEnv(source);
const accounts = [
  [settings.CELLTRACE_ISSUER_USER || 'manufacturer', 'CELLTRACE_ISSUER_PASSWORD'],
  ['inspector', 'CELLTRACE_INSPECTOR_PASSWORD'],
  ['reader', 'CELLTRACE_READER_PASSWORD'],
];
const lines = ['# CellTrace local demo accounts', '', '| Username | Password |', '| --- | --- |'];
for (const [username, key] of accounts) {
  const password = settings[key] || randomBytes(18).toString('hex');
  if (!settings[key]) {
    source = source.replace(new RegExp(`^\\s*${key}=[^\\r\\n]*`, 'm'), '').trimEnd();
    source += `\n${key}=${password}\n`;
  }
  const escape = (value) => value.replaceAll('|', '\\|').replace(/[\r\n]/g, ' ');
  lines.push(`| ${escape(username)} | ${escape(password)} |`);
}
await writeFile('.env', source, { mode: 0o600 });
await mkdir('.celltrace', { recursive: true });
await writeFile('.celltrace/demo-accounts.md', lines.join('\n') + '\n', { mode: 0o600 });
console.log('Local demo account list saved in .celltrace/demo-accounts.md.');
