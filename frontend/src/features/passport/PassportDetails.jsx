import { useState } from 'react';
import { Activity, AlertTriangle, BatteryCharging, Box, ClipboardList, Copy, PenLine, ShieldCheck, Wrench, Zap } from 'lucide-react';

export function Status({ value }) {
  return <span className="status" data-status={value}>{value.replaceAll('-', ' ')}</span>;
}

function latestInspection(data) {
  return data?.inspection_history.reduce((current, item) =>
    !current || item.date >= current.date ? item : current, null);
}

export function PassportMetrics({ data, includeHealth = true }) {
  const specs = data?.technical_specifications;
  const metrics = [
    ['Nominal voltage', specs?.nominalVoltageV, 'V', Zap],
    ['Rated capacity', specs?.capacityAh, 'Ah', BatteryCharging],
    ['Rated energy', specs?.energyWh, 'Wh', Box],
  ];
  if (includeHealth) metrics.push(['State of health', latestInspection(data)?.stateOfHealthPercent, '%', Activity]);
  return <section className="metrics" aria-label="Battery metrics">
    {metrics.map(([label, value, unit, Icon]) => <div className="metric" key={label}>
      <Icon size={17} aria-hidden="true" /><span>{label}</span>
      <strong>{value ?? '—'} {value != null && <small>{unit}</small>}</strong>
    </div>)}
  </section>;
}

export function PassportOverview({ data }) {
  const { battery, technical_specifications: specs } = data;
  const latest = latestInspection(data);
  const manufactured = battery.manufacturingDate ?? battery.manufacturingYear;
  return <div className="passport-overview">
    <section className="panel overview-identity">
      <header className="panel-header"><h2>Battery identity</h2><Box size={17} aria-hidden="true" /></header>
      <dl>
        <div className="overview-id"><dt>CellTrace ID</dt><dd className="mono">{battery.id}</dd></div>
        {battery.modelRevision && <div><dt>Model revision</dt><dd>{battery.modelRevision}</dd></div>}
        <div><dt>Category</dt><dd>{battery.category}</dd></div>
        {manufactured && <div><dt>Manufactured</dt><dd>{manufactured}</dd></div>}
      </dl>
    </section>
    <section className="panel overview-specs">
      <header className="panel-header"><h2>Rated specifications</h2><Zap size={17} aria-hidden="true" /></header>
      <PassportMetrics data={data} includeHealth={false} />
      <dl>
        <div><dt>Chemistry</dt><dd>{specs.chemistry}</dd></div>
        <div><dt>Configuration</dt><dd>{specs.configuration ?? 'Not documented'}</dd></div>
      </dl>
    </section>
    <section className="panel overview-condition">
      <header className="panel-header"><h2>Latest inspection</h2><Activity size={17} aria-hidden="true" /></header>
      <div className="overview-condition-body">
        {latest ? <>
          <div className="overview-reading"><span>State of health</span>
            <strong>{latest.stateOfHealthPercent == null ? 'Not recorded' : <>{latest.stateOfHealthPercent}<small>%</small></>}</strong>
          </div>
          <div className="overview-condition-meta"><Status value={latest.result} /><time dateTime={latest.date}>{latest.date}</time></div>
        </> : <p className="muted">No inspection recorded yet.</p>}
      </div>
    </section>
  </div>;
}

export function ComponentDetails({ data, selected, onInspect, onRepair, onCorrect, disabled, showActions = true }) {
  const component = data?.components.find(({ id }) => id === selected);
  const defects = data?.defect_records.filter(({ componentId }) => componentId === selected) ?? [];
  const inspections = data?.inspection_history.filter((item) => item.componentId === selected) ?? [];
  const latest = inspections.reduce((current, item) =>
    !current || item.date >= current.date ? item : current, null);
  return <section className="panel details">
    <header className="panel-header"><div><h2>Component details</h2><p>Condition and recorded defects</p></div><Box size={20} /></header>
    <div className="detail-body">
      <div className="component-name"><strong>{selected}</strong>{component &&
        <Status value={defects.some(({ status }) => status === 'open') ? 'open-defect' : component.status} />}</div>
      {component ? <>
        <dl><dt>Type</dt><dd>{component.type.replaceAll('-', ' ')}</dd>
          {component.cellCount != null && <><dt>Cells</dt><dd>{component.cellCount}</dd></>}
          <dt>Inspections</dt><dd>{inspections.length}</dd>
          {latest && <><dt>Latest result</dt><dd><Status value={latest.result} /></dd></>}
        </dl>
        {defects.map((defect) => <div className="defect" key={defect.id} data-status={defect.status}>
          <div><strong>{defect.id}</strong><Status value={defect.status} /></div>
          <p>{defect.description}</p>
          <p className="muted">Location: {defect.componentId ?? defect.locationLabel ?? (defect.locationType === 'pack' ? 'Battery pack' : 'Unknown')}</p>
          {(defect.evidence ?? []).map((item, index) => <p key={index} className="muted">Evidence: {item.description}{item.uri && <> · <a href={item.uri} target="_blank" rel="noreferrer">Open reference</a></>}</p>)}
          {defect.correction && <p className="muted">Corrected by {defect.correction.correctedBy} on {defect.correction.date}: {defect.correction.reason}</p>}
          {defect.status === 'open' && <button className="button danger sm" disabled={disabled} onClick={() => onCorrect(defect)}>Correct record</button>}
        </div>)}
        {showActions && <div className="detail-actions">
          <button className="button primary" disabled={disabled} onClick={onInspect}><ClipboardList size={17} /> Add inspection</button>
          <button className="button secondary" disabled={disabled || !data.defect_records.some(({ status }) => status === 'open')}
            onClick={onRepair}><Wrench size={17} /> Record repair</button>
        </div>}
      </> : <p>Register the demo passport to view its component records.</p>}
    </div>
  </section>;
}

export function RegistryDetails({ passport, verification, disabled, busy, onVerify, compact = false }) {
  const [copyResult, setCopyResult] = useState(null);
  const confirmed = passport?.verified && !disabled;
  const version = verification?.version ?? passport?.registryVersion;
  const tarId = passport?.passportTarId;
  const checksum = verification?.checksum ?? passport?.registryChecksum;
  const details = confirmed && tarId && version != null && checksum
    ? `Compellio Registry verification\nTAR ID: ${tarId}\nVersion: ${version}\nSHA-256 checksum: ${checksum}`
    : '';
  const copied = details && copyResult?.details === details ? copyResult.copied : null;

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(details);
      setCopyResult({ details, copied: true });
    } catch {
      setCopyResult({ details, copied: false });
    }
  }

  const recordDetails = <dl><dt>Version</dt><dd>{version}</dd>
    <dt>TAR ID</dt><dd className="mono">{tarId}</dd>
    <dt>SHA-256 checksum</dt><dd className="mono">{checksum}</dd></dl>;

  return <section className={compact ? 'panel registry registry-compact' : 'panel registry'}>
    <header className="panel-header"><h2>Registry verification</h2><ShieldCheck size={19} /></header>
    <div className="detail-body">
      <Status value={confirmed ? 'registry-verified' : passport ? 'check-required' : 'not-registered'} />
      <p className="verification-description">{compact && version != null
        ? `Passport v${version} · Compellio Registry`
        : 'Check the passport version and checksum against Compellio Registry.'}</p>
      {passport && <>
        {!compact && recordDetails}
        <div className="verification-actions">
          <button className="button secondary" disabled={disabled || Boolean(busy)} onClick={onVerify}>
            <ShieldCheck size={16} /> {busy === 'verify' ? 'Checking…' : 'Verify passport'}
          </button>
          <button className="button secondary" disabled={!details || Boolean(busy)} onClick={() => void copyDetails()}>
            <Copy size={16} /> Copy verification details
          </button>
        </div>
        <p role="status" className="verification-copy-status">
          {copied === true ? 'Verification details copied.' : copied === false ? 'Clipboard unavailable. Copy the details below.' : null}
        </p>
        {copied === false && <textarea aria-label="Verification details" readOnly value={details}
          rows={4} onFocus={(event) => event.target.select()} />}
        {compact && <details className="registry-proof"><summary>Registry identifiers</summary>{recordDetails}</details>}
      </>}
    </div>
  </section>;
}

export function History({ data, onCorrect, linkable = false }) {
  const defects = data?.defect_records ?? [];
  const rows = data ? [
    ...data.inspection_history.map((entry) => ({ ...entry, kind: 'inspection', title: 'Inspection', description: [
      entry.result.replaceAll('-', ' '), entry.stateOfHealthPercent == null ? null : `${entry.stateOfHealthPercent}% SoH`,
      entry.measuredPackVoltageV == null ? null : `${entry.measuredPackVoltageV} V`,
      entry.cycleCount == null ? null : `${entry.cycleCount} cycles`,
      entry.locationType === 'area' ? entry.locationLabel : entry.locationType === 'pack' ? entry.locationLabel || 'Battery pack'
        : entry.locationType === 'unknown' ? 'Unknown location' : null,
    ].filter(Boolean).join(' · ') })),
    ...data.maintenance_history.map((entry) => ({ ...entry, kind: 'repair', title: 'Repair',
      description: [entry.description, entry.serviceCenter].filter(Boolean).join(' · ') })),
    ...defects.map((entry) => ({ ...entry, date: data.inspection_history.find(({ id }) => id === entry.inspectionId)?.date ?? '',
      kind: 'defect', title: entry.status === 'entered-in-error' ? 'Defect entered in error' : 'Defect recorded',
      description: [entry.description || entry.id, !entry.componentId && (entry.locationLabel
        || (entry.locationType === 'pack' ? 'Battery pack' : 'Unknown location'))].filter(Boolean).join(' · ') })),
    ...defects.filter(({ correction }) => correction).map((entry) => ({
      id: `${entry.id}-correction`, date: entry.correction.date.slice(0, 10),
      locationType: entry.locationType, componentId: entry.componentId,
      recordedBy: entry.correction.correctedBy, kind: 'correction', title: 'Defect record corrected',
      description: `${entry.id} · ${entry.correction.reason}`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)) : [];
  return <section className="panel history">
    <header className="panel-header"><h2>Service history</h2><Activity size={18} /></header>
    {rows.length ? <ol className="timeline">{rows.map((row) => <li key={row.id} data-kind={row.kind}
      id={linkable ? `service-record-${row.id}` : undefined} tabIndex={linkable ? -1 : undefined}>
      <span className="timeline-icon">{row.kind === 'repair' ? <Wrench size={17} /> : row.kind === 'defect' ? <AlertTriangle size={17} /> : row.kind === 'correction' ? <PenLine size={17} /> : <ClipboardList size={17} />}</span>
      <div><strong>{row.title}{row.componentId ? ` · ${row.componentId}` : ''}</strong><p>{row.description}</p>
        {row.recordedBy && <p>Recorded by {row.recordedBy}</p>}
        {row.kind === 'defect' && row.status && <Status value={row.status} />}
        {row.kind === 'defect' && row.status === 'open' && onCorrect && <button className="button danger sm" onClick={() => onCorrect(row)}>Correct record</button>}</div>
      <time dateTime={row.date}>{row.date}</time>
    </li>)}</ol> : <p className="detail-body muted">No service events recorded yet.</p>}
  </section>;
}
