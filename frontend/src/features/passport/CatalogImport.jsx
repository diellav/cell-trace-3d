import { useState } from 'react';
import { passportApi } from '../../api/passports.js';

export default function CatalogImport({ onImported }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(previewOnly) {
    if (!file) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (file.size > 48_000) throw new Error('Choose a CSV file of at most 48 KB.');
      const { models } = await passportApi.importModels(await file.text(), previewOnly);
      if (previewOnly) setPreview(models);
      else {
        setPreview(null);
        setNotice(`${models.filter(({ status }) => status === 'new').length} model revisions added to the catalog.`);
        await onImported();
      }
    } catch (failure) {
      setError(failure.message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel">
    <header className="panel-header"><div><h2>Import model catalog</h2><p>Upload model revisions and optional measured geometry.</p></div></header>
    <div className="detail-body registration-form">
      <fieldset disabled={busy}>
        <a href="/battery-models-template.csv" download>Download CSV template</a>
        <p className="muted">Optional 3D fields record cell format and cell or pack dimensions in millimetres. Empty fields create an illustrative layout; the system does not guess product dimensions.</p>
        <label>Model CSV<input type="file" accept=".csv,text/csv" onChange={(event) => {
          setFile(event.target.files[0] ?? null);
          setPreview(null);
          setError('');
          setNotice('');
        }} /></label>
        <button type="button" className="button secondary" disabled={!file} onClick={() => void run(true)}>
          {busy ? 'Processing…' : 'Preview import'}
        </button>
        {preview && <>
          <ul className="inventory-list">{preview.map((item, index) => <li key={index}>
            <strong>{item.model} · {item.revision}</strong> · {item.status === 'new' ? 'New' : 'Already in catalog'}
            {!item.layout && ` · ${item.geometry ? 'Pack dimensions included' : 'Pack-level view'}`}
            {item.layout && ` · ${item.geometry ? 'Physical dimensions included' : 'Illustrative 3D layout'}`}
          </li>)}</ul>
          <button type="button" className="button primary" disabled={!preview.some(({ status }) => status === 'new')}
            onClick={() => void run(false)}>Import models</button>
        </>}
      </fieldset>
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
    </div>
  </section>;
}
