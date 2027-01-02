import { err, ok, type Result } from 'neverthrow';
import {
  createPublicClient,
  encodeFunctionData,
  hashMessage,
  http,
  UserRejectedRequestError,
  type Hex,
} from 'viem';
import { mainnet } from 'viem/chains';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WalletChangedError } from 'utils/viem/errors';
import type { PublicClient } from 'utils/viem/types';
import { lcAddress } from './address';
import { createSafeApi } from './api';
import type { FetchFn } from './fetch';
import {
  safeSignature,
  type SafeSigningError,
  type SafeWaiting,
  type WalletKind,
} from './signing';
import { SAFE_MSIG_POLL_MS, safeMsigService, type SafeSignable } from './types';

const noop = () => {};
const SERVICE = safeMsigService(mainnet.id, 'eth');

const SAFE = lcAddress('0x0000000000000000000000000000000000000003');
const OTHER = lcAddress('0x0000000000000000000000000000000000000004');
const TEXT = 'I agree';
const SIGNABLE: SafeSignable = { kind: 'text', text: TEXT };
const SIGNED: Hex = `0x${'11'.repeat(65)}`;
const PARTIAL: Hex = `0x${'22'.repeat(65)}`;
const PREPARED: Hex = `0x${'33'.repeat(130)}`;
const SIGN_TX: Hex = `0x${'44'.repeat(32)}`;
const REJECTION_TX: Hex = `0x${'66'.repeat(32)}`;

const MESSAGES_URL = `https://app.safe.global/transactions/messages?safe=eth:${SAFE}`;
const SIGN_TX_URL = `https://app.safe.global/transactions/tx?safe=eth:${SAFE}&id=multisig_${SAFE}_${SIGN_TX}`;

// SignMessageLib's call, as the pending on-chain signing carries it
const SIGN_MESSAGE_CALLDATA = encodeFunctionData({
  abi: [
    {
      name: 'signMessage',
      type: 'function',
      stateMutability: 'nonpayable',
      inputs: [{ name: '_data', type: 'bytes' }],
      outputs: [],
    },
  ],
  functionName: 'signMessage',
  args: [hashMessage(TEXT)],
});

// What the Safe's own contract answers.
interface ScriptedChainState {
  // whether it holds the message as signed on chain; the last answer repeats
  onChainRecorded?: boolean[];
  // whether it accepts the wallet's signature; the last answer repeats
  returnedSignatureValid?: (boolean | 'node-down')[];
  // whether it accepts Safe's joined signature; the last answer repeats
  preparedValid?: (boolean | 'node-down')[];
}

const CHAIN: ScriptedChainState = {};

function scriptedChain(state: ScriptedChainState) {
  const methods: string[] = [];
  const next = <T>(answers: T[]) =>
    answers.length > 1 ? answers.shift() : answers[0];
  const onChain = [...(state.onChainRecorded ?? [false])];
  const returned = [...(state.returnedSignatureValid ?? [false])];
  const prepared = [...(state.preparedValid ?? [true])];
  const publicClient = Object.assign(
    createPublicClient({ chain: mainnet, transport: http('http://unused') }),
    {
      getCode: async () => {
        methods.push('getCode');
        return '0x6001';
      },
      readContract: async ({ args }: { args: [Hex, Hex] }) => {
        methods.push('isValidSignature');
        const valid = {
          '0x': () => next(onChain),
          [SIGNED]: () => next(returned),
          [PREPARED]: () => next(prepared),
        }[args[1]]?.();
        if (valid === 'node-down') throw new Error('no answer');
        return valid ? '0x1626ba7e' : '0xffffffff';
      },
    }
  ) as unknown as PublicClient;
  return { publicClient, methods };
}

// What Safe's service holds on one tick. message/tx undefined: none yet.
interface Tick {
  message?: { received: number; signature: Hex | null };
  tx?: { received: number };
  down?: boolean;
  // only the pending-proposal read fails
  txDown?: boolean;
  answeredFor?: string;
  // the queued proposal read by its hash: pending, or its nonce spent by another
  byHash?: 'pending' | 'replaced';
}

// Safe's service, answered tick by tick; the last tick repeats. A tick
// starts at its message read.
function scriptedSafeService(ticks: Tick[]) {
  const paths: string[] = [];
  let tick = -1;
  const current = () => ticks[Math.min(tick, ticks.length - 1)];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });
  const fetchFn: FetchFn = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const path = url.pathname + url.search;
    paths.push(path);
    if (path === `/tx-service/eth/api/v1/safes/${SAFE}/`) {
      return json({ threshold: 2, nonce: '5' });
    }
    if (path.includes('/messages/')) tick++;
    const t = current();
    if (t.down) throw new TypeError('fetch failed');
    if (path.includes('/messages/')) {
      return t.message === undefined
        ? json({}, 404)
        : json({
            safe: t.answeredFor ?? SAFE,
            confirmations: Array.from(
              { length: t.message.received },
              () => ({})
            ),
            preparedSignature: t.message.signature,
          });
    }
    if (path === `/tx-service/eth/api/v2/multisig-transactions/${SIGN_TX}/`) {
      if (t.byHash === undefined) throw new Error('unscripted proposal read');
      return json({
        safe: SAFE,
        safeTxHash: SIGN_TX,
        nonce: t.byHash === 'replaced' ? '4' : '5',
        isExecuted: false,
        transactionHash: null,
        isSuccessful: null,
        confirmations: [{}],
      });
    }
    if (path.includes('/multisig-transactions/?nonce=4&executed=true')) {
      return json({ results: [{ safeTxHash: REJECTION_TX }] });
    }
    if (path.includes('/multisig-transactions/?executed=false')) {
      if (t.txDown) throw new TypeError('fetch failed');
      return json({
        results:
          t.tx === undefined
            ? []
            : [
                {
                  safeTxHash: SIGN_TX,
                  data: SIGN_MESSAGE_CALLDATA,
                  confirmations: Array.from(
                    { length: t.tx.received },
                    () => ({})
                  ),
                },
              ],
      });
    }
    throw new Error(`unscripted Safe service read ${path}`);
  };
  return { paths, ticks: () => tick + 1, fetchFn };
}

afterEach(() => {
  vi.useRealTimers();
});

interface Row {
  name: string;
  wallet: 'eoa' | 'safe';
  // The wallet's answer; absent when the owners started in Safe and the
  // wallet is asked nothing.
  signed?: Hex;
  chain: ScriptedChainState;
  ticks: Tick[];
  // aborts once this many ticks have read the service
  abortAfterTicks?: number;
  expected: Result<Hex, SafeSigningError>;
  waiting: SafeWaiting[];
  // ticks that read the service
  serviceTicks: number;
  // the service tick that first reports unreachable
  unreachableAtTick?: number;
  // poll intervals waited
  advances: number;
}

const SIGN_IN_SAFE: SafeWaiting = { kind: 'sign-in-safe', url: MESSAGES_URL };

const SIGNED_OFF_CHAIN: Tick = {
  message: { received: 2, signature: PREPARED },
};

describe('safeSignature', () => {
  it.each<Row>([
    {
      name: 'EOA',
      wallet: 'eoa',
      signed: SIGNED,
      chain: CHAIN,
      ticks: [{}],
      expected: ok(SIGNED),
      waiting: [],
      serviceTicks: 0,
      advances: 0,
    },
    {
      name: 'Safe returned a signature it accepts',
      wallet: 'safe',
      signed: SIGNED,
      chain: { ...CHAIN, returnedSignatureValid: [true] },
      ticks: [{}],
      expected: ok(SIGNED),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 1,
      advances: 0,
    },
    {
      name: 'the node cannot check the returned signature at first',
      wallet: 'safe',
      signed: SIGNED,
      chain: { returnedSignatureValid: ['node-down', true] },
      ticks: [{}],
      expected: ok(SIGNED),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'Safe returned a signature it refuses, then signed',
      wallet: 'safe',
      signed: SIGNED,
      chain: CHAIN,
      ticks: [SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 1,
      advances: 0,
    },
    {
      name: 'off chain at threshold',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 1,
      advances: 0,
    },
    {
      name: 'at the threshold with no joined signature yet, then joined',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{ message: { received: 2, signature: null } }, SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'offchain', received: 2, required: 2, url: MESSAGES_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'a joined signature counts only once the Safe accepts it',
      wallet: 'safe',
      signed: '0x',
      chain: { preparedValid: [false, true] },
      ticks: [SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'offchain', received: 2, required: 2, url: MESSAGES_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'the owners sign on chain after the Safe refuses the joined signature',
      wallet: 'safe',
      signed: '0x',
      chain: { preparedValid: [false], onChainRecorded: [false, true] },
      ticks: [SIGNED_OFF_CHAIN],
      expected: ok('0x'),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'offchain', received: 2, required: 2, url: MESSAGES_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'the node cannot check the joined signature x3, then the Safe accepts it',
      wallet: 'safe',
      signed: '0x',
      chain: { preparedValid: ['node-down', 'node-down', 'node-down', true] },
      ticks: [SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [SIGN_IN_SAFE, { kind: 'unreachable' }],
      serviceTicks: 4,
      unreachableAtTick: 3,
      advances: 3,
    },
    {
      name: 'on chain recorded',
      wallet: 'safe',
      signed: '0x',
      chain: { ...CHAIN, onChainRecorded: [true] },
      ticks: [{}],
      expected: ok('0x'),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 1,
      advances: 0,
    },
    {
      name: 'off chain 1 of 2, then 2 of 2',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [
        { message: { received: 1, signature: PARTIAL } },
        SIGNED_OFF_CHAIN,
      ],
      expected: ok(PREPARED),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'offchain', received: 1, required: 2, url: MESSAGES_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'on-chain tx pending, then recorded',
      wallet: 'safe',
      signed: '0x',
      chain: { ...CHAIN, onChainRecorded: [false, true] },
      ticks: [{ tx: { received: 1 } }],
      expected: ok('0x'),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'onchain-tx', received: 1, required: 2, url: SIGN_TX_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'nothing yet, then signed',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{}, SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'unavailable x3, then signed',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{ down: true }, { down: true }, { down: true }, SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [SIGN_IN_SAFE, { kind: 'unreachable' }],
      serviceTicks: 4,
      unreachableAtTick: 3,
      advances: 3,
    },
    {
      name: 'a count beside a failed read shows the count, never unreachable',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [
        { message: { received: 1, signature: PARTIAL }, txDown: true },
        { message: { received: 1, signature: PARTIAL }, txDown: true },
        { message: { received: 1, signature: PARTIAL }, txDown: true },
        SIGNED_OFF_CHAIN,
      ],
      expected: ok(PREPARED),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'offchain', received: 1, required: 2, url: MESSAGES_URL },
      ],
      serviceTicks: 4,
      advances: 3,
    },
    {
      name: 'a resume polls Safe with no wallet request, then signed',
      wallet: 'safe',
      chain: CHAIN,
      ticks: [
        { message: { received: 1, signature: PARTIAL } },
        SIGNED_OFF_CHAIN,
      ],
      expected: ok(PREPARED),
      waiting: [
        { kind: 'offchain', received: 1, required: 2, url: MESSAGES_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'a queued message proposal replaced by a rejection ends rejected',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{ tx: { received: 1 } }, { byHash: 'replaced' }],
      expected: err({ kind: 'rejected' }),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'onchain-tx', received: 1, required: 2, url: SIGN_TX_URL },
      ],
      serviceTicks: 2,
      advances: 1,
    },
    {
      name: 'a queued proposal that drops out but still reads pending keeps waiting',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{ tx: { received: 1 } }, { byHash: 'pending' }, SIGNED_OFF_CHAIN],
      expected: ok(PREPARED),
      waiting: [
        SIGN_IN_SAFE,
        { kind: 'onchain-tx', received: 1, required: 2, url: SIGN_TX_URL },
        SIGN_IN_SAFE,
      ],
      serviceTicks: 3,
      advances: 2,
    },
    {
      name: 'wrong safe',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{ ...SIGNED_OFF_CHAIN, answeredFor: OTHER }],
      expected: err({ kind: 'wrong-safe' }),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 1,
      advances: 0,
    },
    {
      name: 'aborted',
      wallet: 'safe',
      signed: '0x',
      chain: CHAIN,
      ticks: [{}],
      abortAfterTicks: 1,
      expected: err({ kind: 'stopped' }),
      waiting: [SIGN_IN_SAFE],
      serviceTicks: 1,
      advances: 1,
    },
  ])('$name', async (row) => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const { publicClient, methods } = scriptedChain(row.chain);
    const service = scriptedSafeService(row.ticks);
    const wallet: WalletKind =
      row.wallet === 'eoa'
        ? { kind: 'eoa' }
        : {
            kind: 'safe',
            safe: (
              await createSafeApi(SERVICE, publicClient, SAFE, service.fetchFn)
            )._unsafeUnwrap(),
          };
    const serviceReadsBefore = service.paths.length;
    const controller = new AbortController();
    const waiting: SafeWaiting[] = [];
    const waitingTicks: number[] = [];
    let result: Result<Hex, SafeSigningError> | undefined;
    let walletRequests = 0;
    const { signed } = row;
    void safeSignature(
      {
        wallet,
        request:
          signed === undefined
            ? { kind: 'none' }
            : {
                kind: 'send',
                request: () => {
                  walletRequests++;
                  return Promise.resolve(signed);
                },
              },
        signable: SIGNABLE,
        onWaiting: (w) => {
          waiting.push(w);
          waitingTicks.push(service.ticks());
        },
      },
      controller.signal
    ).then((r) => (result = r));

    // Each pass waits for the poll to sleep or settle, then wakes it.
    let advances = 0;
    for (;;) {
      await vi.waitFor(() => {
        if (result === undefined && vi.getTimerCount() === 0) {
          throw new Error('polling');
        }
      });
      if (result !== undefined) break;
      if (service.ticks() === row.abortAfterTicks) controller.abort();
      await vi.advanceTimersByTimeAsync(SAFE_MSIG_POLL_MS);
      advances++;
    }

    expect(result).toEqual(row.expected);
    expect(waiting).toEqual(row.waiting);
    if (row.unreachableAtTick !== undefined) {
      const first = waiting.findIndex((w) => w.kind === 'unreachable');
      expect(waitingTicks[first]).toBe(row.unreachableAtTick);
    }
    expect(service.ticks()).toBe(row.serviceTicks);
    expect(advances).toBe(row.advances);
    if (row.serviceTicks === 0) {
      expect(service.paths).toHaveLength(serviceReadsBefore);
    }
    if (row.wallet === 'eoa') expect(methods).toEqual([]);
    if (signed !== undefined) expect(walletRequests).toBe(1);
  });

  it('an already-aborted call reports no waiting', async () => {
    const { publicClient } = scriptedChain(CHAIN);
    const service = scriptedSafeService([{}]);
    const safe = (
      await createSafeApi(SERVICE, publicClient, SAFE, service.fetchFn)
    )._unsafeUnwrap();
    const waiting: SafeWaiting[] = [];
    const result = await safeSignature(
      {
        wallet: { kind: 'safe', safe },
        request: { kind: 'send', request: () => Promise.resolve('0x') },
        signable: SIGNABLE,
        onWaiting: (w) => waiting.push(w),
      },
      AbortSignal.abort()
    );
    expect(result).toEqual(err({ kind: 'stopped' }));
    expect(waiting).toEqual([]);
  });

  it('an EOA whose wallet answers after the flow aborts is stopped', async () => {
    const controller = new AbortController();
    const result = await safeSignature(
      {
        wallet: { kind: 'eoa' },
        request: {
          kind: 'send',
          request: () => {
            controller.abort();
            return Promise.resolve(SIGNED);
          },
        },
        signable: SIGNABLE,
        onWaiting: () => {},
      },
      controller.signal
    );
    expect(result).toEqual(err({ kind: 'stopped' }));
  });

  it('an EOA aborted before signing makes no signature request', async () => {
    let requests = 0;
    const result = await safeSignature(
      {
        wallet: { kind: 'eoa' },
        request: {
          kind: 'send',
          request: () => {
            requests++;
            return Promise.resolve(SIGNED);
          },
        },
        signable: SIGNABLE,
        onWaiting: () => {},
      },
      AbortSignal.abort()
    );
    expect(result).toEqual(err({ kind: 'stopped' }));
    expect(requests).toBe(0);
  });

  it('polls Safe while the wallet never answers', async () => {
    const { publicClient } = scriptedChain(CHAIN);
    const service = scriptedSafeService([SIGNED_OFF_CHAIN]);
    const safe = (
      await createSafeApi(SERVICE, publicClient, SAFE, service.fetchFn)
    )._unsafeUnwrap();
    const result = await safeSignature(
      {
        wallet: { kind: 'safe', safe },
        request: { kind: 'send', request: () => new Promise<Hex>(() => {}) },
        signable: SIGNABLE,
        onWaiting: () => {},
      },
      new AbortController().signal
    );
    expect(result).toEqual(ok(PREPARED));
  });

  it.each([
    ['rejection', new UserRejectedRequestError(new Error('User denied'))],
    ['change of account', new WalletChangedError('account')],
  ])(
    'points to Safe before the wallet answers, then throws its %s',
    async (_, rejection) => {
      const { publicClient } = scriptedChain(CHAIN);
      const service = scriptedSafeService([{}]);
      const safe = (
        await createSafeApi(SERVICE, publicClient, SAFE, service.fetchFn)
      )._unsafeUnwrap();
      let reject: (e: Error) => void = () => {};
      const waiting: SafeWaiting[] = [];
      const answer = safeSignature(
        {
          wallet: { kind: 'safe', safe },
          request: {
            kind: 'send',
            request: () => new Promise<Hex>((_, r) => (reject = r)),
          },
          signable: SIGNABLE,
          onWaiting: (w) => waiting.push(w),
        },
        new AbortController().signal
      );
      expect(waiting).toEqual([SIGN_IN_SAFE]);
      reject(rejection);
      await expect(answer).rejects.toBe(rejection);
    }
  );

  it.each<{
    name: string;
    ticks: Tick[];
    error: 'expired' | 'rejected';
    expected: Result<Hex, SafeSigningError>;
  }>([
    {
      name: 'expired while Safe holds no record',
      ticks: [{}],
      error: 'expired',
      expected: err({ kind: 'wallet-stopped' }),
    },
    {
      name: 'expired, then Safe unreachable, with no earlier record',
      ticks: [{}, { down: true }],
      error: 'expired',
      expected: err({ kind: 'wallet-stopped' }),
    },
    {
      name: 'expired after a count, then Safe unreachable, then signed',
      ticks: [
        { message: { received: 1, signature: PARTIAL } },
        { down: true },
        { down: true },
        SIGNED_OFF_CHAIN,
      ],
      error: 'expired',
      expected: ok(PREPARED),
    },
    {
      name: 'expired after Safe showed a count',
      ticks: [
        { message: { received: 1, signature: PARTIAL } },
        SIGNED_OFF_CHAIN,
      ],
      error: 'expired',
      expected: ok(PREPARED),
    },
    {
      name: 'expired as the first owner signs',
      ticks: [
        {},
        { message: { received: 1, signature: PARTIAL } },
        SIGNED_OFF_CHAIN,
      ],
      error: 'expired',
      expected: ok(PREPARED),
    },
    {
      name: 'rejected after Safe showed a count',
      ticks: [
        { message: { received: 1, signature: PARTIAL } },
        SIGNED_OFF_CHAIN,
      ],
      error: 'rejected',
      expected: ok(PREPARED),
    },
    {
      name: 'rejected as the first owner signs',
      ticks: [{}, { tx: { received: 1 } }, SIGNED_OFF_CHAIN],
      error: 'rejected',
      expected: ok(PREPARED),
    },
  ])(
    'a wallet error after the first poll: $name',
    async ({ ticks, error, expected }) => {
      vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
      });
      const { publicClient } = scriptedChain(CHAIN);
      const service = scriptedSafeService(ticks);
      const safe = (
        await createSafeApi(SERVICE, publicClient, SAFE, service.fetchFn)
      )._unsafeUnwrap();
      let fail: () => void = noop;
      let result: Result<Hex, SafeSigningError> | undefined;
      void safeSignature(
        {
          wallet: { kind: 'safe', safe },
          request: {
            kind: 'send',
            request: () =>
              new Promise<Hex>(
                (_, reject) =>
                  (fail = () =>
                    reject(
                      error === 'expired'
                        ? new Error('Request expired. Please try again.')
                        : new UserRejectedRequestError(
                            new Error('User rejected the request.')
                          )
                    ))
              ),
          },
          signable: SIGNABLE,
          onWaiting: noop,
        },
        new AbortController().signal
      ).then((r) => (result = r));
      // the wallet errors while the poll sleeps after its first tick
      await vi.waitFor(() => {
        if (service.ticks() < 1 || vi.getTimerCount() === 0) {
          throw new Error('polling');
        }
      });
      fail();
      for (;;) {
        await vi.waitFor(() => {
          if (result === undefined && vi.getTimerCount() === 0) {
            throw new Error('polling');
          }
        });
        if (result !== undefined) break;
        await vi.advanceTimersByTimeAsync(SAFE_MSIG_POLL_MS);
      }
      expect(result).toEqual(expected);
    }
  );

  it('asks less often once the owners take more than 5 minutes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const { publicClient } = scriptedChain(CHAIN);
    const service = scriptedSafeService([{}]);
    const safe = (
      await createSafeApi(SERVICE, publicClient, SAFE, service.fetchFn)
    )._unsafeUnwrap();
    const controller = new AbortController();
    void safeSignature(
      {
        wallet: { kind: 'safe', safe },
        request: { kind: 'none' },
        signable: SIGNABLE,
        onWaiting: noop,
      },
      controller.signal
    );
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    const early = service.ticks();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(early).toBeGreaterThan(25);
    expect(service.ticks() - early).toBeLessThanOrEqual(6);
    controller.abort();
  });
});
