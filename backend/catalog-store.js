import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'csv-parse/sync';
import { batteryModels, pilotManufacturer } from './battery-catalog.js';
import { withTransaction } from './db.js';
import { isVoltageCompatible } from './input-validation.js';

const fields = ['model', 'revision', 'deviceType', 'chemistry', 'nominalVoltageV', 'capacityAh',
  'seriesGroups', 'cellsPerGroup', 'cellFormat', 'cellXmm', 'cellYmm', 'cellZmm',
  'packLengthMm', 'packWidthMm', 'packHeightMm', 'source'];
const legacyFields = fields.slice(0, 8).concat(fields.slice(-1));
const deviceTypes = new Map(['Electric bicycle', 'Electric scooter', 'Cargo bicycle', 'Mobility scooter',
  'Utility cart', 'Other light electric vehicle'].map((value) => [value.toLowerCase(), value]));
const chemistries = new Map(['Li-ion NMC', 'Li-ion NCA', 'LiFePO4 LFP', 'Li-ion LTO', 'Lead-acid']
  .map((value) => [value.toLowerCase(), value]));
const cellFormats = new Map(['Cylindrical', 'Prismatic', 'Pouch'].map((value) => [value.toLowerCase(), value.toLowerCase()]));
const key = (value) => value.toUpperCase();

function invalid(message, status = 400) {
  throw Object.assign(new Error(message), { status, code: 'catalog_import_invalid' });
}

export async function seedCatalog(pool) {
  for (const model of batteryModels) {
    await pool.query(`INSERT INTO battery_models (id, model_key, revision_key, data)
      VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    [model.id, key(model.model), key(model.revision), model]);
  }
}

export async function listModels(pool, includeArchived = false) {
  const { rows } = await pool.query(
    'SELECT data FROM battery_models WHERE archived_at IS NULL OR $1::boolean ORDER BY model_key, revision_key',
    [includeArchived],
  );
  return rows.map(({ data }) => data);
}

export async function findModel(pool, id) {
  const { rows: [row] } = await pool.query('SELECT data FROM battery_models WHERE id = $1 AND archived_at IS NULL', [id]);
  return row?.data;
}

export function parseCatalogRows(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 48_000) invalid('Choose a CSV file of at most 48 KB.');
  let csv;
  try {
    csv = parse(source, { bom: true, skip_empty_lines: true, trim: true });
  } catch {
    invalid('Invalid CSV. Use the template with a comma separator and consistent columns.');
  }
  const [header, ...rows] = csv;
  const legacyTemplate = isDeepStrictEqual(header, legacyFields);
  if (!legacyTemplate && !isDeepStrictEqual(header, fields)) invalid('Use the columns from the CSV template in the same order.');
  if (!rows.length || rows.length > 100) invalid('The file must contain between 1 and 100 models.');
  const seen = new Set();
  return rows.map((values, index) => {
    const row = index + 2;
    if (values.length !== (legacyTemplate ? legacyFields.length : fields.length)) {
      invalid(`Row ${row}: the number of values must match the CSV template columns.`);
    }
    const [model, revision, deviceType, chemistry, voltage, capacity, groups, cells, cellFormat,
      cellX, cellY, cellZ, packLength, packWidth, packHeight, reference] = legacyTemplate
      ? [...values.slice(0, 8), '', '', '', '', '', '', '', values[8]] : values;
    if (![model, revision, deviceType, chemistry].every((value) => value && value.length <= 80) ||
        !reference || reference.length > 300) {
      invalid(`Row ${row}: model, revision, device type, chemistry and source are required.`);
    }
    if (/[\u0000-\u001f\u007f]/u.test([model, revision, deviceType, chemistry, reference].join(''))) {
      invalid(`Row ${row}: fields cannot contain control characters.`);
    }
    const modelIdentity = JSON.stringify([key(model), key(revision)]);
    if (seen.has(modelIdentity)) invalid(`Row ${row}: duplicate model and revision in this CSV.`);
    seen.add(modelIdentity);
    const normalizedDeviceType = deviceTypes.get(deviceType.toLowerCase());
    const normalizedChemistry = chemistries.get(chemistry.toLowerCase());
    if (!normalizedDeviceType) invalid(`Row ${row}: choose a supported light-mobility device type.`);
    if (!normalizedChemistry) invalid(`Row ${row}: choose a supported battery chemistry.`);
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/u.test(voltage) || !/^(?:\d+(?:\.\d+)?|\.\d+)$/u.test(capacity)) {
      invalid(`Row ${row}: voltage and capacity must use positive decimal numbers.`);
    }
    const nominalVoltageV = Number(voltage);
    const capacityAh = Number(capacity);
    if (![nominalVoltageV, capacityAh].every((value) => value > 0 && value <= 1000)) {
      invalid(`Row ${row}: voltage and capacity must be numbers between 0 and 1000, excluding zero.`);
    }
    const seriesGroups = Number(groups);
    const cellsPerGroup = Number(cells);
    const hasLayout = groups !== '' || cells !== '';
    if (hasLayout && (!/^\d+$/u.test(groups) || !/^\d+$/u.test(cells) || !Number.isInteger(seriesGroups) || !Number.isInteger(cellsPerGroup) ||
        seriesGroups < 1 || seriesGroups > 60 || cellsPerGroup < 1 || cellsPerGroup > 24)) {
      invalid(`Row ${row}: provide both layout counts (1–60 series groups, 1–24 cells per group) or leave both blank.`);
    }
    if (hasLayout && !isVoltageCompatible(normalizedChemistry, nominalVoltageV, seriesGroups)) {
      invalid(`Row ${row}: nominal voltage does not match the selected chemistry and series-group count.`);
    }
    const cellDimensionTexts = [cellX, cellY, cellZ];
    const hasCellGeometry = Boolean(cellFormat) || cellDimensionTexts.some((value) => value !== '');
    let physicalGeometry;
    if (hasCellGeometry) {
      const normalizedCellFormat = cellFormats.get(cellFormat.toLowerCase());
      if (!normalizedCellFormat || !cellDimensionTexts.every((value) => /^(?:\d+(?:\.\d+)?|\.\d+)$/u.test(value))) {
        invalid(`Row ${row}: choose a cell format and provide all three cell dimensions in millimetres.`);
      }
      const cellDimensionsMm = cellDimensionTexts.map(Number);
      if (cellDimensionsMm.some((value) => value < 1 || value > 500)) {
        invalid(`Row ${row}: cell dimensions must be between 1 and 500 mm.`);
      }
      if (normalizedCellFormat === 'cylindrical' && Math.abs(cellDimensionsMm[0] - cellDimensionsMm[2]) > 1) {
        invalid(`Row ${row}: cylindrical cell X and Z dimensions must match within 1 mm.`);
      }
      physicalGeometry = { cellFormat: normalizedCellFormat, cellDimensionsMm };
    }
    const packDimensionTexts = [packLength, packWidth, packHeight];
    const hasPackGeometry = packDimensionTexts.some((value) => value !== '');
    if (hasPackGeometry) {
      if (!packDimensionTexts.every((value) => /^(?:\d+(?:\.\d+)?|\.\d+)$/u.test(value))) {
        invalid(`Row ${row}: provide all three pack dimensions in millimetres.`);
      }
      const [lengthMm, widthMm, heightMm] = packDimensionTexts.map(Number);
      if ([lengthMm, widthMm, heightMm].some((value) => value < 20 || value > 3000)) {
        invalid(`Row ${row}: pack dimensions must be between 20 and 3000 mm.`);
      }
      physicalGeometry = { ...physicalGeometry, packDimensionsMm: { length: lengthMm, width: widthMm, height: heightMm } };
    }
    return { row, data: {
      manufacturer: pilotManufacturer, model, revision, deviceType: normalizedDeviceType, category: 'LMT', source: reference,
      ...(physicalGeometry ? { geometry: physicalGeometry } : {}),
      specifications: {
        chemistry: normalizedChemistry, nominalVoltageV, capacityAh, energyWh: Math.round(nominalVoltageV * capacityAh * 100) / 100,
        ...(hasLayout ? { cellCount: seriesGroups * cellsPerGroup, configuration: `${seriesGroups}S${cellsPerGroup}P` } : {}),
      },
      layout: hasLayout ? { groups: seriesGroups, cellsPerGroup } : null,
    } };
  });
}

export async function importModels(pool, source, preview) {
  const rows = parseCatalogRows(source);
  return withTransaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('celltrace-catalog-import'))");
    const existing = new Map((await listModels(client, true)).map(({ id, ...data }) =>
      [JSON.stringify([key(data.model), key(data.revision)]), data]));
    const summary = [];
    for (const { row, data } of rows) {
      const modelKey = key(data.model);
      const revisionKey = key(data.revision);
      const identity = JSON.stringify([modelKey, revisionKey]);
      const previous = existing.get(identity);
      if (previous && !isDeepStrictEqual(previous, data)) {
        invalid(`Row ${row}: ${data.model} ${data.revision} already has different catalog data. Use a new revision.`, 409);
      }
      if (!previous) {
        if (!preview) {
          const id = randomUUID();
          await client.query('INSERT INTO battery_models (id, model_key, revision_key, data) VALUES ($1, $2, $3, $4)',
            [id, modelKey, revisionKey, { id, ...data }]);
        }
        existing.set(identity, data);
      }
      summary.push({ model: data.model, revision: data.revision, layout: Boolean(data.layout),
        geometry: Boolean(data.geometry), status: previous ? 'existing' : 'new' });
    }
    return summary;
  });
}
