export function publicPassportUrl(batteryId, base = import.meta.env.VITE_PUBLIC_PASSPORT_URL || window.location.pathname) {
  const url = new URL(base, window.location.origin);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('The public passport URL must be an HTTP(S) address without credentials.');
  }
  url.search = '';
  url.hash = '';
  url.searchParams.set('view', 'reader');
  url.searchParams.set('battery', batteryId);
  return url;
}

export const isLocalPassportUrl = (url) => /^(localhost|127\.|\[::1\]$)/i.test(url.hostname);

const valueWithUnit = (value, unit) => value == null ? null : `${value} ${unit}`;
const readable = (value) => value?.replaceAll('-', ' ');
const visibleFields = (fields) => fields.filter(([, value]) => value != null && value !== '');

export function passportBookData(passport, verification) {
  const { battery, technical_specifications: specs, inspection_history, maintenance_history, defect_records } = passport.data;
  const latest = inspection_history.reduce((previous, item) => !previous || item.date >= previous.date ? item : previous, null);
  const proof = verification?.version === passport.registryVersion && verification.passportTarId === passport.passportTarId
    ? verification : null;
  const anchor = proof?.anchor;
  const anchorStatus = {
    matched: 'On-chain checksum matches',
    mismatch: 'On-chain checksum differs',
    'wrong-chain': 'Configured network does not match the TAR',
    unavailable: 'Blockchain check unavailable',
    'not-configured': 'Blockchain connection not configured',
  }[anchor?.status] ?? 'Blockchain not checked';
  const proofFields = visibleFields([
    ['TAR ID', passport.passportTarId], ['Registry version', passport.registryVersion],
    ['SHA-256 (Registry)', proof?.checksum ?? (passport.verified ? passport.registryChecksum : null)],
    ['Chain ID', anchor?.chainId], ['Contract', anchor?.contract], ['On-chain checksum', anchor?.checksum],
  ]);
  const registryStatus = proof?.verified || passport.verified
    ? 'Registry payload checksum verified' : 'Registry payload not verified';
  const identity = visibleFields([
    ['CellTrace ID', battery.id], ['Manufacturer', battery.manufacturer ?? battery.issuer],
    ['Model revision', battery.modelRevision], ['Category', battery.category], ['Manufactured', battery.manufacturingYear],
  ]);
  const specifications = visibleFields([
    ['Chemistry', specs.chemistry], ['Nominal voltage', valueWithUnit(specs.nominalVoltageV, 'V')],
    ['Rated capacity', valueWithUnit(specs.capacityAh, 'Ah')], ['Rated energy', valueWithUnit(specs.energyWh, 'Wh')],
  ]);
  const inspection = latest ? visibleFields([
    ['Latest inspection', latest.date], ['Result', readable(latest.result)],
    ['State of health', valueWithUnit(latest.stateOfHealthPercent, '%')],
  ]) : [];
  const location = (item) => item.componentId ?? item.locationLabel ?? (item.locationType === 'pack' ? 'Battery pack' : null);
  const dateByInspection = new Map(inspection_history.map(({ id, date }) => [id, date]));
  const history = [
    ...inspection_history.map((item) => ({ id: item.id, date: item.date, title: 'Inspection', location: location(item), status: readable(item.result) })),
    ...maintenance_history.map((item) => ({ id: item.id, date: item.date, title: 'Repair', location: location(item) })),
    ...defect_records.map((item) => ({ id: item.id, date: dateByInspection.get(item.inspectionId),
      title: 'Defect', location: location(item), status: readable(item.status) })),
  ].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  return { battery, identity, specifications, inspection, history, proofFields, registryStatus, anchorStatus, anchorMatched: anchor?.status === 'matched' };
}

export const fileSerial = (serial) => String(serial ?? 'battery').replace(/[^a-z0-9._-]+/gi, '-');
