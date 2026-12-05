export const pilotManufacturer = 'CellTrace Demo Manufacturer';
const manufacturer = pilotManufacturer;

export const batteryModels = [
  {
    id: 'CT-LMT-36-R1', manufacturer, model: 'CT-LMT-36', revision: 'R1',
    deviceType: 'Electric bicycle', category: 'LMT',
    specifications: { chemistry: 'Li-ion NMC', nominalVoltageV: 36, capacityAh: 15, energyWh: 540,
      cellCount: 40, configuration: '10S4P', weightKg: 3.5 },
    layout: { groups: 10, cellsPerGroup: 4 },
  },
  {
    id: 'CT-LMT-48-R1', manufacturer, model: 'CT-LMT-48', revision: 'R1',
    deviceType: 'Electric scooter', category: 'LMT',
    specifications: { chemistry: 'Li-ion NMC', nominalVoltageV: 48.1, capacityAh: 15, energyWh: 721.5,
      cellCount: 39, configuration: '13S3P', weightKg: 4.1 },
    layout: { groups: 13, cellsPerGroup: 3 },
  },
];

export function buildUnitPassport(profileTarId, batteryId, model, serialNumber, manufacturingYear) {
  return {
    '@context': profileTarId,
    '@type': 'BatteryPassport',
    battery: {
      id: batteryId, serialNumber, manufacturer: model.manufacturer, model: model.model,
      modelId: model.id, modelRevision: model.revision, deviceType: model.deviceType,
      category: model.category, simulated: true,
      ...(model.geometry ? { geometry: model.geometry } : {}),
      manufacturingYear,
    },
    technical_specifications: { ...model.specifications },
    components: model.layout ? [
      ...Array.from({ length: model.layout.groups }, (_, index) => ({
        id: `MOD-${String(index + 1).padStart(2, '0')}`, type: 'parallel-cell-group',
        position: index + 1, cellCount: model.layout.cellsPerGroup, status: 'normal',
      })),
      { id: 'BMS-01', type: 'battery-management-system', status: 'normal' },
    ] : [{ id: 'PACK-01', type: 'battery-pack', status: 'normal' }],
    inspection_history: [],
    defect_records: [],
    maintenance_history: [],
    lifecycle_events: [],
    sustainability: {},
    digital_assets: [],
  };
}
