import { requireTarId } from './client.js';

const vocabulary = 'https://celltrace.example/vocab/';
export const profileIdentifier = `${vocabulary}BatteryPassportProfile`;
export const batteryId = 'CT-BAT-001';

export const demoRootProfile = {
  '@context': {
    '@version': 1.1,
    foaf: 'http://xmlns.com/foaf/0.1/',
    schema: 'http://schema.org/',
    skos: 'http://www.w3.org/2004/02/skos/core#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    organization_key: {
      '@id': 'https://gateway.satp.ietf.org/asset_schema_org_key',
      '@context': {
        public_key: {
          '@id': 'https://gateway.satp.ietf.org/asset_schema_pub_key',
          '@type': 'schema:string',
        },
        issued: {
          '@id': 'https://gateway.satp.ietf.org/asset_schema_key_issued',
          '@type': 'schema:string',
        },
      },
    },
    qualities: { '@id': 'https://gateway.satp.ietf.org/asset_schema_qualities' },
  },
  '@id': 'https://gateway.satp.ietf.org/asset_schema/',
};

export function buildProfile(rootTarId) {
  return {
    '@context': [
      requireTarId(rootTarId),
      {
        '@version': 1.1,
        '@vocab': vocabulary,
        schema: 'https://schema.org/',
        battery: 'schema:itemReviewed',
        technical_specifications: `${vocabulary}technicalSpecifications`,
        components: { '@id': `${vocabulary}component`, '@container': '@set' },
        inspection_history: { '@id': `${vocabulary}inspection`, '@container': '@set' },
        defect_records: { '@id': `${vocabulary}defect`, '@container': '@set' },
        evidence: { '@id': `${vocabulary}evidence`, '@container': '@set' },
        maintenance_history: { '@id': `${vocabulary}maintenance`, '@container': '@set' },
        lifecycle_events: { '@id': `${vocabulary}lifecycleEvent`, '@container': '@set' },
        sustainability: `${vocabulary}sustainability`,
        digital_assets: { '@id': `${vocabulary}digitalAsset`, '@container': '@set' },
      },
    ],
    '@id': profileIdentifier,
    'schema:name': 'CellTrace 3D Battery Passport Profile',
    'schema:version': '1.0.0',
  };
}

export function buildPassports(profileTarId) {
  const initial = {
    '@context': requireTarId(profileTarId),
    '@type': 'BatteryPassport',
    battery: {
      id: batteryId,
      serialNumber: 'CT-DEMO-0001',
      manufacturer: 'CellTrace Demo Manufacturer',
      model: 'CT-LMT-36',
      manufacturingDate: '2026-01-15',
      manufacturingYear: 2026,
      category: 'LMT',
      simulated: true,
    },
    technical_specifications: {
      chemistry: 'Li-ion NMC',
      nominalVoltageV: 36,
      capacityAh: 15,
      energyWh: 540,
      cellCount: 40,
      configuration: '10S4P',
      weightKg: 3.5,
    },
    components: [
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `MOD-${String(index + 1).padStart(2, '0')}`,
        type: 'parallel-cell-group',
        position: index + 1,
        cellCount: 4,
        status: 'normal',
      })),
      { id: 'BMS-01', type: 'battery-management-system', status: 'normal' },
    ],
    inspection_history: [],
    defect_records: [],
    maintenance_history: [],
    lifecycle_events: [{ id: 'EVT-01', status: 'in-use', date: '2026-02-01' }],
    sustainability: { materials: ['lithium-ion cells', 'aluminium enclosure'] },
    digital_assets: [],
  };

  const updated = structuredClone(initial);
  updated.components.find(({ id }) => id === 'MOD-02').status = 'repaired';
  updated.inspection_history.push(
    { id: 'INSP-01', date: '2026-11-20', componentId: 'MOD-02', stateOfHealthPercent: 87,
      measuredPackVoltageV: 36.4, cycleCount: 245, result: 'service-required' },
    { id: 'INSP-02', date: '2026-11-22', componentId: 'MOD-02', stateOfHealthPercent: 87,
      measuredPackVoltageV: 36.5, cycleCount: 246, result: 'passed' },
  );
  updated.defect_records.push({
    id: 'DEF-01', inspectionId: 'INSP-01', componentId: 'MOD-02',
    description: 'Intermittent connector fault observed during simulated inspection.',
    status: 'resolved',
  });
  updated.maintenance_history.push({
    id: 'REP-01', date: '2026-11-21', componentId: 'MOD-02', defectId: 'DEF-01',
    serviceCenter: 'CellTrace Demo Service', description: 'Connector replaced in the demo scenario.',
  });
  updated.lifecycle_events.push(
    { id: 'EVT-02', status: 'under-inspection', date: '2026-11-20' },
    { id: 'EVT-03', status: 'repaired', date: '2026-11-21' },
  );
  return { initial, updated };
}
