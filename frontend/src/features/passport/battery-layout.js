export function layoutFor(components, geometry, battery) {
  const modules = components.filter(({ type }) => type === 'parallel-cell-group')
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const bms = components.find(({ type }) => type === 'battery-management-system');
  const pack = components.find(({ type }) => type === 'battery-pack');
  const device = battery?.deviceType?.toLowerCase();
  const style = device === 'electric scooter' || battery?.model === 'CT-LMT-48' ? 'deck'
    : device === 'electric bicycle' || battery?.model === 'CT-LMT-36' ? 'tube' : 'generic';
  const columns = Math.min(Math.max(1, modules.length), style === 'tube' ? 2 : 4);
  const rows = Math.ceil(modules.length / columns);
  const maxCells = Math.max(1, ...modules.map(({ cellCount }) => cellCount ?? 4));
  const cellRows = Math.ceil(maxCells / 2);
  const [cellWidth, cellHeight, cellDepth] = geometry?.cellDimensionsMm?.map((mm) => mm / 100) ?? [0.186, 0.65, 0.186];
  const trayWidth = cellWidth * 2 + 0.095;
  const trayDepth = cellRows * (cellDepth + 0.025) + 0.06;
  const pitchX = trayWidth + 0.065;
  const pitchZ = trayDepth + 0.065;
  const bmsDepth = bms ? 0.34 : 0;
  const bmsWidth = columns * pitchX - 0.065;
  const interiorLength = rows ? rows * pitchZ - 0.065 + (bms ? bmsDepth + 0.10 : 0) : 0;
  const inferredWidth = modules.length ? bmsWidth + 0.19 : style === 'deck' ? 1.65 : 0.95;
  const inferredLength = modules.length ? interiorLength + 0.32 : style === 'deck' ? 3.2 : 2.8;
  const inferredHeight = modules.length ? cellHeight + 0.32 : style === 'deck' ? 0.65 : 0.92;
  const measured = geometry?.packDimensionsMm;
  const displayWidth = measured ? measured.width / 100 : inferredWidth;
  const displayDepth = measured ? measured.length / 100 : inferredLength;
  const displayHeight = measured ? measured.height / 100 : inferredHeight;
  const layoutExceedsMeasuredPack = Boolean(measured && modules.length &&
    (inferredWidth > displayWidth || inferredLength > displayDepth || inferredHeight > displayHeight));
  const hasInterior = modules.length > 0 && !layoutExceedsMeasuredPack;
  const locations = modules.map((_, index) => ({
    x: (index % columns - (columns - 1) / 2) * pitchX,
    z: -interiorLength / 2 + trayDepth / 2 + Math.floor(index / columns) * pitchZ,
  }));
  const size = Math.max(displayWidth, displayDepth, displayHeight);
  return { modules, bms, pack, locations, hasInterior, layoutExceedsMeasuredPack,
    cellRows, cellWidth, cellHeight, cellDepth, cellFormat: geometry?.cellFormat,
    trayWidth, trayDepth, bmsWidth, bmsDepth, bmsZ: (interiorLength - bmsDepth) / 2,
    displayWidth, displayDepth, displayHeight, height: displayHeight, size, style };
}
