import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseCatalogRows } from './catalog-store.js';

const sample = await readFile(new URL('../battery-models-test.csv', import.meta.url), 'utf8');

test('the battery-model test CSV follows the catalog contract', () => {
  const rows = parseCatalogRows(sample);
  assert.equal(rows.length, 6);
  assert.equal(rows.filter(({ data }) => data.layout).length, 5);
  assert.equal(rows[5].data.specifications.energyWh, 1920);
});

test('duplicate model revisions in one CSV are rejected', () => {
  const [header, first, ...rest] = sample.trim().split(/\r?\n/u);
  assert.throws(() => parseCatalogRows([header, first, first, ...rest].join('\n')), /duplicate model and revision/u);
});

test('unsupported chemistry and incompatible nominal voltage are rejected', () => {
  assert.throws(() => parseCatalogRows(sample.replace('Li-ion NMC', 'Mystery chemistry')), /supported battery chemistry/u);
  assert.throws(() => parseCatalogRows(sample.replace('CT-E-BIKE-36-TEST,R1,Electric bicycle,Li-ion NMC,36',
    'CT-E-BIKE-36-TEST,R1,Electric bicycle,Li-ion NMC,60')), /does not match/u);
});

test('partial or non-integer component layouts are rejected', () => {
  assert.throws(() => parseCatalogRows(sample.replace(',10,4,Simulated', ',10,,Simulated')), /provide both layout counts/u);
  assert.throws(() => parseCatalogRows(sample.replace(',10,4,Simulated', ',10.5,4,Simulated')), /provide both layout counts/u);
});
