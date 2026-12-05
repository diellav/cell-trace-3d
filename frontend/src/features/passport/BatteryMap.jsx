import { lazy, Suspense, useMemo, useState } from 'react';
import { Box, Camera, Eye, EyeOff, Layers3, ScanLine, Sparkles, Zap } from 'lucide-react';
import { layoutFor } from './battery-layout.js';

const BatteryScene = lazy(() => import('./BatteryScene.jsx'));
const colors = { normal: '#36c89a', repaired: '#64aaf8', 'needs-service': '#f2a65a', 'open-defect': '#f06c70' };
const componentName = (item) => item.type === 'battery-management-system' ? 'Battery management system' :
  item.type === 'battery-pack' ? 'Battery pack' : `Cell group ${item.position ?? item.id.replace('MOD-', '')}`;

export default function BatteryMap({ battery, specifications, components, defects = [], selected, onSelect }) {
  const items = components ?? [];
  const openDefects = defects.filter((defect) => defect.status === 'open');
  const faultyIds = new Set(openDefects.map((defect) => defect.componentId).filter(Boolean));
  if (openDefects.some((defect) => !defect.componentId && defect.locationType === 'pack')) {
    const pack = items.find((item) => item.type === 'battery-pack');
    if (pack) faultyIds.add(pack.id);
  }
  const geometry = battery?.geometry;
  const dimensions = geometry?.packDimensionsMm;
  const layout = useMemo(() => layoutFor(items, geometry, battery), [items, geometry, battery]);
  const geometryNote = geometry?.packDimensionsMm
    ? layout.layoutExceedsMeasuredPack ? 'Catalog envelope · schematic interior does not fit'
      : 'Catalog envelope · illustrative assembly'
    : 'Illustrative 3D';
  const [exploded, setExploded] = useState(false);
  const [cutaway, setCutaway] = useState(false);
  const [showCase, setShowCase] = useState(true);
  const [hovered, setHovered] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [pointView, setPointView] = useState(false);
  const selectedItem = items.find((item) => item.id === selected);
  const attentionCount = items.filter((item) => faultyIds.has(item.id)
    || ['needs-service', 'open-defect', 'open'].includes(item.status)).length;
  const canExplode = layout.hasInterior;
  function selectPart(item) {
    if (layout.hasInterior && item.type !== 'battery-pack' && !exploded) setCutaway(true);
    onSelect(item.id);
  }
  return <section className="panel map-panel viewer-panel" aria-labelledby="map-title">
    <header className="panel-header viewer-header"><div><span className="eyebrow">
      {battery?.simulated ? 'SIMULATED BATTERY · INTERACTIVE 3D' : 'CELLTRACE · INTERACTIVE MODEL'}</span>
      <h2 id="map-title">Battery Explorer</h2><p>{battery?.model ?? 'Battery model'}{battery?.modelRevision ? ` · ${battery.modelRevision}` : ''}
        {specifications?.configuration ? ` · ${specifications.configuration}` : ''} · {geometryNote} · drag to orbit</p></div>
      <span className="tag"><Sparkles size={15} /> {items.length} traced {items.length === 1 ? 'part' : 'parts'}</span></header>
    {items.length ? <>
      <div className="viewer-stage">
        <div className="viewer-topline"><span className="live-indicator"><i /> {pointView ? 'COMPONENT POINTS' : '3D BATTERY VIEW'}</span>
          <span>{selectedItem ? `${selectedItem.id} · ${componentName(selectedItem)}` : 'Select a component'}</span></div>
        <Suspense fallback={<div className="viewer-loading">Preparing interactive model…</div>}>
          <BatteryScene components={items} defects={defects} layout={layout} selected={selected} onSelect={onSelect} onHover={setHovered} resetKey={resetKey}
            exploded={exploded && canExplode} cutaway={cutaway} showCase={showCase} hovered={hovered} pointView={pointView} />
        </Suspense>
      </div>
      <div className="viewer-toolbar">
        <div className="viewer-controls" aria-label="Model controls">
          <button type="button" disabled={!canExplode} aria-pressed={exploded && canExplode} onClick={() => setExploded(!exploded)} title="Separate or reassemble documented component groups">
            <Layers3 size={16} /><span>{exploded ? 'Reassemble' : 'Explode'}</span></button>
          <button type="button" disabled={!layout.hasInterior} aria-pressed={cutaway} onClick={() => setCutaway(!cutaway)} title="Cutaway view">
            <ScanLine size={16} /><span>{cutaway ? 'Cutaway on' : 'Cutaway'}</span></button>
          <button type="button" disabled={!layout.hasInterior} aria-pressed={showCase} onClick={() => setShowCase(!showCase)} title="Toggle enclosure">
            {showCase ? <Eye size={16} /> : <EyeOff size={16} />}<span>Enclosure</span></button>
          <button type="button" onClick={() => setResetKey((value) => value + 1)} title="Reset camera"><Camera size={16} /><span>Reset view</span></button>
          <button type="button" aria-pressed={pointView} onClick={() => setPointView((active) => !active)}>
            <Sparkles size={16} /><span>Point view</span></button>
        </div>
        <span className="axis-note"><Zap size={13} /> {layout.hasInterior ? 'Enclosure · cell groups · BMS' : 'Pack-level view · internal layout unavailable'}</span>
      </div>
      {pointView && <section className="battery-points-info" aria-label="Passport analysis">
        <dl className="battery-points-metrics">
          <div><dt>Recorded cell groups</dt><dd>{layout.modules.length || '—'}</dd></div>
          <div><dt>Rated energy</dt><dd>{specifications?.energyWh != null ? `${specifications.energyWh} Wh` : '—'}</dd></div>
          <div><dt>Open defects</dt><dd>{openDefects.length}</dd></div>
          <div><dt>Parts needing attention</dt><dd>{attentionCount} / {items.length}</dd></div>
        </dl>
        <div className="battery-points-data">
          <span>{battery?.deviceType ?? 'Battery pack'}</span>
          {specifications?.nominalVoltageV != null && <span>{specifications.nominalVoltageV} V nominal</span>}
          {specifications?.capacityAh != null && <span>{specifications.capacityAh} Ah</span>}
          {dimensions && <span>{dimensions.length} × {dimensions.width} × {dimensions.height} mm</span>}
        </div>
        <p>{layout.hasInterior ? 'Illustrative 3D · Pink marks a part needing attention · Select a marker for details'
          : layout.layoutExceedsMeasuredPack ? 'Pack outline · Internal layout exceeds the recorded dimensions'
            : 'Pack outline · Internal positions unavailable'}</p>
      </section>}
      <div className="part-rail"><div className="part-rail-heading"><span>COMPONENTS</span><small>Choose any part</small></div>
        <div className="part-list">{items.map((item) => <button type="button" key={item.id} className="part-chip"
          aria-pressed={selected === item.id} onMouseEnter={() => setHovered(item.id)} onMouseLeave={() => setHovered(null)}
          onFocus={() => setHovered(item.id)} onBlur={() => setHovered(null)} onClick={() => pointView ? onSelect(item.id) : selectPart(item)}>
          <i style={{ '--part-color': faultyIds.has(item.id) || ['needs-service', 'open-defect', 'open'].includes(item.status)
            ? '#ff3448' : colors[item.status] ?? colors.normal }} /><strong>{item.id}</strong>
          <small>{faultyIds.has(item.id) || ['needs-service', 'open-defect', 'open'].includes(item.status)
            ? `Fault · ${item.cellCount ? `${item.cellCount} cells` : componentName(item)}`
            : item.cellCount ? `${item.cellCount} cells` : componentName(item)}</small></button>)}</div>
      </div>
    </> : <p className="detail-body muted">The model becomes available after the passport loads.</p>}
    <div className="map-footer"><span>{selectedItem ? `Selected · ${selectedItem.id}` : geometryNote}</span>
      <span><Box size={14} /> {layout.hasInterior
        ? geometry?.cellDimensionsMm ? 'Cell dimensions from catalog' : '3D layout generated from passport groups'
        : 'Pack-level geometry · internal layout not recorded'}</span></div>
  </section>;
}
