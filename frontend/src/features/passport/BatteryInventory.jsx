import { useState } from 'react';
import { Archive, ArrowUpRight, BatteryCharging, RotateCcw, Search } from 'lucide-react';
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
  const [archived, setArchived] = useState(null);
  const [management, setManagement] = useState('register');
  const [archivePending, setArchivePending] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [archiveNotice, setArchiveNotice] = useState('');
  const inventory = archived ?? batteries;
  const model = models.find((entry) => entry.id === modelId);
  const modelById = new Map(models.map((entry) => [entry.id, entry]));
  const inventoryModels = [...new Map(inventory.filter(({ modelId }) => modelId)
    .map(({ modelId, modelName }) => [modelId, modelName ?? modelById.get(modelId)?.model ?? modelId]))]
    .sort((a, b) => a[1].localeCompare(b[1]));
  const activeFilter = inventoryModels.some(([id]) => id === inventoryModel) ? inventoryModel : '';
  const query = filter.trim().toLowerCase();
  const visible = inventory.filter((battery) => {
    const entry = modelById.get(battery.modelId);
    return (!activeFilter || battery.modelId === activeFilter) &&
      [battery.serialNumber, battery.batteryId, battery.modelName, battery.modelId, entry?.model, entry?.manufacturer]
      .some((value) => value?.toLowerCase().includes(query));
  });

  const needReview = batteries.filter(({ status }) => status !== 'registered').length;
  const inspector = role === 'inspector';
  const heading = canRegister ? 'Battery inventory' : inspector ? 'Service workspace' : 'Find a passport';

  async function showArchived() {
    setArchiveBusy(true);
    setArchiveError('');
    try {
      setArchived((await passportApi.archived()).batteries);
      setInventoryModel('');
      setArchivePending(null);
    } catch (failure) {
      setArchiveError(failure.message);
    } finally {
      setArchiveBusy(false);
    }
  }

  async function changeArchive(battery) {
    const restore = archived !== null;
    setArchiveBusy(true);
    setArchiveError('');
    setArchiveNotice('');
    try {
      await passportApi[restore ? 'restore' : 'archive'](battery.batteryId);
      setArchivePending(null);
      setArchiveNotice(restore ? 'Battery restored to active inventory.' : 'Battery archived. You can restore it from Archived.');
      if (restore) setArchived((entries) => entries.filter(({ batteryId }) => batteryId !== battery.batteryId));
      await onRefresh();
    } catch (failure) {
      setArchiveError(failure.message);
    } finally {
      setArchiveBusy(false);
    }
  }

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
    <section className="hero inventory-hero"><div><h1>{heading}</h1>
      {inspector && <p>Open a battery to review its history or record service.</p>}</div>
      {canRegister && needReview > 0 && <span className="status" data-status="check-required">{needReview} need review</span>}
    </section>
    {error && <p className="message error" role="alert">{error}</p>}
    <div className={canRegister ? 'workspace-grid inventory-grid' : 'inventory-wide'}>
      <section className="panel inventory-panel">
        <header className="panel-header inventory-panel-header"><div><h2>{inspector ? 'Batteries for service' : canRegister ? 'Batteries' : 'Passports'}</h2>
          <p>{loading ? 'Loading…' : `${visible.length}${visible.length !== inventory.length ? ` of ${inventory.length}` : ''} shown`}</p></div>
          {canRegister && <div className="inventory-tabs" role="group" aria-label="Inventory status">
            <button type="button" disabled={archiveBusy} aria-pressed={archived === null} onClick={() => {
              setArchived(null); setInventoryModel(''); setArchivePending(null); setArchiveError('');
            }}>Active</button>
            <button type="button" disabled={archiveBusy} aria-pressed={archived !== null}
              onClick={() => void showArchived()}>Archived</button>
          </div>}
        </header>
        <div className="detail-body">
          {archiveError && <p className="message error" role="alert">{archiveError}</p>}
          {archiveNotice && <p className="message success" role="status">{archiveNotice}</p>}
          <div className="inventory-filters">
            <label><span><Search size={14} /> Search batteries</span><input value={filter} onChange={(event) => setFilter(event.target.value)}
              placeholder="Serial, model or passport ID" /></label>
            <label>Filter by model<select className="catalog-select" value={activeFilter} onChange={(event) => setInventoryModel(event.target.value)}>
              <option value="">All models</option>
              {inventoryModels.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
          </div>
          {loading ? <p className="inventory-note" role="status">Loading batteries…</p>
            : visible.length ? <><div className="inventory-table-head" aria-hidden="true">
              <span>Serial</span><span>Model</span><span>Actions</span>
            </div><ul className="inventory-list">{visible.map((battery) => {
              const item = modelById.get(battery.modelId);
              const restore = archived !== null;
              const serial = battery.serialNumber ?? battery.batteryId;
              return <li key={battery.batteryId} className="inventory-entry"><div className="inventory-entry-row">
                <div className="unit-main"><strong>{serial}</strong>
                  {!restore && battery.status !== 'registered' && <span className="status" data-status={battery.status}>{battery.status.replaceAll('_', ' ')}</span>}
                </div>
                <div className="unit-model"><span>{item?.model ?? battery.modelName ?? 'Model unavailable'}</span>
                  {item && <small>{item.revision}</small>}</div>
                <div className="inventory-row-actions">
                  {!restore && <button type="button" className="button sm inventory-open" aria-label={`Open ${serial}`}
                    onClick={() => onOpen(battery.batteryId)}>{inspector ? 'View service' : 'Open'} <ArrowUpRight size={15} /></button>}
                  {canRegister && (restore || battery.status === 'registered') && <button type="button"
                    className={`button ghost sm inventory-action ${restore ? '' : 'inventory-archive'}`}
                    disabled={archiveBusy} aria-label={`${restore ? 'Restore' : 'Archive'} ${serial}`}
                    title={restore ? undefined : 'Archive battery'}
                    onClick={() => restore ? void changeArchive(battery) : setArchivePending(battery.batteryId)}>
                    {restore ? <><RotateCcw size={15} /> Restore</> : <Archive size={16} />}
                  </button>}
                </div>
                </div>
                {archivePending === battery.batteryId && <div className="inventory-confirm">
                  <p>Archive <strong>{battery.serialNumber ?? battery.batteryId}</strong>? Its CellTrace link will be unavailable until restored.</p>
                  <div>
                    <button type="button" className="button secondary sm" disabled={archiveBusy} onClick={() => setArchivePending(null)}>Cancel</button>
                    <button type="button" className="button primary sm" disabled={archiveBusy} onClick={() => void changeArchive(battery)}>Archive battery</button>
                  </div>
                </div>}
              </li>;
            })}</ul></> : <p className="inventory-note">{query || activeFilter ? 'No batteries match your filters.' : archived ? 'No archived batteries.' : 'No batteries registered yet.'}</p>}
        </div>
      </section>
      {canRegister && <div className="side-column inventory-management">
        <div className="inventory-tabs management-tabs" role="group" aria-label="Catalog and registration">
          <button type="button" aria-pressed={management === 'register'} onClick={() => setManagement('register')}>Register</button>
          <button type="button" aria-pressed={management === 'catalog'} onClick={() => setManagement('catalog')}>Import models</button>
        </div>
        <section className="panel" hidden={management !== 'register'}>
        <header className="panel-header"><h2>Register battery</h2><BatteryCharging size={18} /></header>
        <form className="detail-body registration-form" onSubmit={register}>
          <LabelIntake models={models} onApply={(draft) => {
            if (draft.modelId) setModelId(draft.modelId);
            if (draft.serialNumber) setSerialNumber(draft.serialNumber);
            if (draft.manufacturingYear) setManufacturingYear(String(draft.manufacturingYear));
            setFormError(''); setExisting('');
          }} />
          <fieldset disabled={busy || blocked || loading || !models.length}>
            <label>Battery model<select className="catalog-select" name="modelId" required value={modelId} onChange={(event) => {
              setModelId(event.target.value); setExisting(''); setFormError('');
            }}>
              <option value="">Choose a model</option>
              {models.map((entry) => <option key={entry.id} value={entry.id}>{entry.model} · {entry.revision} · {entry.deviceType}</option>)}
            </select></label>
            {model && <div className="model-summary">
              <strong>{model.manufacturer}</strong>
              <span>{model.specifications.nominalVoltageV} V · {model.specifications.capacityAh} Ah{model.specifications.configuration ? ` · ${model.specifications.configuration}` : ''}</span>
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
      </section><div hidden={management !== 'catalog'}><CatalogImport onImported={onRefresh} /></div></div>}
    </div>
  </>;
}
