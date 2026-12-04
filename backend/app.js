import express from 'express';
import { randomUUID } from 'node:crypto';
import { RegistryClient, requireTarId } from './registry/client.js';
import { batteryId as demoBatteryId, buildPassports } from './registry/fixtures.js';
import { passportResponse, savePassportSnapshot } from './passport-store.js';
import { withTransaction } from './db.js';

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

const number = (value, field, { required = false, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  if (value === undefined || value === null) {
    if (!required) return undefined;
    throw new HttpError(400, 'invalid_request', `${field} is required.`);
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new HttpError(400, 'invalid_request', `${field} must be a number between ${min} and ${max}.`);
  }
  return value;
};

function isoDate(value, field = 'date') {
  const date = text(value, field, { max: 10 });
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new HttpError(400, 'invalid_request', `${field} must be a real date in YYYY-MM-DD format.`);
  }
  return date;
}

function nextId(prefix, rows) {
  const next = rows.length + 1;
  return `${prefix}-${String(next).padStart(2, '0')}`;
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

export function createApp({ pool, registry, profileTarId, corsOrigin = process.env.CORS_ORIGIN }) {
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

  app.post('/api/v1/passports', async (req, res) => {
    const id = text(req.body?.batteryId ?? demoBatteryId, 'batteryId', { max: 80 });
    if (id !== demoBatteryId) throw new HttpError(400, 'unsupported_demo_battery', `This demo currently registers ${demoBatteryId}.`);
    const profileId = requireTarId(profileTarId);
    const { initial } = buildPassports(profileId);

    try {
      await pool.query(`
        INSERT INTO passports (battery_id, profile_tar_id, registration_status)
        VALUES ($1, $2, 'registering')
      `, [id, profileId]);
    } catch (error) {
      if (error.code === '23505') throw new HttpError(409, 'passport_exists', 'A passport record for this battery already exists. Read it or reconcile its registry status.');
      throw error;
    }

    let record;
    try {
      record = await registry.create(initial);
      const verification = await registry.verifyVersion(record, initial);
      await withTransaction(pool, async (client) => savePassportSnapshot(client, record, verification));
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

  app.get('/api/v1/passports/:batteryId', async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const result = await pool.query('SELECT * FROM passports WHERE battery_id = $1', [id]);
    if (!result.rowCount) throw new HttpError(404, 'passport_not_found', 'No CellTrace passport exists for that battery ID.');
    const row = result.rows[0];
    if (!row.passport_tar_id) {
      throw new HttpError(409, 'registry_reconciliation_required', `Passport registration is ${row.registration_status}; no confirmed TAR ID is available yet.`);
    }

    const current = await readRegistryPassport(registry, row.passport_tar_id);
    const verification = await verifyRegistryPassport(registry, current);
    await withTransaction(pool, async (client) => savePassportSnapshot(client, current, verification));
    const latest = await pool.query('SELECT * FROM passports WHERE battery_id = $1', [id]);
    res.json({ passport: passportResponse(latest.rows[0], true) });
  });

  app.get('/api/v1/passports/:batteryId/verification', async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const result = await pool.query('SELECT * FROM passports WHERE battery_id = $1', [id]);
    if (!result.rowCount) throw new HttpError(404, 'passport_not_found', 'No CellTrace passport exists for that battery ID.');
    const row = result.rows[0];
    if (!row.passport_tar_id) throw new HttpError(409, 'registry_reconciliation_required', `Passport registration is ${row.registration_status}; no confirmed TAR ID is available yet.`);
    const record = await readRegistryPassport(registry, row.passport_tar_id);
    const verification = await verifyRegistryPassport(registry, record);
    await withTransaction(pool, async (client) => savePassportSnapshot(client, record, verification));
    res.json({
      batteryId: id,
      passportTarId: record.id,
      version: record.version,
      checksum: verification.checksum,
      verified: true,
      verification: 'Registry API version and raw payload checksum match.',
    });
  });

  app.post('/api/v1/passports/:batteryId/inspections', async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const componentId = text(req.body?.componentId, 'componentId', { max: 80 });
    const date = isoDate(req.body?.date);
    const stateOfHealthPercent = number(req.body?.stateOfHealthPercent, 'stateOfHealthPercent', { min: 0, max: 100 });
    const measuredPackVoltageV = number(req.body?.measuredPackVoltageV, 'measuredPackVoltageV', { min: 0, max: 1000 });
    const cycleCount = number(req.body?.cycleCount, 'cycleCount', { min: 0, max: 1000000 });
    const inspectionResult = text(req.body?.result, 'result', { max: 80 });
    const defectDescription = text(req.body?.defectDescription, 'defectDescription', { required: false, max: 1000 });
    if (inspectionResult.toLowerCase() === 'passed' && defectDescription) {
      throw new HttpError(400, 'invalid_request', 'Choose Service required to record a new defect.');
    }

    const updatedRecord = await updatePassport(pool, registry, id, async (data) => {
      const component = data.components.find((item) => item.id === componentId);
      if (!component) throw new HttpError(404, 'component_not_found', `Component ${componentId} is not part of this passport.`);
      const inspection = {
        id: nextId('INSP', data.inspection_history), date, componentId,
        ...(stateOfHealthPercent === undefined ? {} : { stateOfHealthPercent }),
        ...(measuredPackVoltageV === undefined ? {} : { measuredPackVoltageV }),
        ...(cycleCount === undefined ? {} : { cycleCount }), result: inspectionResult,
      };
      data.inspection_history.push(inspection);
      data.lifecycle_events.push({ id: nextId('EVT', data.lifecycle_events), status: 'under-inspection', date });
      let defect;
      if (defectDescription) {
        defect = {
          id: nextId('DEF', data.defect_records), inspectionId: inspection.id, componentId,
          description: defectDescription, status: 'open',
        };
        data.defect_records.push(defect);
        component.status = 'needs-service';
      }
      return { inspection, defect };
    });
    res.status(201).json({ passport: updatedRecord.passport, inspection: updatedRecord.action.inspection,
      ...(updatedRecord.action.defect ? { defect: updatedRecord.action.defect } : {}) });
  });

  app.post('/api/v1/passports/:batteryId/repairs', async (req, res) => {
    const id = text(req.params.batteryId, 'batteryId', { max: 80 });
    const defectId = text(req.body?.defectId, 'defectId', { max: 80 });
    const date = isoDate(req.body?.date);
    const serviceCenter = text(req.body?.serviceCenter, 'serviceCenter', { max: 200 });
    const description = text(req.body?.description, 'description', { max: 1000 });

    const updatedRecord = await updatePassport(pool, registry, id, async (data) => {
      const defect = data.defect_records.find((item) => item.id === defectId);
      if (!defect) throw new HttpError(404, 'defect_not_found', `Defect ${defectId} is not part of this passport.`);
      if (defect.status === 'resolved') throw new HttpError(409, 'defect_already_resolved', 'This defect already has a completed repair.');
      const repair = {
        id: nextId('REP', data.maintenance_history), date, componentId: defect.componentId,
        defectId, serviceCenter, description,
      };
      data.maintenance_history.push(repair);
      defect.status = 'resolved';
      const component = data.components.find((item) => item.id === defect.componentId);
      const remainingDefect = data.defect_records.some((item) =>
        item.componentId === component.id && item.status === 'open');
      component.status = remainingDefect ? 'needs-service' : 'repaired';
      data.lifecycle_events.push({ id: nextId('EVT', data.lifecycle_events), status: 'repaired', date });
      return { repair, defect };
    });
    res.status(201).json({ passport: updatedRecord.passport, repair: updatedRecord.action.repair,
      defect: updatedRecord.action.defect });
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
      },
    });
  });
  return app;
}

async function updatePassport(pool, registry, battery, mutate) {
  return withTransaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [battery]);
    const local = await client.query('SELECT * FROM passports WHERE battery_id = $1 FOR UPDATE', [battery]);
    if (!local.rowCount) throw new HttpError(404, 'passport_not_found', 'Register the battery passport before adding service history.');
    if (!local.rows[0].passport_tar_id) {
      throw new HttpError(409, 'registry_reconciliation_required', 'Passport registration is not confirmed in the Registry.');
    }

    const current = await readRegistryPassport(registry, local.rows[0].passport_tar_id);
    await verifyRegistryPassport(registry, current);
    const data = structuredClone(current.data);
    const action = await mutate(data);
    let next;
    try {
      next = await registry.update(current.id, data);
    } catch {
      throw new HttpError(502, 'registry_write_uncertain', 'The Registry did not confirm the update. It may have created a new version; read the passport to reconcile before retrying.');
    }
    if (next.id !== current.id || next.version <= current.version) {
      throw new HttpError(502, 'registry_version_not_advanced', 'The Registry did not return a new version for this passport.');
    }
    requirePassportShape(next.data);
    const verification = await verifyRegistryPassport(registry, next, data);
    await savePassportSnapshot(client, next, verification);
    const saved = await client.query('SELECT * FROM passports WHERE battery_id = $1', [battery]);
    return { passport: passportResponse(saved.rows[0], true), action };
  });
}

async function readRegistryPassport(registry, id) {
  try {
    const record = await registry.get(id);
    requirePassportShape(record.data);
    return record;
  } catch (error) {
    console.error(`Registry passport read failed: ${error.message}`);
    throw new HttpError(502, 'registry_read_failed', 'CellTrace could not read the latest passport from the Registry.');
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
