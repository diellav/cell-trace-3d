import { useEffect, useRef } from 'react';

export default function CorrectionForm({ defect, busy, error, onClose, onSubmit }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
    return () => dialog.current.close();
  }, []);

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void onSubmit('correctDefect', { defectId: defect.id, reason: values.reason.trim() });
  }

  return <dialog ref={dialog} aria-labelledby="correction-title" className="service-dialog"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit}>
      <h2 id="correction-title">Correct defect record</h2>
      <p>This preserves {defect.id} and marks it as entered in error. The reason and your account are recorded in a new passport version.</p>
      <p className="muted">Only use this when the defect was entered incorrectly. This record has no repair attached.</p>
      <fieldset disabled={Boolean(busy)}>
        <label>Reason for correction<textarea name="reason" required minLength={5} maxLength={500} rows={4} /></label>
      </fieldset>
      <div className="form-actions">
        <button type="button" className="button secondary" disabled={Boolean(busy)} onClick={onClose}>Cancel</button>
        <button type="submit" className="button primary" disabled={Boolean(busy)}>{busy ? 'Saving to registry…' : 'Correct record'}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </dialog>;
}
