import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { RegistryClient, requireTarId } from './client.js';
import { buildPassports, buildProfile } from './fixtures.js';

const id = 'urn:tar:eip155.31337:0x0000000000000000000000000000000000000001';

test('the demo preserves the passport shape and links service records to the selected component', () => {
  const { initial, updated } = buildPassports(id);
  assert.equal(buildProfile(id)['@context'][0], id);
  assert.equal(initial['@context'], id);
  assert.deepEqual(Object.keys(initial), Object.keys(updated));
  assert.equal(initial.components.reduce((count, component) => count + (component.cellCount ?? 0), 0), 40);
  assert.equal(initial.maintenance_history.length, 0);
  const [repair] = updated.maintenance_history;
  const [defect] = updated.defect_records;
  assert.equal(repair.defectId, defect.id);
  assert.equal(repair.componentId, 'MOD-02');
  assert.ok(updated.inspection_history.some(({ id }) => id === defect.inspectionId));
});

test('registry version readback accepts matching bytes and rejects a mismatched checksum', async (context) => {
  const data = { battery: { id: 'CT-BAT-001' } };
  const raw = JSON.stringify(data, null, 2);
  const checksum = '0x' + createHash('sha256').update(raw).digest('hex');
  const record = { id, version: 2, data, checksum };
  const versionPath = encodeURIComponent(`${id}:2`);
  context.mock.method(globalThis, 'fetch', async (url) => {
    if (url.pathname === `/api/v1/TAR/version/${versionPath}`) {
      return Response.json(record);
    }
    assert.equal(url.pathname, `/api/v1/TAR/version/raw/${versionPath}`);
    return new Response(raw);
  });
  const registry = new RegistryClient('http://localhost:6060');
  assert.deepEqual(await registry.verifyVersion(record, data), { id, version: 2, checksum });
  record.checksum = '0x00';
  await assert.rejects(registry.verifyVersion(record, data), /checksum mismatch/);
  assert.throws(() => requireTarId('../other'), /Expected an EIP-155 TAR ID/);
});
