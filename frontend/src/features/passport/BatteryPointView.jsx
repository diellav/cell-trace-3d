import { useMemo } from 'react';

const ignoreRaycast = () => {};

function DottedBox({ width, height, depth, step, color, opacity = 1 }) {
  const segments = (length) => Math.min(48, Math.max(2, Math.round(length / step)));
  return <points raycast={ignoreRaycast}>
    <boxGeometry args={[width, height, depth, segments(width), segments(height), segments(depth)]} />
    <pointsMaterial color={color} size={2} sizeAttenuation={false} transparent
      opacity={opacity} depthWrite={false} toneMapped={false} />
  </points>;
}

function DottedCells({ count, width, height, depth, format, color }) {
  const positions = useMemo(() => {
    const vertices = [];
    const columns = Math.min(2, count);
    const rows = Math.ceil(count / columns);
    for (let cell = 0; cell < count; cell++) {
      const x = (cell % columns - (columns - 1) / 2) * (width + 0.025);
      const z = (Math.floor(cell / columns) - (rows - 1) / 2) * (depth + 0.025);
      for (let angleIndex = 0; angleIndex < 16; angleIndex++) {
        const angle = angleIndex * Math.PI / 8;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const shape = format === 'cylindrical' ? 1 : Math.max(Math.abs(cos), Math.abs(sin));
        const dx = width * cos / (2 * shape);
        const dz = depth * sin / (2 * shape);
        for (let level = 0; level <= 8; level++) {
          vertices.push(x + dx, height * (level / 8 - 0.5), z + dz);
        }
        vertices.push(x + dx * 0.5, height / 2, z + dz * 0.5);
      }
    }
    return new Float32Array(vertices);
  }, [count, width, height, depth, format]);
  return <points raycast={ignoreRaycast}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[positions, 3]} />
    </bufferGeometry>
    <pointsMaterial color={color} size={2} sizeAttenuation={false} toneMapped={false} />
  </points>;
}

export default function BatteryPointView({ layout, selected, faulty, packFault, exploded, cutaway, showCase, onSelect, onHover }) {
  const { displayWidth, displayHeight, displayDepth, size } = layout;
  const enclosureColor = packFault || faulty.has(layout.pack?.id) ? '#ff898f' : '#8ebf9e';
  const displacement = exploded ? 1.24 : 1;
  const lift = exploded ? size * 0.23 : 0;
  const shellStep = size / 37;
  const rim = Math.min(displayHeight, displayWidth) * 0.09;
  const parts = layout.hasInterior ? [
    ...layout.modules.map((item, index) => ({
      item, ...layout.locations[index], y: -displayHeight / 2 + 0.14 + layout.cellHeight / 2,
      width: layout.trayWidth * 0.88, height: layout.cellHeight, depth: layout.trayDepth * 0.88,
    })),
    ...(layout.bms ? [{
      item: layout.bms, x: 0, y: -displayHeight / 2 + 0.17, z: layout.bmsZ,
      width: layout.bmsWidth, height: 0.12, depth: layout.bmsDepth,
    }] : []),
  ] : [];

  return <>
    {(!parts.length || showCase) && <>
      {(parts.length ? [-1, 1] : [-1]).map((side) =>
        !(cutaway && !exploded && side === 1) && <group key={side} position={[side * (displayWidth - rim) / 2, 0, 0]}>
          <DottedBox width={rim} height={displayHeight} depth={displayDepth} step={shellStep}
            color={enclosureColor} opacity=".34" />
        </group>)}
      {!parts.length && <DottedBox width={displayWidth} height={displayHeight} depth={displayDepth} step={shellStep}
        color={enclosureColor} opacity={0.66} />}
      {parts.length > 0 && <>
        <group position={[0, -displayHeight / 2, 0]}>
          <DottedBox width={displayWidth} height={rim} depth={displayDepth} step={shellStep} color={enclosureColor} opacity={0.34} />
        </group>
        {(!cutaway || exploded) && <group position={[0, displayHeight / 2 + (exploded ? size * 0.5 : 0), exploded ? -size * 0.26 : 0]}>
          <DottedBox width={displayWidth} height={rim} depth={displayDepth} step={shellStep} color={enclosureColor} opacity={0.24} />
        </group>}
      </>}
    </>}
    {layout.pack && !parts.length && <mesh onClick={(event) => { event.stopPropagation(); onSelect(layout.pack.id); }}>
      <boxGeometry args={[displayWidth, displayHeight, displayDepth]} />
      <meshBasicMaterial visible={false} />
    </mesh>}
    {parts.map(({ item, x, y, z, width, height, depth }) => {
      const alert = faulty.has(item.id);
      const active = selected === item.id;
      const isBoard = item.type === 'battery-management-system';
      const color = alert ? '#ff898f' : active ? '#e5ffa8'
        : item.status === 'repaired' || isBoard ? '#87c8ff' : '#71edb3';
      return <group key={item.id} position={[x * displacement, y + lift, z * displacement]}
        onClick={(event) => { event.stopPropagation(); onSelect(item.id); }}
        onPointerOver={(event) => { event.stopPropagation(); onHover(item.id); }}
        onPointerOut={() => onHover(null)}>
        {isBoard ? <>
          <DottedBox width={width} height={height} depth={depth} step={size / 54} color={color} />
          <group position={[0, height / 2, 0]}>
            <DottedBox width={width * 0.38} height={height * 0.58} depth={depth * 0.52} step={size / 65} color={color} />
          </group>
        </> : <>
          <DottedCells count={Math.min(24, Math.max(1, item.cellCount ?? 4))}
            width={layout.cellWidth} height={layout.cellHeight} depth={layout.cellDepth}
            format={layout.cellFormat ?? 'cylindrical'} color={color} />
          <group position={[0, -height / 2, 0]}>
            <DottedBox width={width} height={rim * 0.42} depth={depth} step={shellStep} color={color} opacity={0.45} />
          </group>
        </>}
        <mesh>
          <boxGeometry args={[width, height, depth]} />
          <meshBasicMaterial visible={false} />
        </mesh>
        <mesh position={[0, height / 2 + size * 0.025, 0]}>
          <sphereGeometry args={[size * (active ? 0.016 : 0.012), 12, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>;
    })}
  </>;
}
