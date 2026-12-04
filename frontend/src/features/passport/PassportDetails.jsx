import { Activity, BatteryCharging, Box, ClipboardList, ShieldCheck, Wrench, Zap } from 'lucide-react';

export function Status({ value }) {
  return <span className="status" data-status={value}>{value.replaceAll('-', ' ')}</span>;
}

export function PassportMetrics({ data }) {
  const specs = data?.technical_specifications;
  const latest = data?.inspection_history.reduce((current, item) =>
    !current || item.date >= current.date ? item : current, null);
  const metrics = [
    ['Nominal voltage', specs?.nominalVoltageV, 'V', Zap],
    ['Rated capacity', specs?.capacityAh, 'Ah', BatteryCharging],
    ['Stored energy', specs?.energyWh, 'Wh', Box],
    ['State of health', latest?.stateOfHealthPercent, '%', Activity],
  ];
  return <section className="metrics" aria-label="Battery metrics">
    {metrics.map(([label, value, unit, Icon]) => <div className="metric" key={label}>
      <Icon size={17} aria-hidden="true" /><span>{label}</span>
      <strong>{value ?? '—'} {value != null && <small>{unit}</small>}</strong>
    </div>)}
  </section>;
}

export function ComponentDetails({ data, selected, onInspect, onRepair, onCorrect, disabled }) {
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
        {defects.map((defect) => <div className="defect" key={defect.id}>
          <div><strong>{defect.id}</strong><Status value={defect.status} /></div>
          <p>{defect.description}</p>
          <p className="muted">Location: {defect.locationType === 'component' ? defect.componentId : defect.locationLabel || (defect.locationType === 'pack' ? 'Battery pack' : defect.locationType || 'Unknown')}</p>
          {(defect.evidence ?? []).map((item, index) => <p key={index} className="muted">Evidence: {item.description}{item.uri && <> · <a href={item.uri} target="_blank" rel="noreferrer">Open reference</a></>}</p>)}
          {defect.correction && <p className="muted">Corrected by {defect.correction.correctedBy} on {defect.correction.date}: {defect.correction.reason}</p>}
          {defect.status === 'open' && <button className="button secondary" disabled={disabled} onClick={() => onCorrect(defect)}>Correct record</button>}
        </div>)}
        <div className="detail-actions">
          <button className="button primary" disabled={disabled} onClick={onInspect}><ClipboardList size={17} /> Add inspection</button>
          <button className="button secondary" disabled={disabled || !defects.some(({ status }) => status === 'open')}
            onClick={onRepair}><Wrench size={17} /> Record repair</button>
        </div>
      </> : <p>Register the demo passport to view its component records.</p>}
    </div>
  </section>;
}

export function RegistryDetails({ passport, verification, disabled, busy, onVerify }) {
  const confirmed = passport?.verified && !disabled;
  return <section className="panel registry">
    <header className="panel-header"><div><h2>Registry verification</h2><p>Compellio Registry API</p></div><ShieldCheck size={21} /></header>
    <div className="detail-body">
      <Status value={confirmed ? 'registry-verified' : passport ? 'check-required' : 'not-registered'} />
      <p className="verification-description">Check the registered passport version and its recorded data checksum in Compellio. Battery condition comes from inspection records.</p>
      {passport && <>
        <dl><dt>Version</dt><dd>{verification?.version ?? passport.registryVersion}</dd>
          <dt>TAR ID</dt><dd className="mono">{passport.passportTarId}</dd>
          <dt>Checksum</dt><dd className="mono">{verification?.checksum ?? passport.registryChecksum}</dd>
        </dl>
        <button className="button secondary" disabled={disabled || Boolean(busy)} onClick={onVerify}>
          <ShieldCheck size={16} /> {busy === 'verify' ? 'Checking…' : 'Verify passport'}
        </button>
      </>}
    </div>
  </section>;
}

export function History({ data, onCorrect }) {
  const defects = data?.defect_records ?? [];
  const rows = data ? [
    ...data.inspection_history.map((entry) => ({ ...entry, title: 'Inspection', description: [
      entry.result.replaceAll('-', ' '), entry.stateOfHealthPercent == null ? null : `${entry.stateOfHealthPercent}% SoH`,
      entry.measuredPackVoltageV == null ? null : `${entry.measuredPackVoltageV} V`,
      entry.cycleCount == null ? null : `${entry.cycleCount} cycles`,
    ].filter(Boolean).join(' · ') })),
    ...data.maintenance_history.map((entry) => ({ ...entry, title: 'Repair',
      description: [entry.description, entry.serviceCenter].filter(Boolean).join(' · ') })),
    ...defects.map((entry) => ({ ...entry, date: data.inspection_history.find(({ id }) => id === entry.inspectionId)?.date ?? '',
      title: entry.status === 'entered-in-error' ? 'Defect entered in error' : 'Defect recorded',
      description: `${entry.description || `Defect ${entry.id}`} · ${entry.locationType === 'component' || (!entry.locationType && entry.componentId)
        ? entry.componentId : entry.locationLabel || entry.locationType || 'Unknown location'}` })),
    ...defects.filter(({ correction }) => correction).map((entry) => ({
      id: `${entry.id}-correction`, date: entry.correction.date.slice(0, 10),
      locationType: entry.locationType, componentId: entry.componentId,
      recordedBy: entry.correction.correctedBy, title: 'Defect record corrected',
      description: `${entry.id} · ${entry.correction.reason}`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)) : [];
  return <section className="panel history">
    <header className="panel-header"><div><h2>Service history</h2><p>Inspections and repairs recorded in the passport.</p></div><Activity size={20} /></header>
    {rows.length ? <ol className="timeline">{rows.map((row) => <li key={row.id}>
      <span className="timeline-icon">{row.title === 'Repair' ? <Wrench size={17} /> : <ClipboardList size={17} />}</span>
      <div><strong>{row.title}{row.componentId ? ` · ${row.componentId}` : ''}</strong><p>{row.description}</p>
        {row.recordedBy && <p>Recorded by {row.recordedBy}</p>}
        {row.title === 'Defect recorded' && onCorrect && <button className="button secondary" onClick={() => onCorrect(row)}>Correct record</button>}</div>
      <time dateTime={row.date}>{row.date}</time>
    </li>)}</ol> : <p className="detail-body muted">No service events recorded yet.</p>}
  </section>;
}
