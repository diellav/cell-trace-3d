import { useEffect, useRef, useState } from 'react';

export default function ServiceForm({ action, passport, selected, busy, error, reconcile, onClose, onSubmit }) {
  const dialog = useRef(null);
  const repair = action === 'repair';
  const [result, setResult] = useState('passed');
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
    void onSubmit(action, values);
  }

  return <dialog ref={dialog} aria-labelledby="service-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    className="service-dialog">
    <form onSubmit={submit}>
      <h2 id="service-title">{repair ? 'Record repair' : 'Add inspection'}</h2>
      <p>Record a service event for {passport.batteryId}.</p>
      <fieldset disabled={Boolean(busy)}>
        {repair ? <>
          <label>Open defect<select name="defectId" required defaultValue={preferred?.id ?? ''}>
            <option value="" disabled>Select a defect</option>
            {openDefects.map(({ id, componentId }) => <option key={id} value={id}>{id} · {componentId}</option>)}
          </select></label>
          <label>Service center<input name="serviceCenter" required maxLength={200} /></label>
          <label>Repair description<textarea name="description" required maxLength={1000} rows={3} /></label>
        </> : <>
          <label>Component<select name="componentId" required defaultValue={selected}>
            {components.map(({ id }) => <option key={id}>{id}</option>)}
          </select></label>
          <label>Result<select name="result" value={result} onChange={(event) => setResult(event.target.value)}><option value="passed">Passed</option>
            <option value="service-required">Service required</option></select></label>
          <div className="field-grid">
            <label>Health (%)<input name="stateOfHealthPercent" type="number" min="0" max="100" step="0.01" /></label>
            <label>Voltage (V)<input name="measuredPackVoltageV" type="number" min="0" max="1000" step="0.01" /></label>
            <label>Cycle count<input name="cycleCount" type="number" min="0" max="1000000" /></label>
          </div>
          {result === 'service-required' && <label>Defect description <span className="muted">(optional)</span>
            <textarea name="defectDescription" maxLength={1000} rows={2} /></label>}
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
