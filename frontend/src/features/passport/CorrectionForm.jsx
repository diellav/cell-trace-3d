import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function CorrectionForm({ defect, busy, error, onClose, onSubmit }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void onSubmit('correctDefect', { defectId: defect.id, reason: values.reason.trim() });
  }

  return <dialog ref={dialog} aria-labelledby="correction-title" className="service-dialog"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit}>
      <header className="dialog-header">
        <div><span className="eyebrow">{defect.id}</span><h2 id="correction-title">Correct defect record</h2>
          <p>Marks the record as entered in error and saves a new passport version.</p></div>
        <button type="button" className="icon-button" aria-label="Close" disabled={Boolean(busy)} onClick={onClose}><X size={18} /></button>
      </header>
      <div className="dialog-body">
        <div className="callout"><AlertTriangle size={16} aria-hidden="true" />
          <p>This preserves {defect.id}. The reason and your account are recorded in the passport. Only use this when the defect was entered incorrectly. This record has no repair attached.</p></div>
        <fieldset disabled={Boolean(busy)}>
          <label>Reason for correction<textarea name="reason" required minLength={5} maxLength={500} rows={4} /></label>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="form-actions">
        <button type="button" className="button secondary" disabled={Boolean(busy)} onClick={onClose}>Cancel</button>
        <button type="submit" className="button danger-solid" disabled={Boolean(busy)}>{busy ? 'Saving to registry…' : 'Correct record'}</button>
      </div>
    </form>
  </dialog>;
}
