import { isDeepStrictEqual } from 'node:util';
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { RegistryClient, requireTarId } from '../backend/registry/client.js';
import { buildPassports, buildProfile, demoRootProfile } from '../backend/registry/fixtures.js';

const previewId = 'urn:tar:eip155.31337:0000000000000000000000000000000000000000';

async function waitForLocalRegistry(baseUrl) {
  const swagger = new URL('swagger/index.html', baseUrl);
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(swagger, { signal: AbortSignal.timeout(2_000), redirect: 'error' });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // Docker can publish the port before the registry begins serving HTTP.
    }
    await delay(500);
  }
  throw new Error(`Registry did not become ready at ${swagger}. Check docker compose ps and registry-api logs.`);
}

function requireMatchingRecord(record, expected) {
  if (!isDeepStrictEqual(record.data, expected)) {
    throw new Error(`TAR ${record.id} does not match the CellTrace demo payload.`);
  }
}

async function exercise(registry, ids, remember) {
  const { rootId, passportId, profileId } = ids;
  if (passportId && !profileId) {
    throw new Error('Set DCAP_PROFILE_TAR_ID when resuming an existing passport.');
  }
  if (profileId && !rootId) {
    throw new Error('Set DCAP_ROOT_TAR_ID when resuming an existing profile.');
  }
  const root = rootId ? await registry.get(rootId) : await registry.create(demoRootProfile);
  console.log(`DCAP_ROOT_TAR_ID=${root.id}`);
  await remember('rootId', root.id);
  if (rootId && root.id !== rootId) throw new Error('Configured Root Profile TAR ID changed during lookup.');
  requireMatchingRecord(root, demoRootProfile);
  await registry.verifyVersion(root, demoRootProfile);

  const profilePayload = buildProfile(root.id);
  const profile = profileId ? await registry.get(profileId) : await registry.create(profilePayload);
  console.log(`DCAP_PROFILE_TAR_ID=${profile.id}`);
  await remember('profileId', profile.id);
  requireMatchingRecord(profile, profilePayload);
  await registry.verifyVersion(profile, profilePayload);

  const { initial, updated } = buildPassports(profile.id);
  const passport = passportId ? await registry.get(passportId) : await registry.create(initial);
  console.log(`DCAP_PASSPORT_TAR_ID=${passport.id}`);
  await remember('passportId', passport.id);
  const firstVersion = await registry.verifyVersion({ id: passport.id, version: 1 }, initial);

  let revised = passport;
  if (passport.version === 1) {
    revised = await registry.update(passport.id, updated);
  }
  if (revised.id !== passport.id || revised.version !== 2) {
    throw new Error('Expected version 2 on the same demo TAR. Check registry history before retrying.');
  }
  const latest = await registry.get(passport.id);
  if (latest.version !== revised.version || latest.id !== revised.id) {
    throw new Error('Latest registry record differs from the expected updated TAR version.');
  }
  requireMatchingRecord(latest, updated);
  const secondVersion = await registry.verifyVersion(latest, updated);
  console.log(JSON.stringify({ profileTarId: profile.id, firstVersion, secondVersion }, null, 2));
}

async function run(mode) {
  if (mode === 'preview') {
    console.log(JSON.stringify({ profile: buildProfile(previewId), ...buildPassports(previewId) }, null, 2));
    return;
  }
  if (!['run', 'bootstrap'].includes(mode)) {
    throw new Error('Use npm run registry:demo -- run or npm run registry:demo -- bootstrap.');
  }

  const registry = new RegistryClient(process.env.DCAP_BASE_URL || 'http://127.0.0.1:6061');
  const ids = {
    rootId: process.env.DCAP_ROOT_TAR_ID,
    profileId: process.env.DCAP_PROFILE_TAR_ID,
    passportId: process.env.DCAP_PASSPORT_TAR_ID,
  };
  if (mode === 'run') {
    requireTarId(ids.rootId);
    await exercise(registry, ids, async () => {});
    return;
  }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(registry.baseUrl.hostname)) {
    throw new Error('Bootstrap is for a loopback development registry.');
  }
  if (Object.values(ids).some(Boolean)) {
    throw new Error('Leave TAR IDs blank for bootstrap, or use run with the configured IDs.');
  }

  const directory = '.celltrace';
  const statePath = join(directory, 'registry.json');
  const lockPath = join(directory, 'registry.lock');
  await mkdir(directory, { recursive: true });
  const lock = await open(lockPath, 'wx');
  try {
    let state = { registryUrl: registry.baseUrl.href };
    try {
      state = JSON.parse(await readFile(statePath, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (state.registryUrl !== registry.baseUrl.href) {
      throw new Error('The saved demo IDs belong to a different registry URL.');
    }
    await waitForLocalRegistry(registry.baseUrl);
    await exercise(registry, state, async (key, id) => {
      state[key] = id;
      await writeFile(`${statePath}.tmp`, JSON.stringify(state, null, 2) + '\n');
      await rename(`${statePath}.tmp`, statePath);
    });
  } finally {
    await lock.close();
    await rm(lockPath);
  }
}

try {
  await run(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
