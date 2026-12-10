import { ArrowDown, ArrowLeft, ArrowRight, GitCompare, RefreshCw } from 'lucide-react';
import { History, PassportMetrics, RegistryDetails } from './PassportDetails.jsx';
import { usePassport } from './usePassport.js';
import { readerApi } from '../../api/passports.js';
import WorkspaceSidebar from './WorkspaceSidebar.jsx';

export default function PassportReader({ batteryId, session }) {
  const { passport, verification, state, busy, error, notice, reconcile, reload, perform } = usePassport(batteryId, readerApi);
  const data = passport?.data;
  const params = new URLSearchParams(window.location.search);
  const from = params.get('from');
  const section = params.get('section');
  const returnUrl = new URL(window.location.pathname, window.location.origin);
  returnUrl.searchParams.set('battery', batteryId);
  returnUrl.hash = ['passport', 'history', 'registry'].includes(section) ? section : 'passport';

  return <div className="shell" data-workspace="reader">
    <WorkspaceSidebar homeHref="./#batteries" homeLabel={session.user?.role === 'reader' ? 'Passports' : 'Batteries'}
      current={{ href: '#reader-passport', label: data?.battery.serialNumber ?? 'Battery passport' }}
      user={session.user} busy={session.busy} signOut={session.signOut} />
    <main className="reader" id="reader-passport">
    <div className="workspace">
      <div className="reader-toolbar">
        <a className="text-action" href={from === 'workspace' ? returnUrl.href : './#batteries'}>
          <ArrowLeft size={16} /> {from === 'workspace' ? 'Back to workspace' : 'Back to batteries'}
        </a>
        <button type="button" className="text-action" disabled={Boolean(busy)} onClick={() => void reload()}>
          <RefreshCw size={15} /> Reload
        </button>
      </div>
      <section className="reader-identity">
        <div>
          <span className="reader-kicker">Battery passport</span>
          <h1>{data?.battery.model ?? 'Product record'}</h1>
          {data && <p>{data.battery.issuer ?? data.battery.manufacturer}</p>}
        </div>
        <div className="reader-pack-art" aria-hidden="true">
          <div className="reader-pack-case">
            <div className="reader-pack-cells">{Array.from({ length: 10 }, (_, cell) => <i key={cell} />)}</div>
            <div className="reader-pack-board"><i /><i /><i /></div>
          </div>
        </div>
        {data && <dl className="reader-label">
          <dt>Serial number</dt><dd>{data.battery.serialNumber}</dd>
          {data.battery.modelRevision && <><dt>Model revision</dt><dd>{data.battery.modelRevision}</dd></>}
          {data.battery.simulated && <><dt>Record type</dt><dd>Simulated battery</dd></>}
        </dl>}
      </section>
      {state === 'loading' && <p role="status" className="message">Reading the passport…</p>}
      {state === 'empty' && <p className="message">Passport not found. Check the link with the issuer.</p>}
      {error && <p role="alert" className="message error">{error}</p>}
      {session.error && <p role="alert" className="message error">{session.error}</p>}
      {notice && <p role="status" className="message success">{notice}</p>}
      {data && <>
        <div className="reader-overview">
            <section className="panel reader-specs">
              <header className="panel-header"><h2>Battery specifications</h2></header>
              <div className="detail-body">
                <p>{[data.technical_specifications.chemistry, data.battery.category, data.battery.manufacturingYear].filter(Boolean).join(' · ')}</p>
                <PassportMetrics data={data} />
                <dl className="reader-battery-id">
                  <dt>CellTrace battery ID</dt><dd className="mono">{data.battery.id}</dd>
                </dl>
              </div>
            </section>
            <RegistryDetails compact passport={passport} verification={verification} disabled={state !== 'ready' || reconcile}
              busy={busy} onVerify={() => void perform('verify')} />
        </div>
        {passport.delta && <PassportChanges delta={passport.delta} />}
        <History data={data} linkable />
      </>}
    </div>
    </main>
  </div>;
}

function PassportChanges({ delta }) {
  const gap = delta.available && delta.currentVersion - delta.previousVersion > 1;
  return <section className="panel reader-changes" aria-labelledby="reader-changes-title">
    <header className="panel-header">
      <div className="reader-changes-title"><GitCompare size={18} aria-hidden="true" /><h2 id="reader-changes-title">What changed</h2></div>
      <div className="reader-version-pair">
        {delta.available && <><span>v{delta.previousVersion}</span><ArrowRight size={13} aria-label="to" /></>}
        <strong>v{delta.currentVersion}</strong>
      </div>
    </header>
    {!delta.available ? <p className="detail-body muted">{delta.currentVersion === 1
      ? 'This is the first passport version.' : 'No earlier verified version is available for comparison.'}</p>
      : <>
        {gap && <p className="reader-changes-note">Compared with the last verified version available in CellTrace.</p>}
        {delta.changes.length ? <ul className="reader-change-list">{delta.changes.map((change) =>
          <li key={`${change.type}-${change.id ?? ''}-${change.label}`}>
            <div><strong>{change.label}</strong>
              {(change.location || change.date) && <p>{[
                change.location, change.date,
              ].filter(Boolean).join(' · ')}</p>}
            </div>
            {change.id && <a href={`#service-record-${encodeURIComponent(change.id)}`} className="reader-change-link">
              {change.id}<ArrowDown size={14} aria-hidden="true" />
            </a>}
          </li>)}</ul> : <p className="detail-body muted">No changes found in the tracked service records, measurements or specifications.</p>}
      </>}
  </section>;
}
