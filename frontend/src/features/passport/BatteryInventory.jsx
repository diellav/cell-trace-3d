import { useState } from 'react';
import { BatteryCharging, Search } from 'lucide-react';
import { passportApi } from '../../api/passports.js';
import CatalogImport from './CatalogImport.jsx';
import LabelIntake from './LabelIntake.jsx';

export default function BatteryInventory({ batteries, models, loading, error, onOpen, onRegistered, onRefresh, role }) {
  const currentYear = new Date().getUTCFullYear();
  const canRegister = role === 'manufacturer';
  const [filter, setFilter] = useState('');
  const [inventoryModel, setInventoryModel] = useState('');
  const [modelId, setModelId] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [manufacturingYear, setManufacturingYear] = useState(String(currentYear));
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [formError, setFormError] = useState('');
  const [existing, setExisting] = useState('');
  const model = models.find((entry) => entry.id === modelId);
  const modelById = new Map(models.map((entry) => [entry.id, entry]));
  const inventoryModels = [...new Map(batteries.filter(({ modelId }) => modelId)
    .map(({ modelId, modelName }) => [modelId, modelName ?? modelById.get(modelId)?.model ?? modelId]))]
    .sort((a, b) => a[1].localeCompare(b[1]));
  const activeFilter = inventoryModels.some(([id]) => id === inventoryModel) ? inventoryModel : '';
  const query = filter.trim().toLowerCase();
  const visible = batteries.filter((battery) => {
    const entry = modelById.get(battery.modelId);
    return (!activeFilter || battery.modelId === activeFilter) &&
      [battery.serialNumber, battery.batteryId, battery.modelName, battery.modelId, entry?.model, entry?.manufacturer]
      .some((value) => value?.toLowerCase().includes(query));
  });

  async function register(event) {
    event.preventDefault();
    setBusy(true);
    setFormError('');
    setExisting('');
    try {
      const { passport } = await passportApi.register({ modelId, serialNumber: serialNumber.trim(), manufacturingYear: Number(manufacturingYear) });
      onRegistered(passport);
    } catch (failure) {
      setExisting(failure.batteryId ?? '');
      setFormError(failure.message);
      if (failure.uncertain) setBlocked(true);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="hero"><div><span className="eyebrow">{role.toUpperCase()} WORKSPACE</span><h1>Batteries</h1>
      <p>{canRegister ? 'Register a battery from your product line, then open its passport for a buyer or recycler.'
        : role === 'inspector' ? 'Find a registered battery to view and record service events.'
        : 'Find a registered battery to read its service history and verify its passport.'}</p></div></section>
    {error && <p className="message error" role="alert">{error}</p>}
    <div className={canRegister ? 'workspace-grid inventory-grid' : 'verification-view'}>
      <section className="panel">
        <header className="panel-header"><h2>Battery inventory</h2><span className="tag">{loading ? 'Loading…' : `${visible.length} of ${batteries.length}`}</span></header>
        <div className="detail-body">
          <div className="inventory-filters">
            <label><span><Search size={14} /> Search batteries</span><input value={filter} onChange={(event) => setFilter(event.target.value)}
              placeholder="Serial, model or passport ID" /></label>
            <label>Filter by model<select value={activeFilter} onChange={(event) => setInventoryModel(event.target.value)}>
              <option value="">All models</option>
              {inventoryModels.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
          </div>
          {loading ? <p className="inventory-note" role="status">Loading batteries…</p>
            : visible.length ? <ul className="inventory-list">{visible.map((battery) => {
              const item = modelById.get(battery.modelId);
              return <li key={battery.batteryId}><button type="button" className="unit-row" onClick={() => onOpen(battery.batteryId)}>
                <span><strong>{battery.serialNumber ?? battery.batteryId}</strong>
                  <small>{item ? `${item.model} · ${item.revision}` : battery.modelName ?? 'Model unavailable'}{battery.version ? ` · v${battery.version}` : ''}</small></span>
                <span className="status">{battery.status.replaceAll('_', ' ')}</span>
              </button></li>;
            })}</ul> : <p className="inventory-note">{query ? 'No batteries match your search.' : 'No batteries registered yet.'}</p>}
        </div>
      </section>
      {canRegister && <div className="side-column"><section className="panel">
        <header className="panel-header"><div><h2>Register battery</h2><p>Use the model code and serial on the unit label.</p></div><BatteryCharging size={20} /></header>
        <form className="detail-body registration-form" onSubmit={register}>
          <LabelIntake models={models} onApply={(draft) => {
            if (draft.modelId) setModelId(draft.modelId);
            if (draft.serialNumber) setSerialNumber(draft.serialNumber);
            if (draft.manufacturingYear) setManufacturingYear(String(draft.manufacturingYear));
            setFormError(''); setExisting('');
          }} />
          <fieldset disabled={busy || blocked || loading || !models.length}>
            {models[0] && <div className="model-summary"><span>Passport issuer</span><strong>{models[0].manufacturer}</strong></div>}
            <label>Battery model<select name="modelId" required value={modelId} onChange={(event) => {
              setModelId(event.target.value); setExisting(''); setFormError('');
            }}>
              <option value="">Choose a model</option>
              {models.map((entry) => <option key={entry.id} value={entry.id}>{entry.model} · {entry.revision} · {entry.deviceType}</option>)}
            </select></label>
            {model && <div className="model-summary">
              <span>{model.specifications.nominalVoltageV} V · {model.specifications.capacityAh} Ah · {model.specifications.configuration ?? 'Pack-level view'}
                {model.geometry?.packDimensionsMm ? ' · Measured pack dimensions' : ' · Illustrative 3D shape'}</span>
            </div>}
            <label>Serial number<input name="serialNumber" required maxLength={80} value={serialNumber}
              onChange={(event) => { setSerialNumber(event.target.value); setExisting(''); setFormError(''); }} /></label>
            <label>Manufacturing year<input name="manufacturingYear" type="number" required min="1990" max={currentYear}
              step="1" value={manufacturingYear} onChange={(event) => setManufacturingYear(event.target.value)} /></label>
            <button className="button primary" type="submit" disabled={!modelId || !serialNumber.trim() || Boolean(existing)}>
              {busy ? 'Registering…' : 'Register battery'}
            </button>
          </fieldset>
          {formError && <p className="message error" role="alert">{formError}</p>}
          {existing && <button className="button secondary" type="button" onClick={() => onOpen(existing)}>Open existing passport</button>}
          {blocked && <button className="button secondary" type="button" onClick={async () => {
            const updated = await onRefresh();
            if (!updated) return;
            const match = updated.find((battery) => battery.modelId === modelId &&
              battery.serialNumber?.toUpperCase() === serialNumber.trim().toUpperCase());
            if (match) setExisting(match.batteryId);
            setBlocked(false);
          }}>Check inventory</button>}
        </form>
      </section><CatalogImport onImported={onRefresh} /></div>}
    </div>
  </>;
}
