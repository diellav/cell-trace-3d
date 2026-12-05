import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import BatteryPointView from './BatteryPointView.jsx';

const statusColors = { normal: '#169879', repaired: '#3d83c9', 'needs-service': '#ed243b', 'open-defect': '#ed243b', open: '#ed243b' };
const isFaulty = (item, faultIds) => ['needs-service', 'open-defect', 'open'].includes(item.status) || faultIds.has(item.id);
function Cell({ x, y, z, dimensions, format, status, selected, faulty, onClick, onHover }) {
  const [cellWidth, cellHeight, cellDepth] = dimensions;
  const color = faulty ? '#ed243b' : statusColors[status] ?? '#169879';
  const shellColor = faulty ? '#e34050' : selected ? '#4eaa9a' : '#42797d';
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
      <mesh position={[0, cellHeight / 2 - 0.008, 0]}>
        <cylinderGeometry args={[cellWidth * 0.48, cellWidth * 0.48, 0.015, 24]} />
        <meshStandardMaterial color="#283236" roughness={0.56} />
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
  const { cellWidth, cellHeight, cellDepth, trayWidth, trayDepth, height } = layout;
  const { x, z } = layout.locations[index];
  const displacement = exploded ? 1.24 : 1;
  const lift = exploded ? layout.size * 0.23 : 0;
  const cellCount = Math.min(24, Math.max(1, Math.floor(item.cellCount ?? 4)));
  const cellColumns = Math.min(2, cellCount);
  const cellCenterY = -height / 2 + 0.15 + cellHeight / 2;
  const cellRows = Math.ceil(cellCount / cellColumns);
  const format = layout.cellFormat ?? 'cylindrical';
  const topY = cellCenterY + cellHeight / 2 + 0.045;

  return <MovingPart position={[x * displacement, lift, z * displacement]} onClick={(event) => { event.stopPropagation(); onSelect(item.id); }}
    onPointerOver={(event) => { event.stopPropagation(); onHover(item.id); }} onPointerOut={() => onHover(null)}>
    <mesh position={[0, -height / 2 + 0.08, 0]} castShadow receiveShadow>
      <boxGeometry args={[trayWidth, 0.12, trayDepth]} />
      <meshStandardMaterial color={faulty ? '#b51f31' : selected ? '#147458' : '#35434a'}
        emissive={faulty ? '#850c1a' : '#000000'} emissiveIntensity={0.4} metalness={0.24} roughness={0.35} />
    </mesh>
    {Array.from({ length: cellCount }, (_, cell) => {
      const cellColumn = cell % cellColumns;
      const cellRow = Math.floor(cell / cellColumns);
      const cellX = (cellColumn - (cellColumns - 1) / 2) * (cellWidth + 0.025);
      const cellZ = (cellRow - (cellRows - 1) / 2) * (cellDepth + 0.025);
      return <Cell key={cell} x={cellX} y={cellCenterY} z={cellZ}
        dimensions={[cellWidth, cellHeight, cellDepth]} format={format} status={item.status}
        selected={selected} faulty={faulty} onClick={() => onSelect(item.id)} onHover={() => onHover(item.id)} />;
    })}
    {(selected || faulty) && <mesh position={[0, topY, 0]}>
      <boxGeometry args={[trayWidth + 0.06, 0.025, trayDepth + 0.06]} />
      <meshBasicMaterial color={faulty ? '#f01832' : '#087e61'} toneMapped={false} />
    </mesh>}
  </MovingPart>;
}

function BmsBoard({ item, width, depth, size, y, z, selected, faulty, exploded, onSelect, onHover }) {
  const material = useRef();
  const boardWidth = width;
  const boardY = exploded ? y + size * 0.37 : y;
  useFrame(({ clock }) => {
    if (material.current) material.current.emissiveIntensity = faulty ? 0.45 : selected ? 0.22 + Math.sin(clock.elapsedTime * 3) * 0.08 : 0.08;
  });
  return <MovingPart position={[0, boardY, z + (exploded ? size * 0.21 : 0)]} onClick={(event) => { event.stopPropagation(); onSelect(item.id); }}
    onPointerOver={(event) => { event.stopPropagation(); onHover(item.id); }} onPointerOut={() => onHover(null)}>
    <mesh castShadow receiveShadow>
      <boxGeometry args={[boardWidth, 0.07, depth]} />
      <meshStandardMaterial ref={material} color={faulty ? '#d6283c' : '#168d70'}
        emissive={faulty ? '#ff152e' : '#10bb8e'} metalness={0.18} roughness={0.36} />
    </mesh>
    {[-0.38, -0.22, -0.06, 0.1, 0.26, 0.4].map((fraction, index) => <mesh key={fraction}
      position={[fraction * boardWidth, 0.085, 0]} castShadow>
      <boxGeometry args={[boardWidth * (index === 2 ? 0.12 : 0.08), 0.10, depth * 0.62]} />
      <meshStandardMaterial color={faulty ? '#ffb4bb' : index === 2 ? '#d6b55b' : '#35474a'} metalness={0.38} roughness={0.35} />
    </mesh>)}
    {selected && <mesh position={[0, 0.02, 0]}>
      <boxGeometry args={[boardWidth + 0.04, 0.02, depth + 0.04]} />
      <meshBasicMaterial color={faulty ? '#ff263b' : '#087e61'} toneMapped={false} />
    </mesh>}
  </MovingPart>;
}

function MovingPart({ position, children, ...props }) {
  const ref = useRef();
  const initial = useRef(position);
  useFrame((_, delta) => {
    const point = ref.current.position;
    point.set(
      THREE.MathUtils.damp(point.x, position[0], 9, delta),
      THREE.MathUtils.damp(point.y, position[1], 9, delta),
      THREE.MathUtils.damp(point.z, position[2], 9, delta),
    );
  });
  return <group ref={ref} position={initial.current} {...props}>{children}</group>;
}

function Enclosure({ layout, exploded, cutaway, showCase, faulty, selected, onSelect, onHover }) {
  if (!showCase && layout.hasInterior) return null;
  const { displayWidth: width, displayDepth: depth, displayHeight: height, size, style, pack, hasInterior } = layout;
  const wall = Math.min(width, height, depth) * 0.085;
  const radius = Math.min(wall * 0.42, 0.04);
  const shell = faulty ? '#a32438' : style === 'tube' ? '#26313a' : '#35383f';
  const trim = selected ? '#688c82' : style === 'tube' ? '#687985' : style === 'deck' ? '#5e5357' : '#60706d';
  const skin = { color: shell, metalness: 0.4, roughness: 0.39 };
  const lifted = exploded && hasInterior;
  const handleClick = pack ? (event) => { event.stopPropagation(); onSelect(pack.id); } : undefined;
  const lidY = height / 2 - wall / 2;
  return <group onClick={handleClick}
      onPointerOver={pack ? (event) => { event.stopPropagation(); onHover(pack.id); } : undefined}
      onPointerOut={pack ? () => onHover(null) : undefined}>
    <MovingPart position={[0, lifted ? -size * 0.07 : 0, 0]}>
      <RoundedBox args={[width, wall, depth]} radius={radius} smoothness={3}
        position={[0, -height / 2 + wall / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...skin} />
      </RoundedBox>
      {[-1, 1].map((side) => !(cutaway && !lifted && side === 1 && hasInterior) && <RoundedBox key={side}
        args={[wall, height - wall * 2, depth - wall * 2]} radius={radius} smoothness={3}
        position={[side * (width - wall) / 2, 0, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...skin} />
      </RoundedBox>)}
      {[-1, 1].map((end) => <RoundedBox key={end} args={[width, height - wall * 2, wall]} radius={radius} smoothness={3}
        position={[0, 0, end * (depth - wall) / 2]} castShadow>
        <meshStandardMaterial color={trim} metalness={0.27} roughness={0.47} />
      </RoundedBox>)}
      {[-1, 1].map((side) => <RoundedBox key={`trim-${side}`}
        args={[wall * 0.36, wall * 0.42, depth * 0.84]} radius={radius * 0.25} smoothness={2}
        position={[side * (width - wall * 0.21) / 2, -height * 0.28, 0]}>
        <meshStandardMaterial color={trim} metalness={0.5} roughness={0.43} />
      </RoundedBox>)}
      <RoundedBox args={[width * 0.42, height * 0.29, wall * 0.7]} radius={radius} smoothness={3}
        position={[0, -height * 0.06, depth / 2]} castShadow>
        <meshStandardMaterial color="#141b20" roughness={0.67} />
      </RoundedBox>
      {[-1, 0, 1].map((pin) => <mesh key={pin} position={[pin * width * 0.105, -height * 0.06, depth / 2 + wall * 0.38]}>
        <boxGeometry args={[width * 0.045, height * 0.13, wall * 0.12]} />
        <meshStandardMaterial color="#ad8151" metalness={0.54} roughness={0.29} />
      </mesh>)}
    </MovingPart>
    {(!cutaway || lifted || !hasInterior) && <MovingPart position={[0, lidY + (lifted ? size * 0.55 : 0), lifted ? -size * 0.28 : 0]}>
      <RoundedBox args={[width, wall, depth]} radius={radius} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial {...skin} />
      </RoundedBox>
      <RoundedBox args={[width * (style === 'tube' ? 0.53 : 0.72), wall * 0.32, depth * 0.57]}
        radius={radius * 0.33} smoothness={3} position={[0, wall * 0.42, 0]}>
        <meshStandardMaterial color={trim} metalness={0.48} roughness={0.54} />
      </RoundedBox>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <mesh key={`${x}:${z}`}
        position={[x * width * 0.37, wall * 0.53, z * depth * 0.41]}>
        <cylinderGeometry args={[wall * 0.24, wall * 0.24, wall * 0.12, 12]} />
        <meshStandardMaterial color="#a8b5ba" metalness={0.58} roughness={0.42} />
      </mesh>))}
    </MovingPart>}
  </group>;
}

function SceneContent({ resetKey, ...props }) {
  const controls = useRef();
  const { camera, size } = useThree();
  const { layout } = props;
  const { displayWidth, displayDepth, displayHeight } = layout;
  const faulty = useMemo(() => new Set([
    ...props.components.filter((item) => isFaulty(item, new Set())).map((item) => item.id),
    ...props.defects.filter((item) => item.status === 'open').map((item) => item.componentId),
  ]), [props.components, props.defects]);
  const packFault = props.defects.some((item) => item.status === 'open' && !item.componentId && item.locationType === 'pack');
  const cameraDirection = useMemo(() => new THREE.Vector3(1, 0.76, 1.1).normalize(), []);

  useEffect(() => {
    if (!controls.current) return;
    const aspect = Math.max(0.23, size.width / Math.max(1, size.height));
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const width = displayWidth * (props.exploded ? 1.26 : 1);
    const depth = displayDepth + (props.exploded ? layout.size * 0.62 : 0);
    const height = displayHeight + (props.exploded ? layout.size * 0.65 : 0);
    const centreY = props.exploded ? layout.size * 0.2 : 0;
    const verticalHalfFov = fov / 2;
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
    const radius = Math.hypot(width, height, depth) / 2;
    const distance = radius / Math.sin(Math.min(verticalHalfFov, horizontalHalfFov)) * 1.12;
    camera.position.copy(cameraDirection).multiplyScalar(distance);
    camera.position.y += centreY;
    controls.current.target.set(0, centreY, 0);
    camera.updateProjectionMatrix();
    controls.current.update();
  }, [camera, cameraDirection, displayWidth, displayDepth, displayHeight, layout.size, props.exploded, resetKey, size.height, size.width]);

  const modules = layout.modules;
  const lowerY = -layout.height / 2 + 0.08;
  return <>
    <color attach="background" args={[props.pointView ? '#101c19' : '#e6eeed']} />
    {props.pointView ? <BatteryPointView layout={layout} selected={props.selected} faulty={faulty}
      packFault={packFault} exploded={props.exploded} cutaway={props.cutaway} showCase={props.showCase}
      onSelect={props.onSelect} onHover={props.onHover} /> : <>
    <ambientLight intensity={0.85} />
    <hemisphereLight args={['#ffffff', '#728a84', 1.15]} />
    <directionalLight position={[4, 8, 6]} intensity={2.45} castShadow shadow-mapSize={[1024, 1024]} />
    <pointLight position={[-4, 3, -3]} color="#a8d5ff" intensity={15} distance={16} />
    <pointLight position={[2, 5, 5]} color="#fff0da" intensity={14} distance={16} />
    {layout.hasInterior && modules.map((item, index) =>
      <CellGroup key={item.id} item={item} index={index} layout={layout} selected={props.selected === item.id}
        faulty={faulty.has(item.id)} exploded={props.exploded} onSelect={props.onSelect} onHover={props.onHover} />)}
    {layout.hasInterior && layout.bms && <BmsBoard item={layout.bms} width={layout.bmsWidth} depth={layout.bmsDepth}
      size={layout.size} y={lowerY + 0.06} z={layout.bmsZ} selected={props.selected === layout.bms.id}
      faulty={faulty.has(layout.bms.id)} exploded={props.exploded} onSelect={props.onSelect}
      onHover={(active) => props.onHover(active ? layout.bms.id : null)} />}
    <Enclosure layout={layout} exploded={props.exploded} cutaway={props.cutaway} showCase={props.showCase}
      faulty={packFault || Boolean(layout.pack && faulty.has(layout.pack.id))} selected={layout.pack?.id === props.selected}
      onSelect={props.onSelect} onHover={props.onHover} />
    <ContactShadows position={[0, -layout.height / 2 - 0.17, 0]} opacity={0.24} scale={Math.max(layout.displayWidth, layout.displayDepth) * 1.7} blur={2.8} far={5} />
    </>}
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} enablePan
      minDistance={layout.size * 0.48} maxDistance={layout.size * 16}
      minPolarAngle={0} maxPolarAngle={Math.PI} />
    {props.hovered && <Html position={[0, layout.displayHeight * 0.66, 0]} center distanceFactor={8} pointerEvents="none">
      <span className={`viewer-tooltip ${faulty.has(props.hovered) ? 'is-fault' : ''}`}>
        {props.hovered}{faulty.has(props.hovered) ? ' · FAULT' : ''}
      </span>
    </Html>}
  </>;
}

export default function BatteryScene(props) {
  return <Canvas shadows dpr={[1, 1.7]} camera={{ position: [6, 5, 7], fov: 40 }}>
    <SceneContent {...props} />
  </Canvas>;
}
