// First four bytes of Keccak-256("getChecksum(uint256)").
const getChecksumSelector = '0x4c9c2757';

export async function checkTarAnchor(record, checksum, rpcUrl, request = fetch) {
  const [, chainId, address] = /^urn:tar:eip155\.(\d+):(?:0x)?([a-f0-9]{40})$/iu.exec(record.id) ?? [];
  const contract = address && `0x${address}`;
  const proof = { chainId, contract };
  if (!rpcUrl) return { ...proof, status: 'not-configured' };
  if (!contract || !Number.isSafeInteger(record.version) || record.version < 1) return { ...proof, status: 'unavailable' };

  async function rpc(method, params) {
    const response = await request(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      redirect: 'error',
      signal: AbortSignal.timeout(4_000),
    });
    if (!response.ok) throw new Error('RPC request failed');
    const { result, error } = await response.json();
    if (error || typeof result !== 'string') throw new Error('Invalid RPC reply');
    return result;
  }

  try {
    if (BigInt(await rpc('eth_chainId', [])) !== BigInt(chainId)) return { ...proof, status: 'wrong-chain' };
    // The API numbers versions from one. Compellio's contract indexes them from zero.
    const index = record.version - 1;
    const data = getChecksumSelector + index.toString(16).padStart(64, '0');
    const anchored = await rpc('eth_call', [{ to: contract, data }, 'latest']);
    if (!/^0x[a-f0-9]{64}$/iu.test(anchored)) return { ...proof, status: 'unavailable' };
    return { ...proof, status: anchored.toLowerCase() === checksum.toLowerCase() ? 'matched' : 'mismatch', checksum: anchored };
  } catch {
    return { ...proof, status: 'unavailable' };
  }
}
