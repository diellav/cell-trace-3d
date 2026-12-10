const collection = '/api/v1/passports';
const passportPath = (id) => `${collection}/${encodeURIComponent(id)}`;

async function request(path, body) {
  const writing = body !== undefined;
  let response;
  try {
    response = await fetch(path, {
      method: writing ? 'POST' : 'GET',
      headers: writing ? { 'Content-Type': 'application/json' } : undefined,
      body: writing ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(writing ? 180_000 : 130_000),
      cache: 'no-store',
    });
  } catch {
    throw Object.assign(new Error(writing
      ? 'The API did not confirm this change. Reload the passport before retrying.'
      : 'CellTrace API is unavailable. Check Docker and reload the passport.'), { uncertain: writing });
  }
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) {
    const error = value?.error;
    if (error?.code === 'issuer_sign_in_required') window.dispatchEvent(new Event('celltrace:issuer-session-expired'));
    throw Object.assign(new Error(error?.message || (writing
      ? 'The API did not confirm this change. Reload the passport before retrying.'
      : `The API returned HTTP ${response.status}. Check Docker and reload.`)), {
      code: error?.code,
      batteryId: error?.batteryId,
      status: response.status,
      uncertain: writing && (response.status >= 500 || !value),
    });
  }
  return value;
}

export const passportApi = {
  list: () => request(collection),
  archived: () => request(`${collection}/archived`),
  archive: (id) => request(`${passportPath(id)}/archive`, {}),
  restore: (id) => request(`${passportPath(id)}/restore`, {}),
  models: () => request('/api/v1/battery-models'),
  labelDraft: (labelText) => request('/api/v1/battery-models/label-draft', { labelText }),
  importModels: (csv, preview) => request('/api/v1/battery-models/import', { csv, preview }),
  read: (id) => request(passportPath(id)),
  register: (payload) => request(collection, payload),
  inspect: (id, payload) => request(`${passportPath(id)}/inspections`, payload),
  repair: (id, payload) => request(`${passportPath(id)}/repairs`, payload),
  correctDefect: (id, defectId, payload) => request(`${passportPath(id)}/defects/${encodeURIComponent(defectId)}/corrections`, payload),
  verify: (id) => request(`${passportPath(id)}/verification`),
  verifyVersion: (id, version) => request(`${passportPath(id)}/verification?version=${encodeURIComponent(version)}`),
  insights: (id) => request(`${passportPath(id)}/insights`, {}),
  inspectionDraft: (id, note) => request(`${passportPath(id)}/inspection-draft`, { note }),
};

export const readerApi = {
  list: () => request('/api/v1/read/passports'),
  read: (id) => request(`/api/v1/read/passports/${encodeURIComponent(id)}`),
  verify: (id) => request(`/api/v1/read/passports/${encodeURIComponent(id)}/verification`),
};

export const issuerSession = {
  read: () => request('/api/v1/session'),
  signIn: (credentials) => request('/api/v1/session', credentials),
  signOut: () => request('/api/v1/session/logout', {}),
};
