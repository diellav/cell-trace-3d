import { RegistryClient, requireTarId } from '../backend/registry/client.js';
import { buildProfile, demoRootProfile } from '../backend/registry/fixtures.js';

const registry = new RegistryClient(process.env.DCAP_BASE_URL || 'http://127.0.0.1:6061');
const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(registry.baseUrl.hostname);
const composeRegistry = registry.baseUrl.hostname === 'registry-api' && registry.baseUrl.port === '8080';
if (!loopback && !composeRegistry) {
  throw new Error('Registry profile setup is for a loopback development Registry.');
}

let root;
if (process.env.DCAP_ROOT_TAR_ID) {
  const rootId = requireTarId(process.env.DCAP_ROOT_TAR_ID);
  root = await registry.get(rootId);
  if (root.id !== rootId) throw new Error('Configured Root Profile TAR ID changed during lookup.');
  await registry.verifyVersion(root, demoRootProfile);
} else {
  root = await registry.create(demoRootProfile);
  await registry.verifyVersion(root, demoRootProfile);
}
console.log(`DCAP_ROOT_TAR_ID=${root.id}`);

const expectedProfile = buildProfile(root.id);
let profile;
if (process.env.DCAP_PROFILE_TAR_ID) {
  const profileId = requireTarId(process.env.DCAP_PROFILE_TAR_ID);
  profile = await registry.get(profileId);
  if (profile.id !== profileId) throw new Error('Configured Battery Passport Profile TAR ID changed during lookup.');
  await registry.verifyVersion(profile, expectedProfile);
} else {
  profile = await registry.create(expectedProfile);
  await registry.verifyVersion(profile, expectedProfile);
}
console.log(`DCAP_PROFILE_TAR_ID=${profile.id}`);
