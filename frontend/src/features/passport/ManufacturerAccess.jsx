import { useEffect, useState } from 'react';
import { BatteryCharging } from 'lucide-react';
import { issuerSession } from '../../api/passports.js';

export default function ManufacturerAccess({ children, allowAnonymous = false }) {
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
      if (result.user.role === 'manufacturer') {
        const next = new URL(window.location.href);
        next.searchParams.delete('battery');
        next.hash = 'batteries';
        window.history.replaceState(null, '', next);
      }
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
      if (allowAnonymous) window.location.replace('./#batteries');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (user || allowAnonymous) return children({ user, signOut, busy, error });

  return <main className="access-page">
    <aside className="access-intro">
      <span className="reader-brand"><BatteryCharging size={22} /> CellTrace 3D</span>
      <div>
        <h2>Battery passports you can verify.</h2>
        <p>Register a battery, keep its service history in one record, and let a buyer or recycler check that record against the Compellio Registry.</p>
      </div>
      <ul>
        <li>Each unit has its own passport and registry record.</li>
        <li>Inspections and repairs are added as new versions.</li>
        <li>A direct passport link works without signing in.</li>
      </ul>
    </aside>
    <div className="access-form-wrap">
      <section className="panel access-card">
        <form className="detail-body registration-form" onSubmit={signIn}>
          <div>
            <h1>Sign in</h1>
            <p className="muted">Use your manufacturer, inspector or reader account.</p>
          </div>
          <fieldset disabled={busy}>
            <label>Username<input name="username" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="button primary" type="submit">{busy ? 'Please wait…' : 'Sign in'}</button>
          </fieldset>
          {error && <p className="message error" role="alert">{error}</p>}
        </form>
      </section>
    </div>
  </main>;
}
