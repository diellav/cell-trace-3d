import assert from 'node:assert/strict';
import test from 'node:test';
import { generateInspectionDraft } from './ai-insights.js';

const passportData = { components: [{ id: 'MOD-02', type: 'cell-group' }] };

test('inspection draft carries all fields from a natural technician note', async () => {
  const note = 'MOD-02: the connector is loose and causes intermittent power loss. SoH is 87%, pack voltage is 36.4 V, and cycle count is 245. Service required.';
  const draft = await generateInspectionDraft(note, passportData, {});

  assert.equal(draft.mode, 'rule-based-draft');
  assert.equal(draft.fields.componentId.value, 'MOD-02');
  assert.equal(draft.fields.locationType.value, 'component');
  assert.equal(draft.fields.result.value, 'service-required');
  assert.match(draft.fields.defectDescription.value, /connector is loose/u);
  assert.equal(draft.fields.stateOfHealthPercent.value, 87);
  assert.equal(draft.fields.measuredPackVoltageV.value, 36.4);
  assert.equal(draft.fields.cycleCount.value, 245);
});

test('inspection draft preserves an explicitly passed inspection and measurements', async () => {
  const note = 'MOD-02 passed inspection. No fault found. State of health was 92%. Pack voltage is 41 V; 120 cycles.';
  const draft = await generateInspectionDraft(note, passportData, {});

  assert.equal(draft.fields.result.value, 'passed');
  assert.equal(draft.fields.stateOfHealthPercent.value, 92);
  assert.equal(draft.fields.measuredPackVoltageV.value, 41);
  assert.equal(draft.fields.cycleCount.value, 120);
});

test('inspection draft leaves an unstated result for the inspector to choose', async () => {
  const draft = await generateInspectionDraft('MOD-02 was inspected near the charging port.', passportData, {});

  assert.equal(draft.fields.componentId.value, 'MOD-02');
  assert.equal(draft.fields.locationType.value, 'component');
  assert.equal(draft.fields.result, undefined);
});
