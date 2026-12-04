import { useEffect, useState } from 'react';
import { DEMO_ID, passportApi } from '../../api/passports.js';

export function usePassport() {
  const [passport, setPassport] = useState(null);
  const [verification, setVerification] = useState(null);
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reconcile, setReconcile] = useState(false);

  async function reload() {
    setBusy('reload');
    setError('');
    setNotice('');
    try {
      const result = await passportApi.read(DEMO_ID);
      setPassport(result.passport);
      setVerification(null);
      setState('ready');
      setReconcile(false);
    } catch (failure) {
      if (failure.code === 'passport_not_found') {
        setPassport(null);
        setVerification(null);
        setState('empty');
        setReconcile(false);
      } else {
        setError(failure.message);
        setState('error');
      }
    } finally {
      setBusy('');
    }
  }

  useEffect(() => { void reload(); }, []);

  async function perform(action, payload) {
    setBusy(action);
    setError('');
    setNotice('');
    try {
      const result = await passportApi[action](DEMO_ID, payload);
      if (action === 'verify') {
        if (result.version !== passport?.registryVersion || result.passportTarId !== passport?.passportTarId) {
          setReconcile(true);
          setVerification(null);
          setError('The registry now has a different passport version. Reload to review the latest data.');
          return false;
        }
        setVerification(result);
        setNotice('Registry version and payload checksum verified.');
      } else {
        setPassport(result.passport);
        setVerification(null);
        setState('ready');
        setNotice(`Registry version ${result.passport.registryVersion} saved.`);
      }
      return true;
    } catch (failure) {
      setError(failure.message);
      if (failure.uncertain || failure.code === 'passport_exists' || failure.code === 'registry_reconciliation_required') {
        setVerification(null);
        setReconcile(true);
      }
      return false;
    } finally {
      setBusy('');
    }
  }

  return { passport, verification, state, busy, error, notice, reconcile, reload, perform };
}
