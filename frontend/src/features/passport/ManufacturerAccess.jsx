import { useEffect, useState } from 'react';
import { BatteryCharging } from 'lucide-react';
import { issuerSession } from '../../api/passports.js';

export default function ManufacturerAccess({ children }) {
  const [user, setUser] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const expire = () => setUser(null);
    window.addEventListener('celltrace:issuer-session-expired', expire);
    issuerSession.read().then(({ user }) => setUser(user)).catch((failure) =>
      setError(failure.message)).finally(() => setBusy(false));
    return () => window.removeEventListener('celltrace:issuer-session-expired', expire);
  }, []);

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const credentials = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    try {
      const result = await issuerSession.signIn(credentials);
      form.reset();
      setUser(result.user);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError('');
    try {
      await issuerSession.signOut();
      setUser(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (user) return children({ user, signOut, busy, error });

  return <main className="access-page">
    <section className="panel">
      <header className="panel-header"><span className="reader-brand"><BatteryCharging size={22} /> CellTrace 3D</span></header>
      <form className="detail-body registration-form" onSubmit={signIn}>
        <h1>Sign in to CellTrace</h1>
        <p className="muted">Use your manufacturer, inspector or reader account. A direct passport link also works without signing in.</p>
        <fieldset disabled={busy}>
          <label>Username<input name="username" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button primary" type="submit">{busy ? 'Please wait…' : 'Sign in'}</button>
        </fieldset>
        {error && <p className="message error" role="alert">{error}</p>}
      </form>
    </section>
  </main>;
}
