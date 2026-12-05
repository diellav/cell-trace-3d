import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

const statusColors = { normal: '#169879', repaired: '#3d83c9', 'needs-service': '#ed243b', 'open-defect': '#ed243b', open: '#ed243b' };
const isFaulty = (item, faultIds) => ['needs-service', 'open-defect', 'open'].includes(item.status) || faultIds.has(item.id);
const componentName = (item) => item.type === 'battery-management-system' ? 'Battery management system' :
  item.type === 'battery-pack' ? 'Battery pack' : `Cell group ${item.position ?? item.id.replace('MOD-', '')}`;
const unit = (millimetres) => millimetres / 100;

function layoutFor(components, geometry) {
  const modules = components.filter((item) => item.type === 'parallel-cell-group')
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const maxCellCount = Math.max(1, ...modules.map((item) => item.cellCount ?? 4));
  const cellRows = Math.ceil(maxCellCount / 2);
  const cellDimensions = geometry?.cellDimensionsMm?.map(unit) ?? [0.186, 0.65, 0.186];
  const cellWidth = cellDimensions[0];
  const cellHeight = cellDimensions[1];
  const cellDepth = cellDimensions[2];
  const trayWidth = Math.max(0.68, cellWidth * 2 + 0.12);
  const trayDepth = Math.max(0.68, cellRows * (cellDepth + 0.035) + 0.12);
  const pitchX = trayWidth + 0.13;
  const pitchZ = trayDepth + 0.13;
  const rows = Math.max(1, Math.ceil(modules.length / 5));
  const bms = components.find((item) => item.type === 'battery-management-system');
  const pack = components.find((item) => item.type === 'battery-pack');
  const bmsWidth = Math.max(1.8, 5 * pitchX - 0.35);
  const bmsDepth = 0.42;
  const lastModuleZ = ((rows - 1) / 2) * pitchZ;
  const bmsZ = bms ? lastModuleZ + trayDepth / 2 + bmsDepth / 2 + 0.14 : 0;
  const inferredWidth = Math.max(2.9, 5 * pitchX + 0.24, bmsWidth + 0.55);
  const inferredLength = modules.length
    ? Math.max(bms ? (bmsZ + bmsDepth / 2 + 0.16) * 2 : (rows - 1) * pitchZ + trayDepth + 0.32, 2.2)
    : 1.8;
  const suppliedPack = geometry?.packDimensionsMm;
  const width = suppliedPack ? unit(suppliedPack.width) : inferredWidth;
  const depth = suppliedPack ? unit(suppliedPack.length) : inferredLength;
  const height = suppliedPack ? unit(suppliedPack.height) : Math.max(0.98, cellHeight + 0.32);
  const displayWidth = width;
  const displayDepth = depth;
  const displayHeight = height;
  return { modules, bms, pack, rows, cellRows, cellWidth, cellHeight, cellDepth, cellFormat: geometry?.cellFormat,
    trayWidth, trayDepth,
    pitchX, pitchZ, bmsWidth, bmsDepth, bmsZ, width, depth, height, displayWidth, displayDepth, displayHeight,
    hasMeasuredPack: Boolean(suppliedPack), layoutExceedsMeasuredPack: Boolean(suppliedPack) && (modules.length > 0 || Boolean(bms)) &&
      (inferredWidth > width + 0.01 || inferredLength > depth + 0.01 || cellHeight + 0.42 > height) };
}

function Cell({ x, y, z, dimensions, format, status, selected, faulty, onClick, onHover }) {
  const [cellWidth, cellHeight, cellDepth] = dimensions;
  const color = faulty ? '#ed243b' : statusColors[status] ?? '#169879';
  const shellColor = faulty ? '#ff626d' : selected ? '#f7fffb' : '#dce8e8';
  const shellProps = { color: shellColor, emissive: faulty ? '#b60018' : selected ? '#087550' : '#263b38',
    emissiveIntensity: faulty ? 0.72 : selected ? 0.28 : 0.035, metalness: 0.24, roughness: 0.3, clearcoat: 0.75 };

  return <group position={[x, y, z]} onClick={(event) => { event.stopPropagation(); onClick(); }}
    onPointerOver={(event) => { event.stopPropagation(); onHover(true); }} onPointerOut={() => onHover(false)}>
    {format === 'cylindrical' ? <>
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[cellWidth / 2, cellWidth / 2, cellHeight, 32]} />
        <meshPhysicalMaterial {...shellProps} />
      </mesh>
      <mesh position={[0, cellHeight / 2 + 0.018, 0]} castShadow>
        <cylinderGeometry args={[cellWidth * 0.32, cellWidth * 0.32, 0.036, 24]} />
        <meshStandardMaterial color={faulty ? '#ffbec3' : '#a9bac0'} metalness={0.68} roughness={0.24} />
      </mesh>
    </> : <RoundedBox args={[cellWidth, cellHeight, cellDepth]} radius={format === 'pouch' ? 0.025 : 0.045} smoothness={3} castShadow receiveShadow>
      <meshPhysicalMaterial {...shellProps} />
    </RoundedBox>}
    <mesh>
      {format === 'cylindrical'
        ? <cylinderGeometry args={[cellWidth * 0.515, cellWidth * 0.515, cellHeight + 0.012, 32]} />
        : <boxGeometry args={[cellWidth + 0.012, cellHeight + 0.012, cellDepth + 0.012]} />}
      <meshBasicMaterial color={color} transparent opacity={faulty ? 0.2 : selected ? 0.11 : 0.045}
        depthWrite={false} toneMapped={false} />
    </mesh>
  </group>;
}

function CellGroup({ item, index, layout, selected, faulty, exploded, onSelect, onHover }) {
  const { cellRows, cellWidth, cellHeight, cellDepth, trayWidth, trayDepth, pitchX, pitchZ, height } = layout;
  const column = index % 5;
  const row = Math.floor(index / 5);
  const x = (column - (Math.min(5, layout.modules.length) - 1) / 2) * pitchX;
  const z = (row - (layout.rows - 1) / 2) * pitchZ;
  const separation = exploded ? (faulty ? 1.8 : 1.42) : 1;
  const lift = exploded ? (faulty ? 0.95 : 0.48 + (index % 3) * 0.12) : 0;
  const cellCount = Math.min(24, Math.max(1, Math.floor(item.cellCount ?? 4)));
  const cellColumns = Math.min(2, cellCount);
  const cellCenterY = -height / 2 + 0.17 + cellHeight / 2 + (exploded ? 0.38 : 0);
  const format = layout.cellFormat ?? 'cylindrical';
  const topY = cellCenterY + cellHeight / 2 + 0.045;

  return <group position={[x * separation, lift, z * separation]} onClick={(event) => { event.stopPropagation(); onSelect(item.id); }}
    onPointerOver={(event) => { event.stopPropagation(); onHover(item.id); }} onPointerOut={() => onHover(null)}>
    <mesh position={[0, -height / 2 + 0.08, 0]} castShadow receiveShadow>
      <boxGeometry args={[trayWidth, 0.12, trayDepth]} />
      <meshStandardMaterial color={faulty ? '#b51f31' : selected ? '#147458' : '#35434a'}
        emissive={faulty ? '#850c1a' : '#000000'} emissiveIntensity={0.4} metalness={0.24} roughness={0.35} />
    </mesh>
    {Array.from({ length: cellCount }, (_, cell) => {
      const cellColumn = cell % cellColumns;
      const cellRow = Math.floor(cell / cellColumns);
      const cellX = (cellColumn - (cellColumns - 1) / 2) * (cellWidth + 0.035);
      const cellZ = (cellRow - (cellRows - 1) / 2) * (cellDepth + 0.035);
      return <Cell key={cell} x={cellX} y={cellCenterY} z={cellZ}
        dimensions={[cellWidth, cellHeight, cellDepth]} format={format} status={item.status}
        selected={selected} faulty={faulty} onClick={() => onSelect(item.id)} onHover={() => onHover(item.id)} />;
    })}
    {(selected || faulty) && <mesh position={[0, topY, 0]}>
      <boxGeometry args={[trayWidth + 0.06, 0.025, trayDepth + 0.06]} />
      <meshBasicMaterial color={faulty ? '#f01832' : '#087e61'} toneMapped={false} />
    </mesh>}
  </group>;
}

function BmsBoard({ item, width, y, z, selected, faulty, exploded, onSelect, onHover }) {
  const material = useRef();
  const boardWidth = width;
  const boardY = exploded ? y + 1.15 : y;
  useFrame(({ clock }) => {
    if (material.current) material.current.emissiveIntensity = faulty ? 0.45 : selected ? 0.22 + Math.sin(clock.elapsedTime * 3) * 0.08 : 0.08;
  });
  return <group position={[0, boardY, z]} onClick={(event) => { event.stopPropagation(); onSelect(item.id); }}
    onPointerOver={(event) => { event.stopPropagation(); onHover(item.id); }} onPointerOut={() => onHover(null)}>
    <mesh castShadow receiveShadow>
      <boxGeometry args={[boardWidth, 0.12, 0.4]} />
      <meshStandardMaterial ref={material} color={faulty ? '#d6283c' : '#168d70'}
        emissive={faulty ? '#ff152e' : '#10bb8e'} metalness={0.18} roughness={0.36} />
    </mesh>
    {[-0.38, -0.22, -0.06, 0.1, 0.26, 0.4].map((fraction, index) => <mesh key={fraction}
      position={[fraction * boardWidth, 0.085, 0]} castShadow>
      <boxGeometry args={[index === 2 ? 0.32 : 0.16, 0.13, 0.25]} />
      <meshStandardMaterial color={faulty ? '#ffb4bb' : index === 2 ? '#d6b55b' : '#35474a'} metalness={0.38} roughness={0.35} />
    </mesh>)}
    {selected && <mesh position={[0, 0.02, 0]}>
      <boxGeometry args={[boardWidth + 0.06, 0.02, 0.46]} />
      <meshBasicMaterial color={faulty ? '#ff263b' : '#087e61'} toneMapped={false} />
    </mesh>}
  </group>;
}

function Wire({ from, to, color }) {
  const points = useMemo(() => [new THREE.Vector3(...from), new THREE.Vector3(...to)],
    [from[0], from[1], from[2], to[0], to[1], to[2]]);
  return <mesh>
    <tubeGeometry args={[new THREE.LineCurve3(...points), 18, 0.012, 8, false]} />
    <meshStandardMaterial color={color} metalness={0.28} roughness={0.4} emissive={color} emissiveIntensity={0.12} />
  </mesh>;
}

function GlassPanel({ position, size, cutaway }) {
  return <mesh position={position}>
    <boxGeometry args={size} />
    <meshPhysicalMaterial color="#8ccbb8" transparent opacity={cutaway ? 0.035 : 0.12}
      roughness={0.42} metalness={0.12} clearcoat={0.34} depthWrite={false} side={THREE.DoubleSide} />
  </mesh>;
}

function Enclosure({ layout, exploded, cutaway, showCase, faulty, selected, onSelect, onHover }) {
  if (!showCase) return null;
  const { displayWidth, displayDepth, displayHeight } = layout;
  const panelY = exploded ? displayHeight / 2 + 1.05 : 0;
  const panelOffset = exploded ? 0.45 : 0;
  const frameColor = faulty ? '#ed243b' : selected ? '#138562' : '#4e8a78';
  return <group>
    {exploded ? <>
      <GlassPanel position={[0, panelY + 0.25, 0]} size={[displayWidth, 0.14, displayDepth]} cutaway={cutaway} />
      {!cutaway && <GlassPanel position={[0, panelY, displayDepth / 2 + panelOffset]} size={[displayWidth, displayHeight, 0.06]} cutaway={false} />}
      <GlassPanel position={[0, panelY, -displayDepth / 2 - panelOffset]} size={[displayWidth, displayHeight, 0.06]} cutaway={cutaway} />
      <GlassPanel position={[-displayWidth / 2 - panelOffset, panelY, 0]} size={[0.06, displayHeight, displayDepth]} cutaway={cutaway} />
      <GlassPanel position={[displayWidth / 2 + panelOffset, panelY, 0]} size={[0.06, displayHeight, displayDepth]} cutaway={cutaway} />
    </> : <>
      <GlassPanel position={[0, displayHeight / 2, 0]} size={[displayWidth, 0.055, displayDepth]} cutaway={cutaway} />
      {!cutaway && <GlassPanel position={[0, 0, displayDepth / 2]} size={[displayWidth, displayHeight, 0.04]} cutaway={false} />}
      <GlassPanel position={[0, 0, -displayDepth / 2]} size={[displayWidth, displayHeight, 0.04]} cutaway={cutaway} />
      <GlassPanel position={[-displayWidth / 2, 0, 0]} size={[0.04, displayHeight, displayDepth]} cutaway={cutaway} />
      <GlassPanel position={[displayWidth / 2, 0, 0]} size={[0.04, displayHeight, displayDepth]} cutaway={cutaway} />
      {[-1, 1].map((side) => <mesh key={side} position={[0, displayHeight / 2, side * displayDepth / 2]}>
        <boxGeometry args={[displayWidth, 0.055, 0.08]} />
        <meshStandardMaterial color={frameColor} metalness={0.18} roughness={0.34} />
      </mesh>)}
      {[-1, 1].map((side) => <mesh key={`rail-${side}`} position={[side * displayWidth / 2, displayHeight / 2, 0]}>
        <boxGeometry args={[0.08, 0.055, displayDepth]} />
        <meshStandardMaterial color={frameColor} metalness={0.18} roughness={0.34} />
      </mesh>)}
    </>}
    {layout.pack && <mesh position={[0, -displayHeight * 0.18, displayDepth / 2 + 0.025]}
      onClick={(event) => { event.stopPropagation(); onSelect(layout.pack.id); }}
      onPointerOver={(event) => { event.stopPropagation(); onHover(layout.pack.id); }} onPointerOut={() => onHover(null)}>
      <boxGeometry args={[Math.min(0.9, displayWidth * 0.28), 0.2, 0.04]} />
      <meshStandardMaterial color={faulty ? '#d6283c' : selected ? '#1bb082' : '#507267'} metalness={0.25} roughness={0.35} />
    </mesh>}
  </group>;
}

function PackOnly({ layout, selected, faulty, onSelect, onHover }) {
  const { displayWidth, displayDepth, displayHeight, height } = layout;
  const bodyScale = layout.hasMeasuredPack ? 0.96 : 0.82;
  return <group onClick={(event) => { event.stopPropagation(); onSelect(layout.packId); }}
    onPointerOver={(event) => { event.stopPropagation(); onHover(layout.packId); }} onPointerOut={() => onHover(null)}>
    <mesh position={[0, 0, 0]} castShadow receiveShadow>
      <boxGeometry args={[displayWidth * bodyScale, (layout.hasMeasuredPack ? displayHeight : height * 0.72), displayDepth * bodyScale]} />
      <meshPhysicalMaterial color={faulty ? '#e72d42' : '#309377'} emissive={faulty ? '#b60018' : '#064f3c'}
        emissiveIntensity={faulty ? 0.48 : 0.05} metalness={0.28} roughness={0.31} clearcoat={0.85} />
    </mesh>
    <mesh position={[0, height * 0.37, displayDepth * 0.29]} castShadow>
      <boxGeometry args={[displayWidth * 0.35, height * 0.12, 0.08]} />
      <meshStandardMaterial color="#e8f5ef" metalness={0.2} roughness={0.28} />
    </mesh>
    {[-1, 1].map((side) => <mesh key={side} position={[side * displayWidth * 0.18, height * 0.44, displayDepth * 0.29]} castShadow>
      <cylinderGeometry args={[0.08, 0.08, 0.1, 24]} />
      <meshStandardMaterial color={side < 0 ? '#25292a' : '#d34b4e'} metalness={0.48} roughness={0.25} />
    </mesh>)}
    {selected && <mesh position={[0, 0, 0]}>
      <boxGeometry args={[displayWidth * 0.84, height * 0.74, displayDepth * 0.84]} />
      <meshBasicMaterial color={faulty ? '#ed243b' : '#149874'} wireframe toneMapped={false} />
    </mesh>}
  </group>;
}

function SceneContent({ resetKey, ...props }) {
  const controls = useRef();
  const { camera, size } = useThree();
  const layout = useMemo(() => layoutFor(props.components, props.geometry), [props.components, props.geometry]);
  const faulty = useMemo(() => new Set([
    ...props.components.filter((item) => isFaulty(item, new Set())).map((item) => item.id),
    ...props.defects.filter((item) => item.status === 'open').map((item) => item.componentId),
  ]), [props.components, props.defects]);
  const packFault = props.defects.some((item) => item.status === 'open' && !item.componentId && item.locationType === 'pack');
  const cameraDirection = useMemo(() => new THREE.Vector3(1, 0.76, 1.1).normalize(), []);

  useEffect(() => {
    if (!controls.current) return;
    const aspect = size.width / Math.max(1, size.height);
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const width = layout.displayWidth * (props.exploded ? 1.65 : 1);
    const depth = layout.displayDepth * (props.exploded ? 1.65 : 1);
    const height = layout.displayHeight * (props.exploded ? 1.55 : 1);
    const distanceForWidth = Math.hypot(width, depth * 0.72) / (2 * Math.tan(fov / 2) * Math.max(0.7, aspect)) * 1.32;
    const distanceForHeight = Math.hypot(height, depth * 0.55) / (2 * Math.tan(fov / 2)) * 1.32;
    const distance = Math.max(distanceForWidth, distanceForHeight, 3.6);
    camera.position.copy(cameraDirection).multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    controls.current.target.set(0, 0, 0);
    controls.current.update();
  }, [camera, cameraDirection, layout, props.exploded, resetKey, size.height, size.width]);

  const modules = layout.modules;
  const lowerY = -layout.height / 2 + 0.08;
  return <>
    <color attach="background" args={['#e8efec']} />
    <ambientLight intensity={1.8} />
    <hemisphereLight args={['#ffffff', '#87958f', 1.4]} />
    <directionalLight position={[4, 8, 6]} intensity={3.1} castShadow shadow-mapSize={[1024, 1024]} />
    <pointLight position={[-4, 3, -3]} color="#7addbc" intensity={22} distance={16} />
    <pointLight position={[2, 5, 5]} color="#ffffff" intensity={18} distance={16} />
    <mesh position={[0, -layout.height / 2 - 0.08, 0]} receiveShadow>
      <boxGeometry args={[layout.displayWidth - 0.12, 0.16, layout.displayDepth - 0.12]} />
      <meshStandardMaterial color="#303b40" metalness={0.34} roughness={0.39} />
    </mesh>
    {modules.length ? modules.map((item, index) => {
      const isSelected = props.selected === item.id;
      const hasFault = faulty.has(item.id);
      const setHover = (active) => props.onHover(active ? item.id : null);
      return <CellGroup key={item.id} item={item} index={index} layout={layout} selected={isSelected} faulty={hasFault}
        exploded={props.exploded} onSelect={props.onSelect} onHover={setHover} />;
    }) : <PackOnly layout={{ ...layout, packId: props.components[0]?.id }} selected={props.selected === props.components[0]?.id}
      faulty={faulty.has(props.components[0]?.id) || packFault}
      onSelect={props.onSelect} onHover={props.onHover} />}
    {layout.bms && <BmsBoard item={layout.bms} width={layout.bmsWidth}
      y={lowerY + 0.17 + layout.cellHeight / 2}
      z={layout.bmsZ} selected={props.selected === layout.bms.id} faulty={faulty.has(layout.bms.id)} exploded={props.exploded}
      onSelect={props.onSelect} onHover={(active) => props.onHover(active ? layout.bms.id : null)} />}
    {!props.exploded && modules.map((item, index) => {
      const column = index % 5;
      const row = Math.floor(index / 5);
      const x = (column - (Math.min(5, modules.length) - 1) / 2) * layout.pitchX;
      const z = (row - (layout.rows - 1) / 2) * layout.pitchZ;
      const color = faulty.has(item.id) ? '#ed243b' : index % 2 ? '#d77a41' : '#178c75';
      const busY = lowerY + 0.17 + layout.cellHeight / 2;
      return <Wire key={`bus-${item.id}`} from={[x, busY, z + layout.trayDepth / 2]}
        to={[x * 0.7, busY, layout.bmsZ - layout.bmsDepth / 2]} color={color} />;
    })}
    <Enclosure layout={layout} exploded={props.exploded} cutaway={props.cutaway} showCase={props.showCase}
      faulty={packFault || Boolean(layout.pack && faulty.has(layout.pack.id))} selected={layout.pack?.id === props.selected}
      onSelect={props.onSelect} onHover={props.onHover} />
    <ContactShadows position={[0, -layout.height / 2 - 0.17, 0]} opacity={0.24} scale={Math.max(layout.displayWidth, layout.displayDepth) * 1.7} blur={2.8} far={5} />
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} enablePan
      minDistance={1.5} maxDistance={Math.max(layout.displayWidth, layout.displayDepth) * 5}
      minPolarAngle={0} maxPolarAngle={Math.PI} />
    {props.hovered && <Html position={[0, layout.displayHeight * 0.66, 0]} center distanceFactor={8} pointerEvents="none">
      <span className={`viewer-tooltip ${faulty.has(props.hovered) ? 'is-fault' : ''}`}>
        {props.hovered}{faulty.has(props.hovered) ? ' · FAULT' : ''}
      </span>
    </Html>}
    {layout.layoutExceedsMeasuredPack && <Html position={[0, layout.displayHeight / 2 + 0.18, 0]} center pointerEvents="none">
      <span className="viewer-warning">Internal group positions are schematic and exceed the imported pack envelope.</span>
    </Html>}
  </>;
}

export default function BatteryScene(props) {
  return <Canvas shadows dpr={[1, 1.7]} camera={{ position: [6, 5, 7], fov: 40 }}>
    <SceneContent {...props} />
  </Canvas>;
}
