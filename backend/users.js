import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export const normalizeUsername = (username) => username.trim().toLowerCase();

export async function configureDemoUsers(pool, env = process.env) {
  const accounts = [
    [env.CELLTRACE_ISSUER_USER || 'manufacturer', 'manufacturer', env.CELLTRACE_ISSUER_PASSWORD],
    ['inspector', 'inspector', env.CELLTRACE_INSPECTOR_PASSWORD],
    ['reader', 'reader', env.CELLTRACE_READER_PASSWORD],
  ].filter(([, , password]) => password);
  if (new Set(accounts.map(([name]) => normalizeUsername(name))).size !== accounts.length) {
    throw new Error('Local demo account usernames must be distinct.');
  }
  for (const [name, role, password] of accounts) {
    const username = normalizeUsername(name);
    const salt = randomBytes(16).toString('hex');
    const hash = (await derive(password, salt, 64)).toString('hex');
    const result = await pool.query(`
      INSERT INTO users (username, role, password_salt, password_hash)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (username) DO UPDATE
        SET password_salt = EXCLUDED.password_salt, password_hash = EXCLUDED.password_hash
      WHERE users.role = EXCLUDED.role
    `, [username, role, salt, hash]);
    if (!result.rowCount) throw new Error('A demo username conflicts with an existing account role.');
  }
}

export async function authenticateUser(pool, username, password) {
  if (typeof username !== 'string' || username.length > 80 ||
      typeof password !== 'string' || password.length > 1024) return null;
  const { rows: [user] } = await pool.query(`
    SELECT id, username, role, password_salt, password_hash FROM users WHERE username = $1
  `, [normalizeUsername(username)]);
  const derived = await derive(password, user?.password_salt ?? 'celltrace-local-missing-account', 64);
  const expected = user ? Buffer.from(user.password_hash, 'hex') : Buffer.alloc(64);
  return timingSafeEqual(derived, expected) && user
    ? { id: user.id, username: user.username, role: user.role }
    : null;
}
