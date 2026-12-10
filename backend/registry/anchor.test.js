import assert from 'node:assert/strict';
import test from 'node:test';
import { checkTarAnchor } from './anchor.js';

const contract = `0x${'1'.repeat(40)}`;
const record = { id: `urn:tar:eip155.31337:${contract}`, version: 1 };
const checksum = `0x${'a'.repeat(64)}`;

test('checks the correct TAR contract and maps Registry version one to contract index zero', async () => {
  const calls = [];
  const proof = await checkTarAnchor(record, checksum, 'http://rpc.test', async (_url, options) => {
    const call = JSON.parse(options.body);
    calls.push(call);
    return { ok: true, json: async () => ({ result: call.method === 'eth_chainId' ? '0x7a69' : checksum }) };
  });
  assert.deepEqual(calls.map(({ method }) => method), ['eth_chainId', 'eth_call']);
  assert.deepEqual(calls[1].params, [{ to: contract, data: `0x4c9c2757${'0'.repeat(64)}` }, 'latest']);
  assert.deepEqual(proof, { chainId: '31337', contract, status: 'matched', checksum });
});

test('distinguishes an unavailable RPC, a wrong chain and a checksum mismatch', async () => {
  const rpc = (chain, check) => async (_url, { body }) => ({
    ok: true, json: async () => ({ result: JSON.parse(body).method === 'eth_chainId' ? chain : check }),
  });
  assert.equal((await checkTarAnchor(record, checksum)).status, 'not-configured');
  assert.equal((await checkTarAnchor(record, checksum, 'http://rpc.test', rpc('0x1'))).status, 'wrong-chain');
  assert.equal((await checkTarAnchor(record, checksum, 'http://rpc.test', rpc('0x7a69', '0x'))).status, 'unavailable');
  assert.equal((await checkTarAnchor(record, checksum, 'http://rpc.test', rpc('0x7a69', `0x${'b'.repeat(64)}`))).status, 'mismatch');
});
