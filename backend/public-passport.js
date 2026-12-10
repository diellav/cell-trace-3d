import { buildVersionDelta } from './ai-insights.js';

export function publicPassportData(data) {
  const { battery, technical_specifications, inspection_history, maintenance_history, defect_records } = data;
  const { id, serialNumber, model, modelRevision, manufacturer, issuer, category, simulated, manufacturingYear } = battery;
  const { chemistry, nominalVoltageV, capacityAh, energyWh } = technical_specifications;
  return {
    battery: { id, serialNumber, model, modelRevision, manufacturer, issuer, category, simulated, manufacturingYear },
    technical_specifications: { chemistry, nominalVoltageV, capacityAh, energyWh },
    inspection_history: inspection_history.map(({ id, date, componentId, locationType, locationLabel, evidence, result,
      stateOfHealthPercent, measuredPackVoltageV, cycleCount }) =>
      ({ id, date, ...(componentId ? { componentId } : {}), locationType, locationLabel, evidence, result,
        stateOfHealthPercent, measuredPackVoltageV, cycleCount })),
    maintenance_history: maintenance_history.map(({ id, date, componentId }) =>
      ({ id, date, componentId, description: 'Repair recorded' })),
    defect_records: defect_records.map(({ id, inspectionId, componentId, status, locationType, locationLabel }) => ({
      id, inspectionId, ...(componentId ? { componentId } : {}), status,
      locationType: locationType ?? (componentId ? 'component' : 'unknown'), locationLabel,
    })),
  };
}

export function publicVersionDelta(current, previous, currentVersion, previousVersion) {
  const projected = publicPassportData(current);
  const prior = previous ? publicPassportData(previous) : null;
  const delta = buildVersionDelta(projected, prior, currentVersion, previousVersion, { includeDescriptions: false });
  const inspections = new Map(projected.inspection_history.map((item) => [item.id, item]));
  const repairs = new Map(projected.maintenance_history.map((item) => [item.id, item]));
  const defects = new Map(projected.defect_records.map((item) => [item.id, item]));
  return {
    ...delta,
    changes: delta.changes.map((change) => {
      const defect = defects.get(change.id);
      const record = defect ?? inspections.get(change.id) ?? repairs.get(change.id);
      const location = record?.componentId ?? record?.locationLabel
        ?? (record?.locationType === 'pack' ? 'Battery pack' : undefined);
      const date = record?.date ?? inspections.get(defect?.inspectionId)?.date;
      return { ...change, location, date: ['inspection', 'defect-status'].includes(change.type) ? undefined : date };
    }),
  };
}
