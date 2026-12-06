import { useState } from 'react';
import { ChevronDown, ChevronUp, ClipboardCheck, Sparkles } from 'lucide-react';
import { passportApi } from '../../api/passports.js';

const labels = {
  locationType: 'Suggested location type', componentId: 'Component', locationLabel: 'Area or pack label',
  result: 'Suggested inspection result', defectDescription: 'Draft defect description',
  stateOfHealthPercent: 'State of health', measuredPackVoltageV: 'Pack voltage', cycleCount: 'Cycle count',
};

function displayValue(key, value) {
  if (key === 'locationType') return ({ component: 'Known component', area: 'Area', pack: 'Whole battery pack', unknown: 'Unknown location' })[value] ?? value;
  if (key === 'result') return value === 'service-required' ? 'Service required' : 'Passed';
  if (key === 'stateOfHealthPercent') return `${value}%`;
  if (key === 'measuredPackVoltageV') return `${value} V`;
  if (key === 'cycleCount') return `${value} cycles`;
  return value;
}

export default function InspectionCopilot({ batteryId, disabled, onApply }) {
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  async function analyze() {
    setBusy(true); setError(''); setDraft(null);
    try { setDraft(await passportApi.inspectionDraft(batteryId, note)); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <section className="inspection-copilot" aria-labelledby="inspection-copilot-title">
    <button type="button" className="copilot-toggle" aria-expanded={open} aria-controls="copilot-body" onClick={() => setOpen(!open)}>
      <span className="copilot-icon"><Sparkles size={17} /></span><span><strong id="inspection-copilot-title">Draft from service notes</strong>
        <small>Turn a technician note into a reviewable inspection draft.</small></span>
      {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
    </button>
    <div id="copilot-body" className="copilot-body" hidden={!open}>
    <label>Technician’s notes<textarea rows={3} maxLength={3000} value={note} disabled={busy || disabled}
      onChange={(event) => { setNote(event.target.value); setDraft(null); setError(''); }}
      placeholder={'Example: MOD-02 has a loose connector and intermittent power loss. Service required.'} /></label>
    <div className="copilot-actions">
      <button type="button" className="button secondary" disabled={busy || disabled || note.trim().length < 12}
        onClick={() => void analyze()}><Sparkles size={15} /> {busy ? 'Preparing draft…' : 'Analyze note'}</button>
      <small>This only proposes fields; it does not save or version the passport. If AI is configured, the note is sent to the AI provider. Nothing is saved until you submit; any description you keep becomes part of the public passport.</small>
    </div>
    {error && <p className="message error" role="alert">{error}</p>}
    {draft && <div className="copilot-draft" aria-live="polite">
      <div className="copilot-draft-title"><span className="tag">{draft.mode === 'ai-draft' ? 'AI assisted draft' : 'Text pattern draft'}</span>
        <span className="muted">Based on verified passport v{draft.passportVersion}</span></div>
      {draft.providerMessage && <p className="copilot-disclaimer">{draft.providerMessage}</p>}
      <ul>{Object.entries(draft.fields).map(([key, field]) => <li key={key}>
        <div><strong>{labels[key] ?? key}</strong><span>{displayValue(key, field.value)}</span></div>
        {field.quote && <small>From note: “{field.quote}”</small>}
      </li>)}</ul>
      <button type="button" className="button primary" onClick={() => onApply(draft.fields)}>
        <ClipboardCheck size={16} /> Apply suggestions to form
      </button>
      <p className="copilot-disclaimer">Review and edit every field below. The inspection is saved only when you choose Save service event.</p>
    </div>}
    </div>
  </section>;
}
