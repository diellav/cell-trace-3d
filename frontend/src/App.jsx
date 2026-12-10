import { useEffect, useState, useSyncExternalStore } from 'react';
import { Activity, ArrowLeft, ArrowUpRight, BatteryCharging, Boxes, ChevronRight, ClipboardList, RefreshCw, ShieldCheck, Wrench } from 'lucide-react';
import { passportApi, readerApi } from './api/passports.js';
import BatteryInventory from './features/passport/BatteryInventory.jsx';
import BatteryMap from './features/passport/BatteryMap.jsx';
import { ComponentDetails, History, PassportOverview } from './features/passport/PassportDetails.jsx';
import RegistryExplorer from './features/passport/RegistryExplorer.jsx';
import ServiceForm from './features/passport/ServiceForm.jsx';
import CorrectionForm from './features/passport/CorrectionForm.jsx';
import { usePassport } from './features/passport/usePassport.js';
import PassportReader from './features/passport/PassportReader.jsx';
import ManufacturerAccess from './features/passport/ManufacturerAccess.jsx';
import AIInsights from './features/passport/AIInsights.jsx';
import WorkspaceSidebar from './features/passport/WorkspaceSidebar.jsx';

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
    return <ManufacturerAccess allowAnonymous>{(session) =>
      <PassportReader key={readerId} batteryId={readerId} session={session} />}
    </ManufacturerAccess>;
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
  const inspector = user.role === 'inspector';
  const homeLabel = reader ? 'Passports' : inspector ? 'Service workspace' : 'Inventory';
  const currentBattery = batteries.find((battery) => battery.batteryId === batteryId);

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
    window.location.hash = inspector ? 'history' : 'passport';
  }

  return <div className="shell" data-workspace={user.role}>
    <WorkspaceSidebar homeHref="#batteries" homeLabel={homeLabel} homeActive={reader || view.id === 'batteries'}
      current={!reader && batteryId ? { href: inspector ? '#history' : '#passport', label: currentBattery?.serialNumber ?? 'Selected battery' } : null}
      user={user} busy={busy} signOut={signOut} />
    <main>
      {error && <p className="message error" role="alert">{error}</p>}
      {reader || view.id === 'batteries' ? <>
        <header className="topbar">
          <nav className="crumbs" aria-label="Breadcrumb"><span aria-current="page">{reader ? 'Passports' : inspector ? 'Service' : 'Inventory'}</span></nav>
          <button className="button secondary sm" disabled={loading} onClick={() => void loadInventory()}><RefreshCw size={15} /> Reload</button>
        </header>
        <div className="workspace"><BatteryInventory batteries={batteries} models={models} loading={loading}
          error={inventoryError} onOpen={openBattery} onRegistered={({ batteryId: id }) => openBattery(id)}
          onRefresh={loadInventory} role={user.role} /></div>
      </> : batteryId ? <PassportWorkspace key={batteryId} batteryId={batteryId} view={view} inspector={inspector} homeLabel={homeLabel} />
        : <div className="workspace">
          <section className="empty-state">
            <h1>No battery open</h1>
            <p className="muted">Choose a battery from the inventory to see its passport, service history and registry verification.</p>
            <a className="button primary" href="#batteries">Browse batteries</a>
          </section>
        </div>}
    </main>
  </div>;
}

function PassportWorkspace({ batteryId, view, inspector, homeLabel }) {
  const { passport, state, busy, error, notice, reconcile, reload, perform } = usePassport(batteryId);
  const [selectedId, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const [hasInsights, setHasInsights] = useState(false);
  const data = passport?.data;
  const selected = selectedId ?? data?.components[0]?.id;
  const unavailable = state !== 'ready' || reconcile;
  const openDefects = data?.defect_records.filter(({ status }) => status === 'open').length ?? 0;
  const serial = data?.battery.serialNumber ?? batteryId;
  const readerUrl = new URL(window.location.pathname, window.location.origin);
  readerUrl.searchParams.set('view', 'reader');
  readerUrl.searchParams.set('battery', batteryId);
  readerUrl.searchParams.set('from', 'workspace');
  readerUrl.searchParams.set('section', view.id);
  const componentDetails = <ComponentDetails data={data} selected={selected} disabled={unavailable || Boolean(busy)}
    showActions={!inspector || view.id !== 'history'}
    onCorrect={(defect) => setForm({ action: 'correctDefect', defect })}
    onInspect={() => setForm('inspect')} onRepair={() => setForm('repair')} />;

  const history = <History data={data} onCorrect={(defect) => setForm({ action: 'correctDefect', defect })} />;

  async function save(action, payload) {
    if (await perform(action, payload)) {
      if (payload.componentId) setSelected(payload.componentId);
      setForm(null);
    }
  }

  return <>
      <header className="topbar">
        <nav className="crumbs" aria-label="Breadcrumb">
          <a href="#batteries">{homeLabel}</a><ChevronRight size={13} aria-hidden="true" />
          {view.id === 'passport' ? <span>{serial}</span> : <a href="#passport">{serial}</a>}<ChevronRight size={13} aria-hidden="true" />
          <span aria-current="page">{view.label}</span>
        </nav>
        {passport && <a className="button primary sm" href={readerUrl.href}>
          Open reader view <ArrowUpRight size={15} aria-hidden="true" />
        </a>}
      </header>
      <div className="workspace passport-workspace">
        <section className="hero" aria-labelledby="battery-title">
          <div>
            <h1 id="battery-title">{serial}</h1>
            <p>{data ? `${data.battery.model}${data.battery.modelRevision ? ` ${data.battery.modelRevision}` : ''} · ${data.battery.manufacturer}` : 'Loading battery identity…'}</p>
          </div>
          {passport && view.id !== 'registry' && <div className="hero-meta">
            {!inspector && <span className="tag version">Passport v{passport.registryVersion}</span>}
            {!inspector && <span className="status" data-status={passport.verified && !reconcile ? 'registry-verified' : 'check-required'}>
              {passport.verified && !reconcile ? 'registry verified' : 'check required'}</span>}
            {view.id !== 'history' && openDefects > 0 && <span className="status" data-status="open">{openDefects} open {openDefects === 1 ? 'defect' : 'defects'}</span>}
            {data?.battery.simulated && <span className="tag">Simulated battery</span>}
          </div>}
        </section>
        <div className="view-tabs" role="navigation" aria-label="Passport sections">
          {views.slice(1).map(({ id, label, Icon }) => <a key={id} href={`#${id}`}
            aria-current={view.id === id ? 'page' : undefined}><Icon size={16} /> {label}</a>)}
        </div>
        {state === 'loading' && <p role="status" className="message">Loading the passport from CellTrace API…</p>}
        {state === 'empty' && <p className="message">This battery was not found. <a href="#batteries"><u>Browse batteries</u></a></p>}
        {error && !form && <p role="alert" className="message error">{error}</p>}
        {!form && (state === 'error' || reconcile) &&
          <button className="button secondary sm passport-retry" type="button" disabled={Boolean(busy)} onClick={() => void reload()}>
            <RefreshCw size={15} /> {busy === 'reload' ? 'Checking…' : 'Check latest passport'}
          </button>}
        {notice && <p role="status" className="message success">{notice}</p>}
        {view.id === 'passport' && <>
        {data && !inspector && <PassportOverview data={data} />}
        <div className="workspace-grid">
          <div className="main-column">
            <BatteryMap battery={data?.battery} specifications={data?.technical_specifications}
              components={data?.components} defects={data?.defect_records} selected={selected} onSelect={setSelected} />
          </div>
          <div className="side-column">
            {componentDetails}
          </div>
        </div></>}
        {passport && <AIInsights batteryId={batteryId} version={passport.registryVersion}
          hidden={view.id !== 'passport'} onGenerated={() => setHasInsights(true)} />}
        {view.id === 'history' && <>
          {inspector && data && <div className="service-toolbar">
            <div><strong>Service actions</strong><span>{openDefects ? `${openDefects} open ${openDefects === 1 ? 'defect' : 'defects'}` : 'No open defects'}</span></div>
            <div className="workspace-actions">
              <button className="button primary sm" disabled={unavailable || Boolean(busy)} onClick={() => setForm('inspect')}>
                <ClipboardList size={16} /> Add inspection</button>
              <button className="button secondary sm" disabled={unavailable || Boolean(busy) || !openDefects} onClick={() => setForm('repair')}>
                <Wrench size={16} /> Record repair</button>
            </div>
          </div>}
          {hasInsights && <div className="history-return">
            <button className="button ghost sm" onClick={() => {
              window.location.hash = 'passport';
              window.setTimeout(() => document.getElementById('ai-insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
            }}><ArrowLeft size={15} /> Back to AI Insights</button>
          </div>}
          <div className={`workspace-grid${inspector ? ' inspector-history-grid' : ''}`}>
          {!inspector && history}
          <div className="side-column">
            {data && <section className="panel detail-body"><label>Component
              <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                {data.components.map(({ id }) => <option key={id}>{id}</option>)}
              </select>
            </label></section>}
            {componentDetails}
          </div>
          {inspector && history}
        </div></>}
        {view.id === 'registry' && passport && <RegistryExplorer key={passport.registryVersion}
          passport={passport} disabled={unavailable || Boolean(busy)} />}
      </div>
    {typeof form === 'string' && passport && <ServiceForm action={form} passport={passport} selected={selected}
      busy={busy} error={error} reconcile={reconcile} onClose={() => setForm(null)} onSubmit={save} />}
    {form !== null && typeof form === 'object' && passport && <CorrectionForm defect={form.defect} busy={busy} error={error}
      onClose={() => setForm(null)} onSubmit={save} />}
  </>;
}
