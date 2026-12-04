import { useState, useSyncExternalStore } from 'react';
import { Activity, BatteryCharging, Boxes, Database, RefreshCw, ShieldCheck } from 'lucide-react';
import { DEMO_ID } from './api/passports.js';
import BatteryMap from './features/passport/BatteryMap.jsx';
import { ComponentDetails, History, PassportMetrics, RegistryDetails } from './features/passport/PassportDetails.jsx';
import ServiceForm from './features/passport/ServiceForm.jsx';
import { usePassport } from './features/passport/usePassport.js';

const views = [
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
  const view = useSyncExternalStore(subscribeToView, getView);
  const { passport, state, busy, verification, error, notice, reconcile, reload, perform } = usePassport();
  const [selected, setSelected] = useState('MOD-02');
  const [form, setForm] = useState(null);
  const data = passport?.data;
  const unavailable = state !== 'ready' || reconcile;
  const telemetry = <ComponentDetails data={data} selected={selected} disabled={unavailable || Boolean(busy)}
    onInspect={() => setForm('inspect')} onRepair={() => setForm('repair')} />;

  async function save(action, payload) {
    if (await perform(action, payload)) {
      if (payload.componentId) setSelected(payload.componentId);
      setForm(null);
    }
  }

  return <div className="shell">
    <aside className="sidebar">
      <a className="brand" href="#passport"><span><BatteryCharging size={23} /></span><strong>CellTrace<small> 3D</small></strong></a>
      <nav aria-label="Workspace">
        {views.map(({ id, label, Icon }) => <a key={id} href={`#${id}`}
          aria-current={view.id === id ? 'page' : undefined}><Icon size={17} /> {label}</a>)}
      </nav>
      <div className="sidebar-footer"><Database size={16} /> Local demo workspace</div>
    </aside>
    <main>
      <header className="topbar"><span>{view.title}</span>
        <button className="button secondary" onClick={() => void reload()} disabled={Boolean(busy)}>
          <RefreshCw size={16} /> {busy === 'reload' ? 'Loading…' : 'Reload'}
        </button>
      </header>
      <div className="workspace">
        <section className="hero" aria-labelledby="battery-title">
          <div><span className="eyebrow">{view.id === 'passport' ? 'DIGITAL PRODUCT PASSPORT' : data?.battery.id ?? DEMO_ID}</span>
            <h1 id="battery-title">{view.id === 'passport' ? data?.battery.id ?? DEMO_ID : view.title}</h1>
            <p>{view.id === 'passport'
              ? data ? `${data.battery.model} · ${data.battery.manufacturer} · Simulated battery` : 'Simulated light mobility battery'
              : view.id === 'history' ? 'Review service events or record an intervention.' : 'Review the passport record stored in Compellio.'}</p>
          </div>
          {state === 'empty' && <button className="button primary" disabled={Boolean(busy) || reconcile}
            onClick={() => void perform('register')}><BatteryCharging size={18} />{busy ? 'Registering…' : 'Register demo battery'}</button>}
          {passport && <span className="tag version">Passport v{passport.registryVersion}</span>}
        </section>
        {state === 'loading' && <p role="status" className="message">Loading the passport from CellTrace API…</p>}
        {error && !form && <p role="alert" className="message error">{error}</p>}
        {notice && <p role="status" className="message success">{notice}</p>}
        {view.id === 'passport' && <><PassportMetrics data={data} />
        <div className="workspace-grid">
          <div className="main-column">
            <BatteryMap components={data?.components} selected={selected} onSelect={setSelected} />
          </div>
          <div className="side-column">
            {telemetry}
            {data && <section className="panel identity">
              <header className="panel-header"><h2>Battery identity</h2></header>
              <dl className="detail-body"><dt>Serial</dt><dd>{data.battery.serialNumber}</dd>
                <dt>Category</dt><dd>{data.battery.category}</dd>
                <dt>Chemistry</dt><dd>{data.technical_specifications.chemistry}</dd>
                <dt>Configuration</dt><dd>{data.technical_specifications.configuration}</dd>
                <dt>Manufactured</dt><dd>{data.battery.manufacturingDate}</dd>
              </dl>
            </section>}
          </div>
        </div></>}
        {view.id === 'history' && <div className="workspace-grid">
          <History data={data} />
          <div className="side-column">
            {data && <section className="panel detail-body"><label>Component
              <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                {data.components.map(({ id }) => <option key={id}>{id}</option>)}
              </select>
            </label></section>}
            {telemetry}
          </div>
        </div>}
        {view.id === 'registry' && <div className="verification-view">
          <RegistryDetails passport={passport} verification={verification} disabled={unavailable} busy={busy}
            onVerify={() => void perform('verify')} />
        </div>}
      </div>
    </main>
    {form && passport && <ServiceForm action={form} passport={passport} selected={selected}
      busy={busy} error={error} reconcile={reconcile} onClose={() => setForm(null)} onSubmit={save} />}
  </div>;
}
