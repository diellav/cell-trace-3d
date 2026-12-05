import { lazy, Suspense, useState } from 'react';
import { Box, Camera, Eye, EyeOff, Layers3, ScanLine, Sparkles, Zap } from 'lucide-react';

const BatteryScene = lazy(() => import('./BatteryScene.jsx'));
const colors = { normal: '#36c89a', repaired: '#64aaf8', 'needs-service': '#f2a65a', 'open-defect': '#f06c70' };
const componentName = (item) => item.type === 'battery-management-system' ? 'Battery management system' :
  item.type === 'battery-pack' ? 'Battery pack' : `Cell group ${item.position ?? item.id.replace('MOD-', '')}`;

export default function BatteryMap({ battery, specifications, components, defects = [], selected, onSelect }) {
  const items = components ?? [];
  const faultyIds = new Set(defects.filter((defect) => defect.status === 'open').map((defect) => defect.componentId));
  if (defects.some((defect) => defect.status === 'open' && !defect.componentId && defect.locationType === 'pack')) {
    const pack = items.find((item) => item.type === 'battery-pack');
    if (pack) faultyIds.add(pack.id);
  }
  const geometry = battery?.geometry;
  const geometryNote = geometry?.packDimensionsMm
    ? 'Catalog pack dimensions · internal placement illustrative'
    : 'Passport-derived 3D · manufacturer CAD not supplied';
  const [exploded, setExploded] = useState(false);
  const [cutaway, setCutaway] = useState(true);
  const [showCase, setShowCase] = useState(true);
  const [hovered, setHovered] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const selectedItem = items.find((item) => item.id === selected);
  return <section className="panel map-panel viewer-panel" aria-labelledby="map-title">
    <header className="panel-header viewer-header"><div><span className="eyebrow">
      {battery?.simulated ? 'SIMULATED PASSPORT · LAYOUT-BASED 3D' : 'CELLTRACE · INTERACTIVE MODEL'}</span>
      <h2 id="map-title">Battery Explorer</h2><p>{battery?.model ?? 'Battery model'}{battery?.modelRevision ? ` · ${battery.modelRevision}` : ''}
        {specifications?.configuration ? ` · ${specifications.configuration}` : ''} · {geometryNote} · drag to orbit</p></div>
      <span className="tag"><Sparkles size={15} /> {items.length} traced parts</span></header>
    {items.length ? <>
      <div className="viewer-stage">
        <div className="viewer-topline"><span className="live-indicator"><i /> 3D BATTERY VIEW</span>
          <span>{selectedItem ? `${selectedItem.id} · ${componentName(selectedItem)}` : 'Select a component'}</span></div>
        <Suspense fallback={<div className="viewer-loading">Preparing interactive model…</div>}>
          <BatteryScene components={items} defects={defects} geometry={geometry} selected={selected} onSelect={onSelect} onHover={setHovered} resetKey={resetKey}
            exploded={exploded} cutaway={cutaway} showCase={showCase} hovered={hovered} />
        </Suspense>
        <div className="viewer-controls" aria-label="Model controls">
          <button type="button" aria-pressed={exploded} onClick={() => setExploded(!exploded)} title="Separate or reassemble battery components">
            <Layers3 size={16} /><span>{exploded ? 'Reassemble' : 'Explode'}</span></button>
          <button type="button" aria-pressed={cutaway} onClick={() => setCutaway(!cutaway)} title="Cutaway view">
            <ScanLine size={16} /><span>{cutaway ? 'Cutaway on' : 'Cutaway'}</span></button>
          <button type="button" aria-pressed={showCase} onClick={() => setShowCase(!showCase)} title="Toggle enclosure">
            {showCase ? <Eye size={16} /> : <EyeOff size={16} />}<span>Enclosure</span></button>
          <button type="button" onClick={() => setResetKey((value) => value + 1)} title="Reset camera"><Camera size={16} /><span>Reset view</span></button>
        </div>
        <span className="axis-note"><Zap size={13} /> {items.length > 1 ? 'Cell groups · BMS · bus connections' : 'Pack-level geometry · internal layout not recorded'}</span>
      </div>
      <div className="part-rail"><div className="part-rail-heading"><span>COMPONENTS</span><small>Choose any part</small></div>
        <div className="part-list">{items.map((item) => <button type="button" key={item.id} className="part-chip"
          aria-pressed={selected === item.id} onMouseEnter={() => setHovered(item.id)} onMouseLeave={() => setHovered(null)}
          onFocus={() => setHovered(item.id)} onBlur={() => setHovered(null)} onClick={() => onSelect(item.id)}>
          <i style={{ '--part-color': faultyIds.has(item.id) || ['needs-service', 'open-defect', 'open'].includes(item.status)
            ? '#ff3448' : colors[item.status] ?? colors.normal }} /><strong>{item.id}</strong>
          <small>{faultyIds.has(item.id) || ['needs-service', 'open-defect', 'open'].includes(item.status)
            ? `Fault · ${item.cellCount ? `${item.cellCount} cells` : componentName(item)}`
            : item.cellCount ? `${item.cellCount} cells` : componentName(item)}</small></button>)}</div>
      </div>
    </> : <p className="detail-body muted">The model becomes available after the passport loads.</p>}
    <div className="map-footer"><span>{selectedItem ? `Selected · ${selectedItem.id}` : geometryNote}</span>
      <span><Box size={14} /> {items.some(({ type }) => type === 'parallel-cell-group')
        ? geometry?.cellDimensionsMm ? 'Cell dimensions from catalog' : '3D layout generated from passport groups'
        : 'Pack-level geometry · internal layout not recorded'}</span></div>
  </section>;
}
