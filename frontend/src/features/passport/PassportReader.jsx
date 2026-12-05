import { BatteryCharging, RefreshCw } from 'lucide-react';
import { History, PassportMetrics, RegistryDetails } from './PassportDetails.jsx';
import { usePassport } from './usePassport.js';
import { readerApi } from '../../api/passports.js';

export default function PassportReader({ batteryId }) {
  const { passport, verification, state, busy, error, notice, reconcile, reload, perform } = usePassport(batteryId, readerApi);
  const data = passport?.data;
  const params = new URLSearchParams(window.location.search);
  const from = params.get('from');
  const section = params.get('section');
  const returnUrl = new URL(window.location.pathname, window.location.origin);
  returnUrl.searchParams.set('battery', batteryId);
  returnUrl.hash = ['passport', 'history', 'registry'].includes(section) ? section : 'passport';

  return <main className="reader">
    <header className="topbar">
      <span className="reader-brand"><BatteryCharging size={21} /> CellTrace 3D</span>
      <div className="workspace-actions">
        {from === 'inventory' && <a className="button secondary" href="./#batteries">Back to batteries</a>}
        {from === 'workspace' && <a className="button secondary" href={returnUrl.href}>Back to workspace</a>}
        <button className="button secondary" disabled={Boolean(busy)} onClick={() => void reload()}>
          <RefreshCw size={16} /> Reload
        </button>
      </div>
    </header>
    <div className="workspace">
      <section className="hero">
        <div>
          <span className="eyebrow">DIGITAL PRODUCT PASSPORT · READER VIEW</span>
          <h1>{data?.battery.serialNumber ?? 'Battery passport'}</h1>
          <p>{data ? `${data.battery.model} · Issued by ${data.battery.issuer ?? data.battery.manufacturer}` : 'Read and verify a registered battery passport.'}</p>
        </div>
        {data?.battery.simulated && <span className="tag">Simulated battery</span>}
      </section>
      {state === 'loading' && <p role="status" className="message">Reading the passport…</p>}
      {state === 'empty' && <p className="message">Passport not found. Check the link with the issuer.</p>}
      {error && <p role="alert" className="message error">{error}</p>}
      {notice && <p role="status" className="message success">{notice}</p>}
      {data && <>
        <PassportMetrics data={data} />
        <div className="workspace-grid">
          <div className="main-column"><History data={data} /></div>
          <div className="side-column">
            <RegistryDetails passport={passport} verification={verification} disabled={state !== 'ready' || reconcile}
              busy={busy} onVerify={() => void perform('verify')} />
            <section className="panel identity">
              <header className="panel-header"><h2>Product details</h2></header>
              <dl className="detail-body">
                <dt>Model</dt><dd>{data.battery.model}</dd>
                {data.battery.modelRevision && <><dt>Revision</dt><dd>{data.battery.modelRevision}</dd></>}
                <dt>Battery ID</dt><dd className="mono">{data.battery.id}</dd>
                <dt>Category</dt><dd>{data.battery.category}</dd>
                {data.battery.manufacturingYear && <><dt>Manufacturing year</dt><dd>{data.battery.manufacturingYear}</dd></>}
                <dt>Chemistry</dt><dd>{data.technical_specifications.chemistry}</dd>
              </dl>
            </section>
          </div>
        </div>
      </>}
    </div>
  </main>;
}
