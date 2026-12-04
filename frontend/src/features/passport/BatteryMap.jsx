import { Cpu, Layers } from 'lucide-react';

const schematic = [
  ...Array.from({ length: 10 }, (_, index) => ({
    id: `MOD-${String(index + 1).padStart(2, '0')}`, cellCount: 4,
  })),
  { id: 'BMS-01' },
];

export default function BatteryMap({ components, selected, onSelect }) {
  const items = components ?? schematic;
  return <section className="panel map-panel" aria-labelledby="map-title">
    <header className="panel-header">
      <div><h2 id="map-title">Battery layout</h2><p>Select a component to see its details.</p></div>
      <span className="tag"><Layers size={15} /> 2D schematic</span>
    </header>
    <div className="blueprint">
      <div className="pack" aria-label="Battery components">
        {items.map((item) => <button key={item.id} type="button" aria-pressed={selected === item.id}
          className={`module ${item.cellCount ? '' : 'controller'}`}
          data-status={item.status} onClick={() => onSelect(item.id)}>
          {item.cellCount ? <span className="cells" aria-hidden="true">
            {Array.from({ length: item.cellCount }, (_, index) => <i key={index} />)}
          </span> : <Cpu size={24} aria-hidden="true" />}
          <span>{item.id}</span>
        </button>)}
      </div>
    </div>
    <div className="map-footer"><span>{components ? `${components.length} components` : 'Demo layout'}</span>
      <span><i className="selection-key" /> Selected component</span></div>
  </section>;
}
