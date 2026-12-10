import express from 'express';
import { randomUUID } from 'node:crypto';
import { RegistryClient, requireTarId } from './registry/client.js';
import { checkTarAnchor } from './registry/anchor.js';
import { batteryId as demoBatteryId, buildPassports } from './registry/fixtures.js';
import { passportResponse, savePassportSnapshot } from './passport-store.js';
import { withTransaction } from './db.js';
import { publicPassportData, publicVersionDelta } from './public-passport.js';
import { buildUnitPassport } from './battery-catalog.js';
import { findModel, importModels, listModels } from './catalog-store.js';
import { mountIssuerSession } from './issuer-session.js';
import { isIntegerInRange, isIsoDate, isSupportedServiceDate, isOnOrAfterDate, isValidDefectDescription,
  isValidInspectionResult, isValidManufacturingYear } from './input-validation.js';
import { buildVersionDelta, generateInspectionDraft, generateLabelDraft, generatePassportInsights } from './ai-insights.js';

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const text = (value, field, { required = true, max = 240 } = {}) => {
  if (value === undefined || value === null || value === '') {
    if (!required) return undefined;
    throw new HttpError(400, 'invalid_request', `${field} is required.`);
  }
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) {
    throw new HttpError(400, 'invalid_request', `${field} must be a non-empty string of at most ${max} characters.`);
  }
  return value.trim();
};

const number = (value, field, { required = false, min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) => {
  if (value === undefined || value === null) {
    if (!required) return undefined;
    throw new HttpError(400, 'invalid_request', `${field} is required.`);
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !isIntegerInRange(value, min, max))) {
    throw new HttpError(400, 'invalid_request', `${field} must be ${integer ? 'an integer' : 'a number'} between ${min} and ${max}.`);
  }
  return value;
};

function isoDate(value, field = 'date') {
  const date = text(value, field, { max: 10 });
  if (!isIsoDate(date)) {
    throw new HttpError(400, 'invalid_request', `${field} must be a real date in YYYY-MM-DD format.`);
  }
  if (!isSupportedServiceDate(date)) throw new HttpError(400, 'invalid_request', `${field} must be from 1990 through today and cannot be in the future.`);
  return date;
}

function nextId(prefix, rows) {
  const next = rows.length + 1;
  return `${prefix}-${String(next).padStart(2, '0')}`;
}

function location(body, components) {
  const type = body.locationType ?? (body.componentId ? 'component' : 'unknown');
  if (!['component', 'area', 'pack', 'unknown'].includes(type)) {
    throw new HttpError(400, 'invalid_request', 'locationType must be component, area, pack, or unknown.');
  }
  const componentId = type === 'component' ? text(body.componentId, 'componentId', { max: 80 }) : undefined;
  if (componentId && !components.some((item) => item.id === componentId)) {
    throw new HttpError(404, 'component_not_found', `Component ${componentId} is not part of this passport.`);
  }
  const locationLabel = type === 'area' ? text(body.locationLabel, 'locationLabel', { max: 120 })
    : type === 'pack' ? text(body.locationLabel ?? 'Battery pack', 'locationLabel', { max: 120 }) : undefined;
  return { locationType: type, ...(componentId ? { componentId } : {}), ...(locationLabel ? { locationLabel } : {}) };
}

function evidenceItems(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10) throw new HttpError(400, 'invalid_request', 'evidence must be an array with at most 10 items.');
  return value.map((item, index) => {
    if (!item || !['note', 'reference'].includes(item.kind)) throw new HttpError(400, 'invalid_request', `evidence[${index}].kind must be note or reference.`);
    const description = text(item.description, `evidence[${index}].description`, { max: 500 });
    if (item.kind === 'note') return { kind: 'note', description };
    const uri = text(item.uri, `evidence[${index}].uri`, { max: 1000 });
    let parsed;
    try { parsed = new URL(uri); } catch { throw new HttpError(400, 'invalid_request', `evidence[${index}].uri must be an HTTP(S) URL.`); }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new HttpError(400, 'invalid_request', `evidence[${index}].uri must be an HTTP(S) URL.`);
    return { kind: 'reference', description, uri: parsed.toString() };
  });
}

function requirePassportShape(data) {
  if (!data || data['@type'] !== 'BatteryPassport' || data.battery?.id === undefined ||
      !Array.isArray(data.components) || !Array.isArray(data.inspection_history) ||
      !Array.isArray(data.defect_records) || !Array.isArray(data.maintenance_history) ||
      !Array.isArray(data.lifecycle_events)) {
    throw new HttpError(502, 'invalid_registry_payload', 'The Registry returned a passport with an unsupported payload shape.');
  }
  return data;
}

export function createApp({ pool, registry, profileTarId, chainRpcUrl = process.env.CELLTRACE_CHAIN_RPC_URL,
  corsOrigin = process.env.CORS_ORIGIN }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowed = new Set((corsOrigin ?? '').split(',').map((item) => item.trim()).filter(Boolean));
    if (origin && allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-Id');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(origin && allowed.has(origin) ? 204 : 403);
    next();
  });
  app.use(express.json({ limit: '256kb', strict: true }));
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.setHeader('X-Request-Id', req.requestId);
    next();
  });

  app.get('/health/live', (_req, res) => res.json({ status: 'ok' }));
  app.get('/health/ready', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ready', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'not_ready', database: 'unavailable' });
    }
  });

  const requireRole = mountIssuerSession(app, pool);
  const requireIssuer = requireRole('manufacturer');
  const requireStaff = requireRole('manufacturer', 'inspector');
  const requireReader = requireRole('reader');
  app.get('/api/v1/battery-models', requireStaff, async (_req, res) => res.json({ models: await listModels(pool) }));
  app.post('/api/v1/battery-models/import', requireIssuer, async (req, res) => {
    if (typeof req.body?.preview !== 'boolean') throw new HttpError(400, 'invalid_request', 'Specify whether to preview the import.');
    res.json({ models: await importModels(pool, req.body.csv, req.body.preview) });
  });
  app.post('/api/v1/battery-models/label-draft', requireIssuer, async (req, res) => {
    const labelText = text(req.body?.labelText, 'labelText', { max: 4000 });
    if (labelText.length < 8) throw new HttpError(400, 'invalid_request', 'Paste at least 8 characters from the battery label.');
    res.json(await generateLabelDraft(labelText, await listModels(pool)));
  });

  async function listPassports(_req, res, publicView = false, archived = false) {
    const { rows } = await pool.query(`
      SELECT p.battery_id, p.model_id, p.serial_number, p.registration_status, p.registry_version,
             m.data ->> 'model' AS model_name
      FROM passports p LEFT JOIN battery_models m ON m.id = p.model_id
      WHERE (p.archived_at IS NOT NULL) = $2::boolean
        AND (NOT $1::boolean OR p.registration_status = 'registered')
      ORDER BY p.created_at DESC, p.battery_id
    `, [publicView, archived]);
    res.json({ batteries: rows.map((row) => ({
      batteryId: row.battery_id, modelId: row.model_id, modelName: row.model_name, serialNumber: row.serial_number,
      status: row.registration_status, version: row.registry_version,
    })) });
  }
  app.get('/api/v1/passports', requireStaff, (req, res) => listPassports(req, res));
  app.get('/api/v1/passports/archived', requireIssuer, (req, res) => listPassports(req, res, false, true));
  app.get('/api/v1/read/passports', requireReader, (req, res) => listPassports(req, res, true));

  for (const action of ['archive', 'restore']) {
    app.post(`/api/v1/passports/:batteryId/${action}`, requireIssuer, async (req, res) => {
      const id = text(req.params.batteryId, 'batteryId', { max: 80 });
      const archive = action === 'archive';
      const { rows } = await pool.query(`
        UPDATE passports SET archived_at = CASE WHEN $2 THEN COALESCE(archived_at, now()) ELSE NULL END
        WHERE battery_id = $1 AND registration_status = 'registered'
        RETURNING battery_id, archived_at
      `, [id, archive]);
      if (!rows.length) throw new HttpError(404, 'passport_not_found', 'No registered passport exists for that battery.');
      res.json({ batteryId: rows[0].battery_id, archived: rows[0].archived_at !== null });
    });
  }

  app.post('/api/v1/passports', requireIssuer, async (req, res) => {
    const profileId = requireTarId(profileTarId);
    const body = req.body ?? {};
    const legacy = body.batteryId === demoBatteryId && body.modelId === undefined && body.serialNumber === undefined;
    if (body.batteryId !== undefined && !legacy) {
      throw new HttpError(400, 'invalid_request', 'CellTrace assigns the battery ID. Supply a model and serial number.');
    }
    const modelId = legacy ? 'CT-LMT-36-R1' : text(body.modelId, 'modelId', { max: 80 });
    const model = await findModel(pool, modelId);
    if (!model) throw new HttpError(400, 'unknown_model', 'Select a battery model from the catalog.');
    const serial = legacy ? 'CT-DEMO-0001' : text(body.serialNumber, 'serialNumber', { max: 80 });
    const manufacturingYear = legacy ? undefined : number(body.manufacturingYear, 'manufacturingYear', { required: true, min: 1990, max: new Date().getUTCFullYear(), integer: true });
    if (!legacy && !isValidManufacturingYear(manufacturingYear)) {
      throw new HttpError(400, 'invalid_request', 'manufacturingYear must be a whole year from 1990 through the current year.');
    }
    if (/[\u0000-\u001f\u007f]/u.test(serial)) {
      throw new HttpError(400, 'invalid_request', 'The serial number cannot contain control characters.');
    }
    const serialScope = `${model.manufacturer}:${model.model}`.toLowerCase();
    const id = legacy ? demoBatteryId : `CT-BAT-${randomUUID()}`;
    const initial = legacy ? buildPassports(profileId).initial : buildUnitPassport(profileId, id, model, serial, manufacturingYear);

    try {
      await pool.query(`
        INSERT INTO passports (battery_id, profile_tar_id, registration_status, model_id, serial_number, serial_scope, manufacturing_year)
        VALUES ($1, $2, 'registering', $3, $4, $5, $6)
      `, [id, profileId, modelId, serial, serialScope, manufacturingYear ?? null]);
    } catch (error) {
      if (error.code === '23505') {
        const { rows } = await pool.query(`
          SELECT battery_id, archived_at FROM passports WHERE serial_scope = $1 AND upper(serial_number) = upper($2)
        `, [serialScope, serial]);
        if (rows[0]?.archived_at) {
          throw new HttpError(409, 'passport_archived', 'This model and serial already have an archived passport. Restore it from the archived inventory.');
        }
        const conflict = new HttpError(409, 'passport_exists', 'This model and serial already have a passport. Open the existing record.');
        conflict.batteryId = rows[0]?.battery_id;
        throw conflict;
      }
      throw error;
    }

    let record;
    try {
      await withTransaction(pool, async (client) => {
        await lockRegistryWrites(client);
        record = await registry.create(initial);
        const verification = await registry.verifyVersion(record, initial);
        await savePassportSnapshot(client, record, verification);
      });
      const { rows } = await pool.query('SELECT * FROM passports WHERE battery_id = $1', [id]);
      return res.status(201).json({ passport: passportResponse(rows[0], true) });
    } catch (error) {
      await pool.query(`
        UPDATE passports SET registration_status = $2,
          passport_tar_id = COALESCE($3, passport_tar_id), registry_version = COALESCE($4, registry_version),
          updated_at = now() WHERE battery_id = $1
      `, [id, record ? 'sync_failed' : 'uncertain', record?.id ?? null, record?.version ?? null]).catch(() => {});
      throw new HttpError(502, record
        ? 'registry_sync_failed'
        : 'registry_write_uncertain', record
        ? 'The Registry created the passport, but CellTrace could not finish verifying or saving it. Read the registry status before retrying.'
        : 'The Registry did not confirm passport creation. The write may have completed; reconcile the Registry before retrying.');
    }
  });

  async function loadPassport(req, res, publicView) {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const result = await pool.query('SELECT * FROM passports WHERE battery_id = $1 AND archived_at IS NULL', [id]);
    if (!result.rowCount) throw new HttpError(404, 'passport_not_found', 'No CellTrace passport exists for that battery ID.');
    const row = result.rows[0];
    if (!row.passport_tar_id) {
      throw new HttpError(409, 'registry_reconciliation_required', `Passport registration is ${row.registration_status}; no confirmed TAR ID is available yet.`);
    }

    const current = await readRegistryPassport(registry, row.passport_tar_id, id);
    const verification = await verifyRegistryPassport(registry, current);
    await withTransaction(pool, async (client) => savePassportSnapshot(client, current, verification));
    const latest = await pool.query('SELECT * FROM passports WHERE battery_id = $1 AND archived_at IS NULL', [id]);
    if (!latest.rowCount) throw new HttpError(404, 'passport_not_found', 'No active passport exists for that battery.');
    const passport = passportResponse(latest.rows[0], true);
    if (publicView) {
      const { rows: [previous] } = await pool.query(`
        SELECT version, payload FROM passport_versions
        WHERE battery_id = $1 AND version < $2
        ORDER BY version DESC LIMIT 1
      `, [id, passport.registryVersion]);
      passport.delta = publicVersionDelta(passport.data, previous?.payload, passport.registryVersion, previous?.version ?? null);
      passport.data = publicPassportData(passport.data);
    }
    res.json({ passport });
  }

  app.get('/api/v1/passports/:batteryId', requireStaff, (req, res) => loadPassport(req, res, false));
  app.get('/api/v1/read/passports/:batteryId', (req, res) => loadPassport(req, res, true));

  app.post('/api/v1/passports/:batteryId/insights', requireStaff, async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const result = await pool.query('SELECT * FROM passports WHERE battery_id = $1 AND archived_at IS NULL', [id]);
    if (!result.rowCount) throw new HttpError(404, 'passport_not_found', 'No CellTrace passport exists for that battery ID.');
    const row = result.rows[0];
    if (!row.passport_tar_id) throw new HttpError(409, 'registry_reconciliation_required', 'Passport registration is not confirmed in the Registry.');
    const current = await readRegistryPassport(registry, row.passport_tar_id, id);
    const verification = await verifyRegistryPassport(registry, current);
    const previousResult = await pool.query(`
      SELECT version, payload FROM passport_versions
      WHERE battery_id = $1 AND version < $2 ORDER BY version DESC LIMIT 1
    `, [id, current.version]);
    const previous = previousResult.rows[0];
    const passport = { ...passportResponse({ ...row, registry_payload: current.data, registry_version: current.version,
      registry_checksum: verification.checksum }, true), passportTarId: current.id };
    const insights = await generatePassportInsights(passport);
    res.json({ ...insights, delta: buildVersionDelta(current.data, previous?.payload, current.version, previous?.version ?? null),
      generatedAt: new Date().toISOString() });
  });

  app.post('/api/v1/passports/:batteryId/inspection-draft', requireStaff, async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const note = text(req.body?.note, 'note', { max: 3000 });
    if (note.length < 12) throw new HttpError(400, 'invalid_request', 'Write at least 12 characters describing the inspection.');
    const result = await pool.query('SELECT * FROM passports WHERE battery_id = $1 AND archived_at IS NULL', [id]);
    if (!result.rowCount) throw new HttpError(404, 'passport_not_found', 'No CellTrace passport exists for that battery ID.');
    const row = result.rows[0];
    if (!row.passport_tar_id) throw new HttpError(409, 'registry_reconciliation_required', 'Passport registration is not confirmed in the Registry.');
    const current = await readRegistryPassport(registry, row.passport_tar_id, id);
    await verifyRegistryPassport(registry, current);
    const draft = await generateInspectionDraft(note, current.data);
    res.json({ ...draft, batteryId: id, passportVersion: current.version, generatedAt: new Date().toISOString() });
  });

  async function verifyPassport(req, res) {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const result = await pool.query('SELECT * FROM passports WHERE battery_id = $1 AND archived_at IS NULL', [id]);
    if (!result.rowCount) throw new HttpError(404, 'passport_not_found', 'No CellTrace passport exists for that battery ID.');
    const row = result.rows[0];
    if (!row.passport_tar_id) throw new HttpError(409, 'registry_reconciliation_required', `Passport registration is ${row.registration_status}; no confirmed TAR ID is available yet.`);
    const requestedVersion = req.query.version === undefined ? null : Number(req.query.version);
    if (requestedVersion !== null &&
        (typeof req.query.version !== 'string' || !/^\d+$/u.test(req.query.version)
          || !Number.isSafeInteger(requestedVersion) || requestedVersion < 1 || requestedVersion > row.registry_version)) {
      throw new HttpError(400, 'invalid_version', 'Choose an existing passport version.');
    }
    const record = await readRegistryPassport(registry, row.passport_tar_id, id, requestedVersion);
    const verification = await verifyRegistryPassport(registry, record);
    const anchor = await checkTarAnchor(record, verification.checksum, chainRpcUrl);
    if (requestedVersion === null) await withTransaction(pool, async (client) => savePassportSnapshot(client, record, verification));
    res.json({
      batteryId: id,
      passportTarId: record.id,
      version: record.version,
      checksum: verification.checksum,
      verified: true,
      anchor,
      summary: {
        inspections: record.data.inspection_history.length,
        repairs: record.data.maintenance_history.length,
        openDefects: record.data.defect_records.filter(({ status }) => status === 'open').length,
      },
      verification: 'Registry API version and raw payload checksum match.',
    });
  }
  app.get('/api/v1/passports/:batteryId/verification', requireStaff, verifyPassport);
  app.get('/api/v1/read/passports/:batteryId/verification', verifyPassport);

  app.post('/api/v1/passports/:batteryId/inspections', requireStaff, async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const date = isoDate(req.body?.date);
    const stateOfHealthPercent = number(req.body?.stateOfHealthPercent, 'stateOfHealthPercent', { min: 0, max: 100 });
    const measuredPackVoltageV = number(req.body?.measuredPackVoltageV, 'measuredPackVoltageV', { min: 0, max: 1000 });
    const cycleCount = number(req.body?.cycleCount, 'cycleCount', { min: 0, max: 1000000, integer: true });
    const inspectionResult = text(req.body?.result, 'result', { max: 80 });
    const defectDescription = text(req.body?.defectDescription, 'defectDescription', { required: false, max: 1000 });
    const evidence = evidenceItems(req.body?.evidence);
    if (!isValidInspectionResult(inspectionResult)) {
      throw new HttpError(400, 'invalid_request', 'result must be passed or service-required.');
    }
    if (!isValidDefectDescription(inspectionResult, defectDescription)) {
      throw new HttpError(400, 'invalid_request', 'Provide a defect description when service is required.');
    }
    if (inspectionResult.toLowerCase() === 'passed' && defectDescription) {
      throw new HttpError(400, 'invalid_request', 'Choose Service required to record a new defect.');
    }

    const updatedRecord = await updatePassport(pool, registry, id, async (data) => {
      const manufacturingYear = data.battery.manufacturingYear ?? Number(data.battery.manufacturingDate?.slice(0, 4));
      if (manufacturingYear && Number(date.slice(0, 4)) < manufacturingYear) {
        throw new HttpError(400, 'invalid_request', 'Inspection date cannot be before the battery manufacturing year.');
      }
      const located = location(req.body ?? {}, data.components);
      const component = located.componentId ? data.components.find((item) => item.id === located.componentId) : undefined;
      const inspection = {
        id: nextId('INSP', data.inspection_history), date, ...located, evidence, recordedBy: req.user.username,
        ...(stateOfHealthPercent === undefined ? {} : { stateOfHealthPercent }),
        ...(measuredPackVoltageV === undefined ? {} : { measuredPackVoltageV }),
        ...(cycleCount === undefined ? {} : { cycleCount }), result: inspectionResult,
      };
      data.inspection_history.push(inspection);
      data.lifecycle_events.push({ id: nextId('EVT', data.lifecycle_events), status: 'under-inspection', date });
      let defect;
      if (defectDescription) {
        defect = {
          id: nextId('DEF', data.defect_records), inspectionId: inspection.id, ...located,
          description: defectDescription, status: 'open', evidence,
        };
        data.defect_records.push(defect);
        if (component) component.status = 'needs-service';
      }
      return { inspection, defect };
    });
    res.status(201).json({ passport: updatedRecord.passport, inspection: updatedRecord.action.inspection,
      ...(updatedRecord.action.defect ? { defect: updatedRecord.action.defect } : {}) });
  });

  app.post('/api/v1/passports/:batteryId/repairs', requireStaff, async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const defectId = text(req.body?.defectId, 'defectId', { max: 80 });
    const date = isoDate(req.body?.date);
    const serviceCenter = text(req.body?.serviceCenter, 'serviceCenter', { max: 200 });
    const description = text(req.body?.description, 'description', { max: 1000 });
    const evidence = evidenceItems(req.body?.evidence);

    const updatedRecord = await updatePassport(pool, registry, id, async (data) => {
      const defect = data.defect_records.find((item) => item.id === defectId);
      if (!defect) throw new HttpError(404, 'defect_not_found', `Defect ${defectId} is not part of this passport.`);
      if (defect.status !== 'open') throw new HttpError(409, 'defect_not_open', 'Only open defects can be repaired.');
      const originatingInspection = data.inspection_history.find((item) => item.id === defect.inspectionId);
      if (originatingInspection?.date && !isOnOrAfterDate(date, originatingInspection.date)) {
        throw new HttpError(400, 'invalid_request', 'Repair date cannot be before the defect inspection date.');
      }
      const repair = {
        id: nextId('REP', data.maintenance_history), date, ...(defect.componentId ? { componentId: defect.componentId } : {}),
        locationType: defect.locationType ?? 'component', ...(defect.locationLabel ? { locationLabel: defect.locationLabel } : {}),
        evidence, defectId, serviceCenter, description, recordedBy: req.user.username,
      };
      data.maintenance_history.push(repair);
      defect.status = 'resolved';
      const component = data.components.find((item) => item.id === defect.componentId);
      if (component) {
        const remainingDefect = data.defect_records.some((item) => item.componentId === component.id && item.status === 'open');
        component.status = remainingDefect ? 'needs-service' : 'repaired';
      }
      data.lifecycle_events.push({ id: nextId('EVT', data.lifecycle_events), status: 'repaired', date });
      return { repair, defect };
    });
    res.status(201).json({ passport: updatedRecord.passport, repair: updatedRecord.action.repair,
      defect: updatedRecord.action.defect });
  });

  app.post('/api/v1/passports/:batteryId/defects/:defectId/corrections', requireStaff, async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const defectId = text(req.params.defectId, 'defectId', { max: 80 });
    const reason = text(req.body?.reason, 'reason', { max: 500 });
    if (reason.length < 5) throw new HttpError(400, 'invalid_request', 'reason must be at least 5 characters.');
    const date = new Date().toISOString();
    const updatedRecord = await updatePassport(pool, registry, id, async (data) => {
      const defect = data.defect_records.find((item) => item.id === defectId);
      if (!defect) throw new HttpError(404, 'defect_not_found', `Defect ${defectId} is not part of this passport.`);
      if (defect.status !== 'open') throw new HttpError(409, 'defect_not_correctable', 'Only open defects without a repair can be corrected.');
      if (data.maintenance_history.some((item) => item.defectId === defectId)) throw new HttpError(409, 'defect_has_repair', 'This defect has a repair record and cannot be corrected.');
      defect.status = 'entered-in-error';
      defect.correction = { reason, correctedBy: req.user.username, date };
      const component = data.components.find((item) => item.id === defect.componentId);
      if (component && !data.defect_records.some((item) => item.componentId === component.id && item.status === 'open')) {
        component.status = data.maintenance_history.some((item) => item.componentId === component.id) ? 'repaired' : 'normal';
      }
      data.lifecycle_events.push({ id: nextId('EVT', data.lifecycle_events), status: 'record-corrected', date: date.slice(0, 10) });
      return { defect };
    });
    res.json({ passport: updatedRecord.passport, defect: updatedRecord.action.defect });
  });

  app.use((req, _res, next) => next(new HttpError(404, 'route_not_found', `No route for ${req.method} ${req.path}.`)));
  app.use((error, req, res, _next) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(`[${req.requestId ?? 'unknown'}] ${error.message}`);
    res.status(status).json({
      error: {
        code: error.code ?? 'internal_error',
        message: status >= 500 && !(error instanceof HttpError) ? 'An unexpected server error occurred.' : error.message,
        requestId: req.requestId,
        ...(error.batteryId ? { batteryId: error.batteryId } : {}),
      },
    });
  });
  return app;
}

async function updatePassport(pool, registry, battery, mutate) {
  return withTransaction(pool, async (client) => {
    await lockRegistryWrites(client);
    const local = await client.query('SELECT * FROM passports WHERE battery_id = $1 AND archived_at IS NULL FOR UPDATE', [battery]);
    if (!local.rowCount) throw new HttpError(404, 'passport_not_found', 'Register the battery passport before adding service history.');
    if (!local.rows[0].passport_tar_id) {
      throw new HttpError(409, 'registry_reconciliation_required', 'Passport registration is not confirmed in the Registry.');
    }

    const current = await readRegistryPassport(registry, local.rows[0].passport_tar_id, battery);
    await verifyRegistryPassport(registry, current);
    const data = structuredClone(current.data);
    const action = await mutate(data);
    let next;
    let verification;
    try {
      next = await registry.update(current.id, data);
      if (next.id !== current.id || next.version <= current.version) {
        throw new Error('The Registry response did not advance the same TAR version.');
      }
      requirePassportShape(next.data);
      verification = await verifyRegistryPassport(registry, next, data);
    } catch (writeError) {
      console.error(`Registry update response was not confirmed: ${writeError.message}`);
      const confirmed = await confirmRegistryWrite(registry, current, data);
      if (!confirmed) {
        throw new HttpError(502, 'registry_write_uncertain', 'CellTrace could not confirm whether the Registry saved this event. Reload the passport to reconcile before retrying.');
      }
      next = confirmed.record;
      verification = confirmed.verification;
    }
    await savePassportSnapshot(client, next, verification);
    const saved = await client.query('SELECT * FROM passports WHERE battery_id = $1', [battery]);
    return { passport: passportResponse(saved.rows[0], true), action };
  });
}

async function confirmRegistryWrite(registry, current, expectedData) {
  try {
    const record = await registry.get(current.id);
    if (record.id !== current.id || record.version <= current.version) return null;
    requirePassportShape(record.data);
    const verification = await verifyRegistryPassport(registry, record, expectedData);
    return { record, verification };
  } catch (error) {
    console.error(`Registry update readback could not confirm the write: ${error.message}`);
    return null;
  }
}

async function lockRegistryWrites(client) {
  // The local Compellio registry shares its storage index and Anvil signer across units.
  await client.query("SELECT pg_advisory_xact_lock(hashtext('celltrace-registry-writes'))");
}

async function readRegistryPassport(registry, id, batteryId, version = null) {
  try {
    const record = version === null ? await registry.get(id) : await registry.getVersion(id, version);
    requirePassportShape(record.data);
    if (record.id !== id || record.data.battery.id !== batteryId || (version !== null && record.version !== version)) {
      throw new Error('The Registry returned a different passport identity.');
    }
    return record;
  } catch (error) {
    console.error(`Registry passport read failed: ${error.message}`);
    throw new HttpError(502, 'registry_read_failed', 'CellTrace could not read the requested passport version from the Registry.');
  }
}

async function verifyRegistryPassport(registry, record, expected = record.data) {
  try {
    return await registry.verifyVersion(record, expected);
  } catch (error) {
    console.error(`Registry version verification failed: ${error.message}`);
    throw new HttpError(502, 'registry_verification_failed', 'The Registry version or raw-payload checksum did not verify.');
  }
}
