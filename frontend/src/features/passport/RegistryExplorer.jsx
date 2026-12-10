import { useState } from 'react';
import { Copy, ShieldCheck } from 'lucide-react';
import { passportApi } from '../../api/passports.js';
import VerificationFlow, { anchorOutcomes } from './VerificationFlow.jsx';

export default function RegistryExplorer({ passport, disabled }) {
  const latest = passport.registryVersion;
  const [selected, setSelected] = useState(latest);
  const [proof, setProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copy, setCopy] = useState('');
  const [run, setRun] = useState(0);
  const historical = selected !== latest;
  const latestSummary = {
    inspections: passport.data.inspection_history.length,
    repairs: passport.data.maintenance_history.length,
    openDefects: passport.data.defect_records.filter(({ status }) => status === 'open').length,
  };
  const selectedSummary = proof?.summary ?? (historical ? null : latestSummary);
  const status = busy ? 'Checking the Registry and blockchain…'
    : error ? 'Verification could not be completed.'
    : proof ? anchorOutcomes[proof.anchor?.status] ?? 'Registry payload matches. Blockchain check unavailable.'
    : 'Ready to verify the selected version.';
  const fields = [
    ['TAR ID', passport.passportTarId],
    ['SHA-256 (Registry)', proof?.checksum ?? (selected === latest ? passport.registryChecksum : null)],
    ['EIP-155 chain', proof?.anchor?.chainId],
    ['TAR contract', proof?.anchor?.contract],
    ['SHA-256 (Blockchain)', proof?.anchor?.checksum],
  ].filter(([, value]) => value != null);

  function select(version) {
    setSelected(Number(version));
    setProof(null);
    setError('');
    setCopy('');
    setRun((value) => value + 1);
  }

  async function verify() {
    setRun((value) => value + 1);
    setBusy(true);
    setProof(null);
    setError('');
    setCopy('');
    try {
      setProof(await passportApi.verifyVersion(passport.batteryId, selected));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const copyText = [['Version', selected], ...fields].map(([label, value]) => label + ': ' + value).join('\n');

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopy('copied');
    } catch {
      setCopy('manual');
    }
  }

  return <section className="panel registry registry-workbench" aria-labelledby="registry-title">
    <header className="panel-header"><h2 id="registry-title">Compellio verification</h2><ShieldCheck size={19} aria-hidden="true" /></header>
    <div className="registry-workbench-controls">
      <label>Passport version
        <select value={selected} disabled={disabled || busy} onChange={(event) => select(event.target.value)}>
          {Array.from({ length: latest }, (_, index) => latest - index).map((version) =>
            <option key={version} value={version}>v{version}{version === latest ? ' · Latest' : ''}</option>)}
        </select>
      </label>
      <button type="button" className="button primary" disabled={disabled || busy} onClick={() => void verify()}>
        <ShieldCheck size={16} /> {busy ? 'Checking…' : 'Verify passport'}
      </button>
      <p role="status" className="registry-outcome" data-outcome={proof?.anchor?.status}>
        {status}
      </p>
    </div>
    {error && <p className="message error" role="alert">{error}</p>}
    <VerificationFlow key={run} proof={proof} busy={busy} failed={Boolean(error)} />
    <details className="registry-proof registry-technical">
      <summary>Technical details</summary>
      <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="mono">{value}</dd></div>)}</dl>
      {!proof && <p className="muted">Verify this version to load its Registry and blockchain proof.</p>}
      <button type="button" className="button secondary sm" disabled={disabled || busy} onClick={() => void copyDetails()}>
        <Copy size={15} /> Copy verification details
      </button>
      {copy === 'copied' && <p role="status">Verification details copied.</p>}
      {copy === 'manual' && <textarea aria-label="Verification details" readOnly value={copyText} rows={5}
        onFocus={(event) => event.target.select()} />}
    </details>
    <details className="registry-proof registry-technical">
      <summary>Passport snapshot</summary>
      {historical && <h3>Selected version · v{selected}</h3>}
      {selectedSummary ? <Snapshot summary={selectedSummary} /> : <p className="muted" aria-live="polite">
        {busy ? 'Loading the selected version…' : error
          ? 'The selected snapshot is unavailable. Try verifying again.'
          : 'Select Verify passport to load this version’s snapshot.'}
      </p>}
      {historical && <><h3>Latest snapshot · v{latest}</h3><Snapshot summary={latestSummary} /></>}
    </details>
  </section>;
}


function Snapshot({ summary }) {
  return <dl>
    <div><dt>Inspections</dt><dd>{summary.inspections}</dd></div>
    <div><dt>Repairs</dt><dd>{summary.repairs}</dd></div>
    <div><dt>Open defects</dt><dd>{summary.openDefects}</dd></div>
  </dl>;
}
