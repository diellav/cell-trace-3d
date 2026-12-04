import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isIntegerInRange, isIsoDate, isNotFutureDate, isOnOrAfterDate, isSupportedServiceDate,
  isValidDefectDescription, isValidInspectionResult,
  isValidManufacturingYear, isVoltageCompatible,
} from './input-validation.js';

test('manufacturing year must be an integer between 1990 and the current year', () => {
  assert.equal(isValidManufacturingYear(2026, 2026), true);
  assert.equal(isValidManufacturingYear(1989, 2026), false);
  assert.equal(isValidManufacturingYear(2027, 2026), false);
  assert.equal(isValidManufacturingYear(2026.5, 2026), false);
  assert.equal(isValidManufacturingYear('2026', 2026), false);
});

test('calendar dates reject impossible days and dates after today', () => {
  assert.equal(isIsoDate('2024-02-29'), true);
  assert.equal(isIsoDate('2025-02-29'), false);
  assert.equal(isIsoDate('2026-13-01'), false);
  assert.equal(isNotFutureDate('2026-06-10', '2026-06-10'), true);
  assert.equal(isNotFutureDate('2026-06-11', '2026-06-10'), false);
  assert.equal(isSupportedServiceDate('1989-12-31', '2026-06-10'), false);
  assert.equal(isSupportedServiceDate('1990-01-01', '2026-06-10'), true);
  assert.equal(isOnOrAfterDate('2026-06-10', '2026-06-10'), true);
  assert.equal(isOnOrAfterDate('2026-06-09', '2026-06-10'), false);
});

test('service result and integer measurement values are constrained', () => {
  assert.equal(isValidInspectionResult('passed'), true);
  assert.equal(isValidInspectionResult('service-required'), true);
  assert.equal(isValidInspectionResult('unknown'), false);
  assert.equal(isValidDefectDescription('service-required', 'Connector issue'), true);
  assert.equal(isValidDefectDescription('service-required', '  '), false);
  assert.equal(isValidDefectDescription('passed', undefined), true);
  assert.equal(isIntegerInRange(1000000, 0, 1000000), true);
  assert.equal(isIntegerInRange(2.5, 0, 1000000), false);
});

test('nominal pack voltage is checked against chemistry and series count', () => {
  assert.equal(isVoltageCompatible('Li-ion NMC', 46.8, 13), true);
  assert.equal(isVoltageCompatible('LiFePO4 LFP', 51.2, 16), true);
  assert.equal(isVoltageCompatible('LiFePO4 LFP', 57.6, 16), false);
});
