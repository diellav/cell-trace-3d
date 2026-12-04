export const DEMO_ID = 'CT-BAT-001';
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
    throw Object.assign(new Error(error?.message || (writing
      ? 'The API did not confirm this change. Reload the passport before retrying.'
      : `The API returned HTTP ${response.status}. Check Docker and reload.`)), {
      code: error?.code,
      status: response.status,
      uncertain: writing && (response.status >= 500 || !value),
    });
  }
  return value;
}

export const passportApi = {
  read: (id) => request(passportPath(id)),
  register: (id) => request(collection, { batteryId: id }),
  inspect: (id, payload) => request(`${passportPath(id)}/inspections`, payload),
  repair: (id, payload) => request(`${passportPath(id)}/repairs`, payload),
  verify: (id) => request(`${passportPath(id)}/verification`),
};
