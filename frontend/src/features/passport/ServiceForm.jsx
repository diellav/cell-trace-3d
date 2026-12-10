import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import InspectionCopilot from './InspectionCopilot.jsx';

const locationOptions = [['component', 'Component'], ['area', 'Area'], ['pack', 'Whole pack'], ['unknown', 'Unknown']];

export default function ServiceForm({ action, passport, selected, busy, error, reconcile, onClose, onSubmit }) {
  const dialog = useRef(null);
  const repair = action === 'repair';
  const today = new Date().toISOString().slice(0, 10);
  const [result, setResult] = useState('passed');
  const [locationType, setLocationType] = useState('component');
  const [componentId, setComponentId] = useState(selected ?? '');
  const [locationLabel, setLocationLabel] = useState('');
  const [defectDescription, setDefectDescription] = useState('');
  const [measurements, setMeasurements] = useState({ stateOfHealthPercent: '', measuredPackVoltageV: '', cycleCount: '' });
  const { components, defect_records: defects } = passport.data;
  const openDefects = defects.filter(({ status }) => status === 'open');
  const preferred = openDefects.find(({ componentId }) => componentId === selected) ?? openDefects[0];
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    for (const field of ['stateOfHealthPercent', 'measuredPackVoltageV', 'cycleCount']) {
      if (values[field] === '' || values[field] === undefined) delete values[field];
      else values[field] = Number(values[field]);
    }
    if (values.defectDescription === '') delete values.defectDescription;
    {
      const evidenceDescription = values.evidenceDescription?.trim();
      const evidenceUri = values.evidenceUri?.trim();
      if (evidenceDescription || evidenceUri) {
        values.evidence = [{ kind: evidenceUri ? 'reference' : 'note',
          description: evidenceDescription || 'Public evidence reference', ...(evidenceUri ? { uri: evidenceUri } : {}) }];
      }
      delete values.evidenceDescription;
      delete values.evidenceUri;
    }
    if (action === 'inspect') {
      values.locationType = locationType;
      if (locationType !== 'component') delete values.componentId;
      if (locationType === 'area' || locationType === 'pack') values.locationLabel = values.locationLabel || (locationType === 'pack' ? 'Battery pack' : '');
      else delete values.locationLabel;
    }
    void onSubmit(action, values);
  }

  function applyDraft(fields) {
    const value = (key) => fields[key]?.value;
    setLocationType(value('locationType') ?? 'unknown');
    setComponentId(value('componentId') ?? '');
    setLocationLabel(value('locationLabel') ?? (value('locationType') === 'pack' ? 'Battery pack' : ''));
    setResult(value('result') ?? '');
    setDefectDescription(value('defectDescription') ?? '');
    setMeasurements({ stateOfHealthPercent: value('stateOfHealthPercent') ?? '',
      measuredPackVoltageV: value('measuredPackVoltageV') ?? '', cycleCount: value('cycleCount') ?? '' });
  }

  const publicNote = <div className="callout"><AlertTriangle size={16} aria-hidden="true" />
    <p>{repair ? 'Evidence is saved in the public passport registry.' : 'Inspection notes and evidence references are saved in the public passport registry.'} Do not enter confidential information or personal data.</p></div>;
  const evidence = <div className="evidence-box">
    <h3>Public evidence <span className="muted">(optional)</span></h3>
    <label>Evidence note<textarea name="evidenceDescription" maxLength={500} rows={2} /></label>
    <label>Evidence URL<input name="evidenceUri" type="url" maxLength={1000} placeholder="https://…" /></label>
  </div>;

  return <dialog ref={dialog} aria-labelledby="service-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    className="service-dialog">
    <form onSubmit={submit}>
      <header className="dialog-header">
        <div><span className="eyebrow">{passport.data.battery.serialNumber ?? passport.batteryId}</span>
          <h2 id="service-title">{repair ? 'Record repair' : 'Add inspection'}</h2>
          <p>Record a service event for {passport.batteryId}.</p></div>
        <button type="button" className="icon-button" aria-label="Close" disabled={Boolean(busy)} onClick={onClose}><X size={18} /></button>
      </header>
      <div className="dialog-body">
        {!repair && <InspectionCopilot batteryId={passport.batteryId} disabled={Boolean(busy) || reconcile} onApply={applyDraft} />}
        <fieldset disabled={Boolean(busy)}>
          {repair ? <>
            <label>Open defect<select name="defectId" required defaultValue={preferred?.id ?? ''}>
              <option value="" disabled>Select a defect</option>
              {openDefects.map(({ id, componentId, locationType, locationLabel }) =>
                <option key={id} value={id}>{id} · {componentId ?? locationLabel ?? (locationType === 'pack' ? 'Battery pack' : locationType ?? 'Unknown location')}</option>)}
            </select></label>
            <label>Service center<input name="serviceCenter" required maxLength={200} /></label>
            <label>Repair description<textarea name="description" required maxLength={1000} rows={3} /></label>
            {publicNote}
            {evidence}
          </> : <>
            <div className="field-group"><span className="field-label" id="location-label">Location</span>
              <div className="segmented" role="group" aria-labelledby="location-label">
                {locationOptions.map(([value, label]) => <button type="button" key={value} className="segment-btn"
                  aria-pressed={locationType === value} onClick={() => setLocationType(value)}>{label}</button>)}
              </div>
            </div>
            {locationType === 'component' && <label>Component<select name="componentId" required value={componentId}
              onChange={(event) => setComponentId(event.target.value)}>
              <option value="" disabled>Select component</option>
              {components.map(({ id }) => <option key={id}>{id}</option>)}
            </select></label>}
            {(locationType === 'area' || locationType === 'pack') && <label>{locationType === 'area' ? 'Area' : 'Pack label'}
              <input name="locationLabel" required={locationType === 'area'} maxLength={120} value={locationLabel}
                onChange={(event) => setLocationLabel(event.target.value)} placeholder={locationType === 'area' ? 'e.g. Main connector area' : 'Battery pack'} />
            </label>}
            <div className="field-group"><span className="field-label" id="result-label">Result</span>
              <div className="segmented" role="radiogroup" aria-labelledby="result-label">
                <label className="segment" data-tone="ok"><input type="radio" name="result" value="passed" required
                  checked={result === 'passed'} onChange={() => setResult('passed')} /><span>Passed</span></label>
                <label className="segment" data-tone="warn"><input type="radio" name="result" value="service-required" required
                  checked={result === 'service-required'} onChange={() => setResult('service-required')} /><span>Service required</span></label>
              </div>
            </div>
            <div className="field-grid">
              <label>Health (%)<input name="stateOfHealthPercent" type="number" min="0" max="100" step="0.01"
                value={measurements.stateOfHealthPercent} onChange={(event) => setMeasurements({ ...measurements, stateOfHealthPercent: event.target.value })} /></label>
              <label>Voltage (V)<input name="measuredPackVoltageV" type="number" min="0" max="1000" step="0.01"
                value={measurements.measuredPackVoltageV} onChange={(event) => setMeasurements({ ...measurements, measuredPackVoltageV: event.target.value })} /></label>
              <label>Cycle count<input name="cycleCount" type="number" min="0" max="1000000"
                value={measurements.cycleCount} onChange={(event) => setMeasurements({ ...measurements, cycleCount: event.target.value })} /></label>
            </div>
            {result === 'service-required' && <label>Defect description
              <textarea name="defectDescription" required maxLength={1000} rows={2} value={defectDescription}
                onChange={(event) => setDefectDescription(event.target.value)} /></label>}
            {publicNote}
            {evidence}
            {result === 'passed' && defects.some(({ status }) => status === 'open') &&
              <p className="muted">A passed inspection leaves existing defects open. Use Record repair when an issue has been addressed.</p>}
          </>}
          <label>Service date<input type="date" name="date" required max={today} defaultValue={today} /></label>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="form-actions">
        <button type="button" className="button secondary" disabled={Boolean(busy)} onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary" disabled={Boolean(busy) || reconcile || (repair && !openDefects.length)}>
          {busy ? 'Saving to registry…' : 'Save service event'}
        </button>
      </div>
    </form>
  </dialog>;
}
