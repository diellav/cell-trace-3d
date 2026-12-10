import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export function requireTarId(value) {
  if (!/^urn:tar:eip155\.\d+:(?:0x)?[a-f0-9]{40}$/i.test(value ?? '')) {
    throw new Error('Expected an EIP-155 TAR ID.');
  }
  return value;
}

export class RegistryClient {
  constructor(baseUrl) {
    this.baseUrl = new URL(baseUrl);
    if (!['http:', 'https:'].includes(this.baseUrl.protocol) ||
        this.baseUrl.username || this.baseUrl.password ||
        this.baseUrl.search || this.baseUrl.hash) {
      throw new Error('DCAP_BASE_URL must be an HTTP(S) URL without credentials, query or fragment.');
    }
    this.baseUrl.pathname = this.baseUrl.pathname.replace(/\/?$/, '/');
  }

  async request(method, path, payload) {
    let response;
    try {
      response = await fetch(new URL(path, this.baseUrl), {
        method,
        headers: payload === undefined ? {} : { 'Content-Type': 'application/json' },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      throw new Error(`Registry ${method} ${path} failed (${error.cause?.code ?? error.name}). Check the registry and RPC. Reconcile any outstanding write before retrying.`, { cause: error });
    }
    if (!response.ok) {
      throw new Error(`Registry ${method} ${path} returned HTTP ${response.status}.`);
    }
    if (path.includes('/version/raw/')) {
      return response.headers.get('content-type')?.includes('application/json')
        ? response.json()
        : response.text();
    }
    const record = await response.json();
    requireTarId(record.id);
    if (!Number.isSafeInteger(record.version) || record.version < 1 || !record.data) {
      throw new Error(`Registry ${method} ${path} returned an invalid TAR record.`);
    }
    return record;
  }

  create(payload) {
    return this.request('POST', 'api/v1/TAR', payload);
  }

  get(id) {
    return this.request('GET', `api/v1/TAR/${encodeURIComponent(requireTarId(id))}`);
  }

  update(id, payload) {
    return this.request('PUT', `api/v1/TAR/${encodeURIComponent(requireTarId(id))}`, payload);
  }

  getVersion(id, version) {
    return this.request('GET', `api/v1/TAR/version/${encodeURIComponent(`${requireTarId(id)}:${version}`)}`);
  }

  async verifyVersion(record, expectedData) {
    const versionId = encodeURIComponent(`${requireTarId(record.id)}:${record.version}`);
    const version = await this.getVersion(record.id, record.version);
    const raw = await this.request('GET', `api/v1/TAR/version/raw/${versionId}`);
    if (typeof raw !== 'string') {
      throw new Error('Registry raw version did not contain the original JSON text.');
    }
    const checksum = '0x' + createHash('sha256').update(raw).digest('hex');
    if (version.id !== record.id || version.version !== record.version ||
        checksum !== version.checksum?.toLowerCase() ||
        !isDeepStrictEqual(version.data, expectedData) ||
        !isDeepStrictEqual(JSON.parse(raw), expectedData)) {
      throw new Error(`Registry payload or checksum mismatch for ${record.id} version ${record.version}.`);
    }
    return { id: version.id, version: version.version, checksum };
  }
}
