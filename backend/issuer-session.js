import { randomBytes } from 'node:crypto';
import { authenticateUser } from './users.js';

const cookieName = 'celltrace_issuer';
const lifetime = 8 * 60 * 60 * 1000;
export function mountIssuerSession(app, pool) {
  const sessions = new Map();
  const options = { httpOnly: true, sameSite: 'strict', path: '/api/v1' };

  function token(req) {
    return req.headers.cookie?.match(/(?:^|;\s*)celltrace_issuer=([a-f0-9]{64})(?:;|$)/)?.[1];
  }

  function session(req) {
    const key = token(req);
    const current = sessions.get(key);
    if (current?.expiry > Date.now()) return current.user;
    if (key) sessions.delete(key);
    return null;
  }

  app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/v1/session', (req, res) => res.json({ user: session(req) }));
  app.post('/api/v1/session', async (req, res) => {
    const { username: login, password: submitted } = req.body ?? {};
    const user = await authenticateUser(pool, login, submitted);
    if (!user) {
      return res.status(401).json({ error: { code: 'invalid_credentials', message: 'Invalid username or password.' } });
    }
    for (const [key, current] of sessions) {
      if (current.expiry <= Date.now()) sessions.delete(key);
    }
    sessions.delete(token(req));
    const key = randomBytes(32).toString('hex');
    sessions.set(key, { user, expiry: Date.now() + lifetime });
    res.cookie(cookieName, key, { ...options, maxAge: lifetime });
    return res.json({ user });
  });
  app.post('/api/v1/session/logout', (req, res) => {
    sessions.delete(token(req));
    res.clearCookie(cookieName, options);
    res.json({ user: null });
  });

  return (...roles) => (req, res, next) => {
    const user = session(req);
    if (!user) return res.status(401).json({ error: { code: 'issuer_sign_in_required', message: 'Sign in to CellTrace.' } });
    if (!roles.includes(user.role)) return res.status(403).json({ error: { code: 'role_required', message: 'This account cannot perform that action.' } });
    req.user = user;
    return next();
  };
}
