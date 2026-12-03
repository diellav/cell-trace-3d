import { isDeepStrictEqual } from 'node:util';
import { RegistryClient, requireTarId } from '../backend/registry/client.js';
import { buildPassports, buildProfile } from '../backend/registry/fixtures.js';

const previewId = 'urn:tar:eip155.31337:0000000000000000000000000000000000000000';

function requireMatchingRecord(record, expected) {
  if (!isDeepStrictEqual(record.data, expected)) {
    throw new Error(`TAR ${record.id} does not match the CellTrace demo payload.`);
  }
}

async function run(mode) {
  if (mode === 'preview') {
    console.log(JSON.stringify({ profile: buildProfile(previewId), ...buildPassports(previewId) }, null, 2));
    return;
  }
  if (mode !== 'run') {
    throw new Error('Use npm run validate for a payload preview or npm run registry:demo -- run for a registry exercise.');
  }

  const rootId = requireTarId(process.env.DCAP_ROOT_TAR_ID);
  const passportId = process.env.DCAP_PASSPORT_TAR_ID;
  const profileId = process.env.DCAP_PROFILE_TAR_ID;
  if (passportId && !profileId) {
    throw new Error('Set DCAP_PROFILE_TAR_ID when resuming an existing passport.');
  }
  for (const id of [profileId, passportId].filter(Boolean)) {
    requireTarId(id);
  }
  const registry = new RegistryClient(process.env.DCAP_BASE_URL || 'http://localhost:8080');
  const root = await registry.get(rootId);
  if (root.id !== rootId || !root.data['@context']) {
    throw new Error('Configured Root Profile TAR did not resolve to the expected JSON-LD record.');
  }
  console.log(`Read Root Profile TAR ${root.id}`);

  const profilePayload = buildProfile(root.id);
  const profile = profileId ? await registry.get(profileId) : await registry.create(profilePayload);
  console.log(`DCAP_PROFILE_TAR_ID=${profile.id}`);
  requireMatchingRecord(profile, profilePayload);
  await registry.verifyVersion(profile, profilePayload);

  const { initial, updated } = buildPassports(profile.id);
  const passport = passportId ? await registry.get(passportId) : await registry.create(initial);
  console.log(`DCAP_PASSPORT_TAR_ID=${passport.id}`);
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

try {
  await run(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
