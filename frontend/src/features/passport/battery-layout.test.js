import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutFor } from './battery-layout.js';

const modules = Array.from({ length: 10 }, (_, index) => ({
  id: `MOD-${index + 1}`, type: 'parallel-cell-group', position: index + 1, cellCount: 4,
}));

test('bike and deck assemblies use different proportions and retain component IDs', () => {
  const bike = layoutFor(modules, undefined, { model: 'CT-LMT-36' });
  const deck = layoutFor(modules, undefined, { model: 'CT-LMT-48' });
  assert.ok(bike.displayDepth / bike.displayWidth > deck.displayDepth / deck.displayWidth);
  assert.deepEqual(bike.modules.map(({ id }) => id), modules.map(({ id }) => id));
  assert.equal(new Set(bike.locations.map(({ x, z }) => `${x}:${z}`)).size, modules.length);
});

test('an incompatible measured envelope is preserved and hides schematic components', () => {
  const geometry = { packDimensionsMm: { width: 40, length: 90, height: 30 } };
  const layout = layoutFor(modules, geometry, { model: 'CT-LMT-36' });
  assert.equal(layout.displayDepth, 0.9);
  assert.equal(layout.hasInterior, false);
  assert.equal(layout.layoutExceedsMeasuredPack, true);
  assert.equal(layoutFor([{ id: 'PACK-01', type: 'battery-pack' }], geometry).hasInterior, false);
});
