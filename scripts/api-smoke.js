const baseUrl = new URL(process.env.CELLTRACE_API_BASE_URL || 'http://127.0.0.1:3000');
if (!['localhost', '127.0.0.1', '[::1]', 'celltrace-api'].includes(baseUrl.hostname)) {
  throw new Error('The API smoke flow only runs against a local CellTrace API.');
}

async function request(method, path, body) {
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: { Cookie: issuerCookie, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}: ${data.error?.message ?? 'request failed'}`);
  return data;
}

const login = await fetch(new URL('/api/v1/session', baseUrl), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    username: process.env.CELLTRACE_ISSUER_USER || 'manufacturer',
    password: process.env.CELLTRACE_ISSUER_PASSWORD,
  }),
  signal: AbortSignal.timeout(10_000),
});
const issuerCookie = login.headers.get('set-cookie')?.split(';', 1)[0];
if (!login.ok || !issuerCookie) throw new Error('Manufacturer sign-in failed. Set the local issuer credentials in .env.');

let current;
try {
  current = (await request('POST', '/api/v1/passports', { batteryId: 'CT-BAT-001' })).passport;
} catch (error) {
  if (!error.message.includes('returned 409')) throw error;
  current = (await request('GET', '/api/v1/passports/CT-BAT-001')).passport;
}
if (current.registrationStatus !== 'registered') throw new Error('Initial registration is not confirmed in the Registry.');
const tarId = current.passportTarId;

let defect = current.data.defect_records.find(({ componentId }) => componentId === 'MOD-02');
if (!current.data.inspection_history.some(({ componentId, result }) => componentId === 'MOD-02' && result === 'service-required')) {
  const before = current.registryVersion;
  const inspection = await request('POST', '/api/v1/passports/CT-BAT-001/inspections', {
    componentId: 'MOD-02', date: '2026-11-20', stateOfHealthPercent: 87,
    measuredPackVoltageV: 36.4, cycleCount: 245, result: 'service-required',
    defectDescription: 'Intermittent connector fault observed during simulated inspection.',
  });
  if (inspection.passport.passportTarId !== tarId || inspection.passport.registryVersion !== before + 1) {
    throw new Error('Inspection did not advance the version of the same TAR.');
  }
  current = inspection.passport;
  defect = inspection.defect;
}
if (!defect) throw new Error('The inspected MOD-02 has no linked defect to repair.');

if (!current.data.maintenance_history.some(({ defectId }) => defectId === defect.id)) {
  const before = current.registryVersion;
  const repair = await request('POST', '/api/v1/passports/CT-BAT-001/repairs', {
    defectId: defect.id, date: '2026-11-21',
    serviceCenter: 'CellTrace Demo Service', description: 'Connector replaced in the demo scenario.',
  });
  if (repair.passport.passportTarId !== tarId || repair.passport.registryVersion !== before + 1) {
    throw new Error('Repair did not advance the version of the same TAR.');
  }
  current = repair.passport;
}

if (!current.data.inspection_history.some(({ componentId, result }) => componentId === 'MOD-02' && result === 'passed')) {
  const before = current.registryVersion;
  const followUp = await request('POST', '/api/v1/passports/CT-BAT-001/inspections', {
    componentId: 'MOD-02', date: '2026-11-22', stateOfHealthPercent: 87,
    measuredPackVoltageV: 36.5, cycleCount: 246, result: 'passed',
  });
  if (followUp.passport.passportTarId !== tarId || followUp.passport.registryVersion !== before + 1) {
    throw new Error('Follow-up inspection did not advance the version of the same TAR.');
  }
  current = followUp.passport;
}

const latest = await request('GET', '/api/v1/passports/CT-BAT-001');
const verification = await request('GET', '/api/v1/passports/CT-BAT-001/verification');
if (!verification.verified || verification.version !== current.registryVersion || latest.passport.registryVersion !== current.registryVersion ||
    latest.passport.data.inspection_history.length !== 2 || latest.passport.data.defect_records.length !== 1 ||
    latest.passport.data.maintenance_history.length !== 1 || latest.passport.data.components.find(({ id }) => id === 'MOD-02')?.status !== 'repaired') {
  throw new Error('Latest Registry payload does not contain the expected repair history and verified version.');
}

console.log(JSON.stringify({
  batteryId: latest.passport.batteryId,
  passportTarId: latest.passport.passportTarId,
  latestVersion: latest.passport.registryVersion,
  inspectionCount: latest.passport.data.inspection_history.length,
  defectCount: latest.passport.data.defect_records.length,
  repairCount: latest.passport.data.maintenance_history.length,
  verified: verification.verified,
}, null, 2));
