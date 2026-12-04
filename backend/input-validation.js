const CHEMISTRY_NOMINAL_CELL_VOLTAGE = new Map([
  ['li-ion nmc', 3.6],
  ['li-ion nca', 3.6],
  ['lifepo4 lfp', 3.2],
  ['li-ion lto', 2.3],
  ['lead-acid', 2],
]);

export function isValidManufacturingYear(value, currentYear = new Date().getUTCFullYear()) {
  return Number.isInteger(value) && value >= 1990 && value <= currentYear;
}

export function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isNotFutureDate(value, today = new Date().toISOString().slice(0, 10)) {
  return isIsoDate(value) && value <= today;
}

export function isSupportedServiceDate(value, today = new Date().toISOString().slice(0, 10)) {
  return isNotFutureDate(value, today) && Number(value.slice(0, 4)) >= 1990;
}

export function isOnOrAfterDate(value, minimumDate) {
  return isIsoDate(value) && isIsoDate(minimumDate) && value >= minimumDate;
}

export function isValidInspectionResult(value) {
  return value === 'passed' || value === 'service-required';
}

export function isValidDefectDescription(result, description) {
  return result !== 'service-required' || (typeof description === 'string' && description.trim().length > 0);
}

export function isIntegerInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function isVoltageCompatible(chemistry, nominalVoltageV, seriesGroups) {
  const nominalCellVoltage = CHEMISTRY_NOMINAL_CELL_VOLTAGE.get(chemistry.toLowerCase());
  if (!nominalCellVoltage || !Number.isFinite(nominalVoltageV) || !Number.isInteger(seriesGroups) || seriesGroups < 1) return false;
  const voltagePerSeriesGroup = nominalVoltageV / seriesGroups;
  return voltagePerSeriesGroup >= nominalCellVoltage * 0.9 && voltagePerSeriesGroup <= nominalCellVoltage * 1.1;
}
