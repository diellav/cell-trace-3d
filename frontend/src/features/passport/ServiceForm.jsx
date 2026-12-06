import { useEffect, useRef, useState } from 'react';
import InspectionCopilot from './InspectionCopilot.jsx';

export default function ServiceForm({ action, passport, selected, busy, error, reconcile, onClose, onSubmit }) {
  const dialog = useRef(null);
  const repair = action === 'repair';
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

  return <dialog ref={dialog} aria-labelledby="service-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    className="service-dialog">
    <form onSubmit={submit}>
      <h2 id="service-title">{repair ? 'Record repair' : 'Add inspection'}</h2>
      <p>Record a service event for {passport.batteryId}.</p>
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
          <p className="muted">Evidence is saved in the public passport registry. Do not enter confidential information or personal data.</p>
          <label>Evidence note <span className="muted">(optional, public)</span><textarea name="evidenceDescription" maxLength={500} rows={2} /></label>
          <label>Public evidence URL <span className="muted">(optional)</span><input name="evidenceUri" type="url" maxLength={1000} placeholder="https://…" /></label>
        </> : <>
          <label>Defect location<select value={locationType} onChange={(event) => setLocationType(event.target.value)}>
            <option value="component">Known component</option><option value="area">Area</option>
            <option value="pack">Whole battery pack</option><option value="unknown">Unknown</option>
          </select></label>
          {locationType === 'component' && <label>Component<select name="componentId" required value={componentId}
            onChange={(event) => setComponentId(event.target.value)}>
            <option value="" disabled>Select component</option>
            {components.map(({ id }) => <option key={id}>{id}</option>)}
          </select></label>}
          {(locationType === 'area' || locationType === 'pack') && <label>{locationType === 'area' ? 'Area' : 'Pack label'}
            <input name="locationLabel" required={locationType === 'area'} maxLength={120} value={locationLabel}
              onChange={(event) => setLocationLabel(event.target.value)} placeholder={locationType === 'area' ? 'e.g. Main connector area' : 'Battery pack'} />
          </label>}
          <label>Result<select name="result" required value={result} onChange={(event) => setResult(event.target.value)}>
            <option value="" disabled>Choose result</option><option value="passed">Passed</option>
            <option value="service-required">Service required</option></select></label>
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
          <p className="muted">Inspection notes and evidence references are saved in the public passport registry. Do not enter confidential information or personal data.</p>
          <label>Evidence note <span className="muted">(optional, public)</span><textarea name="evidenceDescription" maxLength={500} rows={2} /></label>
          <label>Public evidence URL <span className="muted">(optional)</span><input name="evidenceUri" type="url" maxLength={1000} placeholder="https://…" /></label>
          {result === 'passed' && defects.some(({ status }) => status === 'open') &&
            <p className="muted">A passed inspection leaves existing defects open. Use Record repair when an issue has been addressed.</p>}
        </>}
        <label>Service date<input type="date" name="date" required /></label>
      </fieldset>
      <div className="form-actions">
        <button type="button" className="button secondary" disabled={Boolean(busy)} onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary" disabled={Boolean(busy) || reconcile || (repair && !openDefects.length)}>
          {busy ? 'Saving to registry…' : 'Save service event'}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </dialog>;
}
