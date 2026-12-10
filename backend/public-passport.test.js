import assert from 'node:assert/strict';
import test from 'node:test';
import { publicVersionDelta } from './public-passport.js';

const original = {
  battery: { id: 'CT-BAT-001' },
  technical_specifications: { configuration: '10S4P', energyWh: 540 },
  inspection_history: [{ id: 'INSP-01', date: '2026-12-07', result: 'service-required', stateOfHealthPercent: 75 }],
  maintenance_history: [],
  defect_records: [{ id: 'DEF-01', inspectionId: 'INSP-01', status: 'open' }],
};

test('public comparison includes service changes and same-day readings without private content', () => {
  const latest = structuredClone(original);
  latest.technical_specifications.configuration = 'INTERNAL CONFIGURATION';
  latest.inspection_history.push({ id: 'INSP-02', date: '2026-12-07', result: 'service-required',
    stateOfHealthPercent: 72, locationType: 'area', locationLabel: 'Connector area', recordedBy: 'PRIVATE ACTOR' });
  latest.defect_records[0].status = 'entered-in-error';
  latest.defect_records[0].correction = { reason: 'PRIVATE REASON' };
  latest.defect_records.push({ id: 'DEF-02', inspectionId: 'INSP-02', locationType: 'area',
    locationLabel: 'Connector area', status: 'open', description: 'PRIVATE DEFECT' });
  latest.maintenance_history.push({ id: 'REP-01', date: '2026-12-07', description: 'PRIVATE REPAIR', serviceCenter: 'PRIVATE CENTER' });

  const result = publicVersionDelta(latest, original, 5, 3);
  assert.equal(result.currentVersion, 5);
  assert.equal(result.previousVersion, 3);
  assert.equal(result.changes.find(({ type }) => type === 'inspection').location, 'Connector area');
  assert.match(result.changes.find(({ type }) => type === 'measurement').label, /75% → 72%/u);
  assert.match(result.changes.find(({ type }) => type === 'defect-status').label, /entered in error/u);
  assert.ok(result.changes.some(({ type, id }) => type === 'repair' && id === 'REP-01'));
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|INTERNAL CONFIGURATION/u);
});

test('public comparison handles a missing baseline and unchanged records', () => {
  assert.deepEqual(publicVersionDelta(original, null, 1, null), {
    available: false, currentVersion: 1, previousVersion: null, changes: [],
  });
  assert.deepEqual(publicVersionDelta(original, original, 2, 1).changes, []);
});
