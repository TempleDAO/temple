import { createPublicClient } from 'viem';
import { mainnet } from 'viem/chains';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rpcTransport } from './transport';

const FIRST = 'https://first.test';
const SECOND = 'https://second.test';

type Call = { id: number; method: string };
type Answer = (call: Call) => object;

const ok: Answer = () => ({ result: '0x1' });

/** Answers each URL's batches, and records the methods in every one. */
function stubRpcs(answers: Record<string, Answer | 'down'>) {
  const batches: { url: string; methods: string[] }[] = [];
  vi.stubGlobal('fetch', async (input: string | Request, init: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input).origin;
    const calls = JSON.parse(init.body as string) as Call[];
    batches.push({ url, methods: calls.map((c) => c.method) });
    const answer = answers[url];
    if (answer === 'down') return new Response('', { status: 503 });
    return Response.json(
      calls.map((c) => ({ jsonrpc: '2.0', id: c.id, ...answer(c) }))
    );
  });
  return batches;
}

const clientFor = (
  rpcs: Parameters<typeof rpcTransport>[0]['rpcs'],
  options?: { rank: boolean }
) =>
  createPublicClient({
    chain: mainnet,
    transport: rpcTransport({ rpcs }, options),
  });

const ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('rpcTransport', () => {
  it('sends requests made together as one batch', async () => {
    const batches = stubRpcs({ [FIRST]: ok });
    const client = clientFor([{ url: FIRST }]);
    await Promise.all([
      client.getChainId(),
      client.getBalance({ address: ADDRESS }),
    ]);
    expect(batches).toEqual([
      { url: FIRST, methods: ['eth_chainId', 'eth_getBalance'] },
    ]);
  });

  it('splits a batch that is over the limit of the RPC', async () => {
    const batches = stubRpcs({ [FIRST]: ok });
    const client = clientFor([{ url: FIRST, maxBatch: 3 }]);
    await Promise.all(
      Array.from({ length: 7 }, (_, i) =>
        client.getBalance({ address: ADDRESS, blockNumber: BigInt(i) })
      )
    );
    expect(batches.map((b) => b.methods.length)).toEqual([3, 3, 1]);
  });

  it('asks the next RPC when one is down', async () => {
    const batches = stubRpcs({ [FIRST]: 'down', [SECOND]: ok });
    const client = clientFor([{ url: FIRST }, { url: SECOND }]);
    expect(await client.getChainId()).toBe(1);
    expect(batches.map((b) => b.url)).toEqual([FIRST, SECOND]);
  });

  it('takes a revert as the answer', async () => {
    const batches = stubRpcs({
      [FIRST]: () => ({
        error: { code: 3, message: 'execution reverted', data: '0x' },
      }),
      [SECOND]: ok,
    });
    const client = clientFor([{ url: FIRST }, { url: SECOND }]);
    await expect(client.call({ to: ADDRESS })).rejects.toThrow('reverted');
    expect(batches.map((b) => b.url)).toEqual([FIRST]);
  });

  it('prefers the RPC that answers the pings', async () => {
    const batches = stubRpcs({ [FIRST]: 'down', [SECOND]: ok });
    const client = clientFor([{ url: FIRST }, { url: SECOND }], { rank: true });
    await vi.waitFor(async () => {
      batches.length = 0;
      await client.getChainId();
      expect(batches).toEqual([{ url: SECOND, methods: ['eth_chainId'] }]);
    });
  });

  it('pings only when it ranks', async () => {
    vi.useFakeTimers();
    const batches = stubRpcs({ [FIRST]: ok, [SECOND]: ok });
    clientFor([{ url: FIRST }, { url: SECOND }]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(batches).toEqual([]);
    clientFor([{ url: FIRST }, { url: SECOND }], { rank: true });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(batches).toEqual([
      { url: FIRST, methods: ['eth_blockNumber'] },
      { url: SECOND, methods: ['eth_blockNumber'] },
    ]);
  });
});
