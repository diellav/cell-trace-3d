import { useEffect, useState, useSyncExternalStore } from 'react';
import { Activity, ArrowLeft, BatteryCharging, Boxes, Database, RefreshCw, ShieldCheck } from 'lucide-react';
import { passportApi, readerApi } from './api/passports.js';
import BatteryInventory from './features/passport/BatteryInventory.jsx';
import BatteryMap from './features/passport/BatteryMap.jsx';
import { ComponentDetails, History, PassportMetrics, RegistryDetails } from './features/passport/PassportDetails.jsx';
import ServiceForm from './features/passport/ServiceForm.jsx';
import CorrectionForm from './features/passport/CorrectionForm.jsx';
import { usePassport } from './features/passport/usePassport.js';
import PassportReader from './features/passport/PassportReader.jsx';
import ManufacturerAccess from './features/passport/ManufacturerAccess.jsx';
import AIInsights from './features/passport/AIInsights.jsx';

const views = [
  { id: 'batteries', title: 'Batteries', label: 'Batteries', Icon: BatteryCharging },
  { id: 'passport', title: 'Battery passport', label: 'Passport', Icon: Boxes },
  { id: 'history', title: 'Service history', label: 'Service history', Icon: Activity },
  { id: 'registry', title: 'Registry verification', label: 'Verification', Icon: ShieldCheck },
];

function subscribeToView(callback) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

const getView = () => views.find(({ id }) => window.location.hash === `#${id}`) ?? views[0];

export default function App() {
  const mode = new URL(window.location.href).searchParams;
  const readerId = mode.get('battery');
  if (readerId && mode.get('view') === 'reader') {
    return <PassportReader key={readerId} batteryId={readerId} />;
  }
  return <ManufacturerAccess>{(session) => <ManufacturerWorkspace {...session} />}</ManufacturerAccess>;
}

function ManufacturerWorkspace({ user, signOut, busy, error }) {
  const view = useSyncExternalStore(subscribeToView, getView);
  const [batteryId, setBatteryId] = useState(() => new URL(window.location.href).searchParams.get('battery'));
  const [batteries, setBatteries] = useState([]);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState('');
  const reader = user.role === 'reader';

  async function loadInventory() {
    setLoading(true);
    setInventoryError('');
    try {
      const [units, catalog] = reader
        ? [await readerApi.list(), { models: [] }]
        : await Promise.all([passportApi.list(), passportApi.models()]);
      setBatteries(units.batteries);
      setModels(catalog.models);
      return units.batteries;
    } catch (error) {
      setInventoryError(error.message);
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (reader || view.id === 'batteries') void loadInventory(); }, [reader, view.id]);

  function openBattery(id) {
    const url = new URL(window.location.href);
    url.searchParams.set('battery', id);
    if (reader) {
      url.searchParams.set('view', 'reader');
      url.searchParams.set('from', 'inventory');
      url.hash = '';
      window.location.assign(url);
      return;
    }
    window.history.replaceState(null, '', url);
    setBatteryId(id);
    window.location.hash = 'passport';
  }

  return <div className="shell">
    <aside className="sidebar">
      <a className="brand" href="#batteries"><span><BatteryCharging size={23} /></span><strong>CellTrace<small> 3D</small></strong></a>
      <nav aria-label="Workspace">
        {(reader ? views.slice(0, 1) : views).map(({ id, label, Icon }) => <a key={id} href={`#${id}`}
          aria-current={view.id === id ? 'page' : undefined}><Icon size={17} /> {label}</a>)}
      </nav>
      <div className="sidebar-footer"><Database size={16} /> {user.username} · {user.role}</div>
      <button className="button secondary" disabled={busy} onClick={() => void signOut()}>Sign out</button>
    </aside>
    <main>
      {error && <p className="message error" role="alert">{error}</p>}
      {reader || view.id === 'batteries' ? <>
        <header className="topbar"><span>Batteries</span>
          <button className="button secondary" disabled={loading} onClick={() => void loadInventory()}><RefreshCw size={16} /> Reload</button>
        </header>
        <div className="workspace"><BatteryInventory batteries={batteries} models={models} loading={loading}
          error={inventoryError} onOpen={openBattery} onRegistered={({ batteryId: id }) => openBattery(id)}
          onRefresh={loadInventory} role={user.role} /></div>
      </> : batteryId ? <PassportWorkspace key={batteryId} batteryId={batteryId} view={view} />
        : <div className="workspace"><h1>{view.title}</h1><p className="message">Select a battery to open this view.</p>
          <a className="button primary" href="#batteries">Browse batteries</a></div>}
    </main>
  </div>;
}

function PassportWorkspace({ batteryId, view }) {
  const { passport, state, busy, verification, error, notice, reconcile, reload, perform } = usePassport(batteryId);
  const [selectedId, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const [hasInsights, setHasInsights] = useState(false);
  const data = passport?.data;
  const selected = selectedId ?? data?.components[0]?.id;
  const unavailable = state !== 'ready' || reconcile;
  const readerUrl = new URL(window.location.pathname, window.location.origin);
  readerUrl.searchParams.set('view', 'reader');
  readerUrl.searchParams.set('battery', batteryId);
  readerUrl.searchParams.set('from', 'workspace');
  readerUrl.searchParams.set('section', view.id);
  const componentDetails = <ComponentDetails data={data} selected={selected} disabled={unavailable || Boolean(busy)}
    onCorrect={(defect) => setForm({ action: 'correctDefect', defect })}
    onInspect={() => setForm('inspect')} onRepair={() => setForm('repair')} />;

  async function save(action, payload) {
    if (await perform(action, payload)) {
      if (payload.componentId) setSelected(payload.componentId);
      setForm(null);
    }
  }

  return <>
      <header className="topbar"><span>{view.title}</span>
        <div className="workspace-actions">
          {passport && <a className="button primary" href={readerUrl.href}>Open reader view</a>}
          <button className="button secondary" onClick={() => void reload()} disabled={Boolean(busy)}>
            <RefreshCw size={16} /> {busy === 'reload' ? 'Loading…' : 'Reload'}
          </button>
        </div>
      </header>
      <div className="workspace">
        <section className="hero" aria-labelledby="battery-title">
          <div><span className="eyebrow">{view.id === 'passport' ? 'DIGITAL PRODUCT PASSPORT' : data?.battery.serialNumber ?? 'BATTERY PASSPORT'}</span>
            <h1 id="battery-title">{view.id === 'passport' ? data?.battery.serialNumber ?? 'Battery passport' : view.title}</h1>
            <p>{view.id === 'passport'
              ? data ? `${data.battery.model} · ${data.battery.manufacturer} · Simulated battery` : 'Battery identification and specifications'
              : view.id === 'history' ? 'Review service events or record an intervention.' : 'Review the passport record stored in Compellio.'}</p>
          </div>
          {passport && <span className="tag version">Passport v{passport.registryVersion}</span>}
        </section>
        {state === 'loading' && <p role="status" className="message">Loading the passport from CellTrace API…</p>}
        {state === 'empty' && <p className="message">This battery was not found. <a href="#batteries">Browse batteries</a></p>}
        {error && !form && <p role="alert" className="message error">{error}</p>}
        {notice && <p role="status" className="message success">{notice}</p>}
        {passport && <AIInsights batteryId={batteryId} hidden={view.id !== 'passport'} onGenerated={() => setHasInsights(true)} />}
        {view.id === 'passport' && <>
        <PassportMetrics data={data} />
        <div className="workspace-grid">
          <div className="main-column">
            <BatteryMap battery={data?.battery} specifications={data?.technical_specifications}
              components={data?.components} defects={data?.defect_records} selected={selected} onSelect={setSelected} />
          </div>
          <div className="side-column">
            {componentDetails}
            {data && <section className="panel identity">
              <header className="panel-header"><h2>Battery identity</h2></header>
              <dl className="detail-body"><dt>Serial</dt><dd>{data.battery.serialNumber}</dd>
                <dt>CellTrace ID</dt><dd className="mono">{data.battery.id}</dd>
                {data.battery.modelRevision && <><dt>Model revision</dt><dd>{data.battery.modelRevision}</dd></>}
                <dt>Category</dt><dd>{data.battery.category}</dd>
                <dt>Chemistry</dt><dd>{data.technical_specifications.chemistry}</dd>
                <dt>Configuration</dt><dd>{data.technical_specifications.configuration ?? 'Not documented'}</dd>
                {data.battery.manufacturingDate && <><dt>Manufactured</dt><dd>{data.battery.manufacturingDate}</dd></>}
                {data.battery.manufacturingYear && <><dt>Manufacturing year</dt><dd>{data.battery.manufacturingYear}</dd></>}
              </dl>
            </section>}
          </div>
        </div></>}
        {view.id === 'history' && <>
          <div className="history-return">
            <button className="button secondary" onClick={() => {
              window.location.hash = 'passport';
              window.setTimeout(() => document.getElementById('ai-insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
            }}><ArrowLeft size={16} /> Back to AI Insights</button>
            <span>{hasInsights ? 'Your generated summary stays open while you review the source records.' : 'Return to passport analysis.'}</span>
          </div>
          <div className="workspace-grid">
          <History data={data} onCorrect={(defect) => setForm({ action: 'correctDefect', defect })} />
          <div className="side-column">
            {data && <section className="panel detail-body"><label>Component
              <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                {data.components.map(({ id }) => <option key={id}>{id}</option>)}
              </select>
            </label></section>}
            {componentDetails}
          </div>
        </div></>}
        {view.id === 'registry' && <div className="verification-view">
          <RegistryDetails passport={passport} verification={verification} disabled={unavailable} busy={busy}
            onVerify={() => void perform('verify')} />
        </div>}
      </div>
    {typeof form === 'string' && passport && <ServiceForm action={form} passport={passport} selected={selected}
      busy={busy} error={error} reconcile={reconcile} onClose={() => setForm(null)} onSubmit={save} />}
    {form !== null && typeof form === 'object' && passport && <CorrectionForm defect={form.defect} busy={busy} error={error}
      onClose={() => setForm(null)} onSubmit={save} />}
  </>;
}
