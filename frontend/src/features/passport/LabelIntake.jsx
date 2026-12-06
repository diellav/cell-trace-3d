import { useState } from 'react';
import { FileScan, Sparkles } from 'lucide-react';
import { passportApi } from '../../api/passports.js';

const titles = { manufacturer: 'Manufacturer', model: 'Model', revision: 'Revision', serialNumber: 'Serial number',
  nominalVoltageV: 'Nominal voltage', capacityAh: 'Capacity', chemistry: 'Chemistry', manufacturingYear: 'Manufacturing year' };

export default function LabelIntake({ models, onApply }) {
  const [open, setOpen] = useState(false);
  const [labelText, setLabelText] = useState('');
  const [draft, setDraft] = useState(null);
  const [modelId, setModelId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function analyze() {
    setBusy(true); setError('');
    try {
      const result = await passportApi.labelDraft(labelText);
      setDraft(result);
      setModelId(result.catalogMatches[0]?.id ?? '');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <section className="label-intake">
    <button className="button secondary" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <FileScan size={16} /> {open ? 'Close label helper' : 'Prefill from battery label'}
    </button>
    {open && <div className="label-intake-body">
      <p>Paste text copied from a battery label. CellTrace extracts possible values and checks the model catalog. Review them before using them in the registration form. If AI is configured, the pasted text is sent to the server-side AI provider for extraction.</p>
      <div>
        <label>Label text<textarea rows="4" maxLength={4000} value={labelText} onChange={(event) => setLabelText(event.target.value)}
          placeholder={'Example: MODEL: CT-LM-36\nS/N: ABCD-123456\n36 V · 12 Ah'} /></label>
        <button className="button primary" type="button" onClick={() => void analyze()} disabled={busy || labelText.trim().length < 8}>
          <Sparkles size={15} /> {busy ? 'Reading label…' : 'Extract details'}
        </button>
      </div>
      {error && <p className="message error" role="alert">{error}</p>}
      {draft && <div className="label-draft" aria-live="polite">
        <span className="tag">{draft.mode === 'ai-extraction' ? 'AI assisted · source quoted' : 'Text pattern match'}</span>
        {Object.entries(draft.fields).length ? <dl>{Object.entries(draft.fields).map(([key, field]) => <div key={key}>
          <dt>{titles[key] ?? key}</dt><dd>{field.value}{key === 'nominalVoltageV' ? ' V' : key === 'capacityAh' ? ' Ah' : ''}
            <small>Source: “{field.quote}”</small></dd>
        </div>)}</dl> : <p>No clear fields found. You can still fill the form manually.</p>}
        {draft.catalogMatches.length > 0 && <label>Catalog match<select value={modelId} onChange={(event) => setModelId(event.target.value)}>
          {draft.catalogMatches.map((candidate) => <option key={candidate.id} value={candidate.id}>
            {candidate.manufacturer} · {candidate.model} · {candidate.revision}</option>)}
          <option value="">Choose manually in registration form</option>
        </select></label>}
        <button className="button secondary" type="button" onClick={() => {
          onApply({ modelId, serialNumber: draft.fields.serialNumber?.value ?? '',
            manufacturingYear: draft.fields.manufacturingYear?.value ?? '' });
        }}>Use reviewed details</button>
        <p className="muted label-disclaimer">Values remain editable. Nothing is registered until you submit the normal form.</p>
      </div>}
    </div>}
  </section>;
}
