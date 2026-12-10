import { useEffect, useState } from 'react';
import { passportApi } from '../../api/passports.js';

export function usePassport(batteryId, api = passportApi) {
  const [passport, setPassport] = useState(null);
  const [verification, setVerification] = useState(null);
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reconcile, setReconcile] = useState(false);

  async function reload() {
    if (!batteryId) return;
    setBusy('reload');
    setError('');
    setNotice('');
    try {
      const result = await api.read(batteryId);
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
    if (action === 'verify') setVerification(null);
    setError('');
    setNotice('');
    try {
      const result = action === 'correctDefect'
        ? await api.correctDefect(batteryId, payload.defectId, { reason: payload.reason })
        : await api[action](batteryId, payload);
      if (action === 'verify') {
        if (result.version !== passport?.registryVersion || result.passportTarId !== passport?.passportTarId) {
          setReconcile(true);
          setVerification(null);
          setError('The registry now has a different passport version. Reload to review the latest data.');
          return false;
        }
        setVerification(result);
        if (result.anchor?.status === 'mismatch') setError('The on-chain checksum differs from the verified Registry payload.');
        else if (result.anchor?.status === 'wrong-chain') setError('The configured network does not match this TAR.');
        else setNotice(result.anchor?.status === 'matched'
          ? 'Registry payload and on-chain checksum match.'
          : 'Registry version and payload checksum verified.');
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
