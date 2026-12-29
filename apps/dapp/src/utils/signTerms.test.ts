import {
  createPublicClient,
  encodeFunctionData,
  hashMessage,
  http,
  parseAbi,
  type Address,
  type Hex,
  UserRejectedRequestError,
} from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { mainnet } from 'viem/chains';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SAFE_MSIG_POLL_MS,
  safeMsigService,
  type SafeWaiting,
} from 'utils/safe';
import type { PublicClient } from 'utils/viem/types';
import { useTOSVerification } from 'hooks/spicebazaar/use-tos-verification';
import {
  buildSpiceBazaarTosMessage,
  getPendingTosTimestamp,
  getSpiceBazaarTosStorageKey,
  setPendingTosTimestamp,
} from './spiceBazaarTos';
import { resumeTerms, signTerms } from './signTerms';

const SAFE: Address = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
const TIMESTAMP = '2026-01-01T00:00:00.000Z';
const JOINED: Hex = `0x${'33'.repeat(130)}`;
// From ethers 5.7: the ids Safe's service files this Safe's terms message
// under, signed at TIMESTAMP on mainnet, with the address spelled each way. A
// message an earlier version of the dapp asked for has to be found again.
const CHECKSUMMED_MESSAGE_ID =
  '0x38c37ffa885468b7d822da42fc454639313994d96a3ba1b320ddfdba6f550aa0';
const LOWER_CASE_MESSAGE_ID =
  '0xd331b6aa8b7fb3f8eb09735ea82571e88f556cba74bf44566cc9d018c4fd9995';
const SIGN_TX: Hex = `0x${'44'.repeat(32)}`;
const MAGIC_VALUE = '0x1626ba7e';

const store = new Map<string, string>();
const storage = new Proxy(
  {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  },
  {
    get: (methods, k) => Reflect.get(methods, k) ?? store.get(String(k)),
    set: (_, k, v) => !!store.set(String(k), v),
  }
);
const stored = (account: string) => {
  const raw = store.get(getSpiceBazaarTosStorageKey(account));
  return raw === undefined ? undefined : JSON.parse(raw);
};

/** One Safe of two owners; `signed` owners have signed the message asked for. */
function scriptedSafe({ signed = 0, id = '' } = {}) {
  const state = {
    signed,
    asked: [] as string[],
    // calldata of a proposal to sign on chain, and whether owners rejected it
    proposal: undefined as Hex | undefined,
    // the one message whose read fails
    unreadable: '',
    rejected: false,
  };
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status });
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith(`/safes/${SAFE}/`))
      return reply({ threshold: 2, nonce: '5' });
    if (url.includes('nonce=4&executed=true'))
      return reply({ results: [{ safeTxHash: `0x${'66'.repeat(32)}` }] });
    if (url.includes('/multisig-transactions/?'))
      return reply({
        results:
          state.proposal && !state.rejected
            ? [
                {
                  safeTxHash: SIGN_TX,
                  data: state.proposal,
                  confirmations: [{}],
                },
              ]
            : [],
      });
    if (url.endsWith(`/multisig-transactions/${SIGN_TX}/`))
      return reply({
        safe: SAFE,
        safeTxHash: SIGN_TX,
        nonce: 4,
        isExecuted: false,
        transactionHash: null,
        isSuccessful: null,
        confirmations: [{}],
      });
    const asked = url.match(/\/messages\/(0x[0-9a-f]{64})\/$/)?.[1];
    if (!asked) throw new Error(`unscripted read ${url}`);
    state.asked.push(asked);
    if (asked === state.unreadable) throw new TypeError('fetch failed');
    return state.signed === 0 || (id !== '' && asked !== id)
      ? reply({}, 404)
      : reply({
          safe: SAFE,
          confirmations: Array(state.signed).fill({}),
          preparedSignature: JOINED,
        });
  });
  return state;
}

const publicClient = Object.assign(
  createPublicClient({ chain: mainnet, transport: http('http://unused') }),
  {
    getCode: async ({ address }: { address: Address }) =>
      address === SAFE ? '0x6001' : undefined,
    // Without args it's a Safe's threshold; with them, a signature to check.
    readContract: async ({ args }: { args?: [Hex, Hex] }) =>
      args ? (args[1] === JOINED ? MAGIC_VALUE : '0xffffffff') : 2n,
    verifyMessage: async () => false,
  }
) as unknown as PublicClient;

const context = (account: Address, signal = new AbortController().signal) => {
  const waiting: SafeWaiting[] = [];
  return {
    service: safeMsigService(mainnet.id, 'eth'),
    publicClient,
    account,
    onWaiting: (w: SafeWaiting) => void waiting.push(w),
    waiting,
    signal,
  };
};

beforeEach(() => vi.stubGlobal('window', { localStorage: storage }));
afterEach(() => {
  store.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('an ordinary wallet', () => {
  const owner = privateKeyToAccount(generatePrivateKey());
  const signMessage = (message: string) => owner.signMessage({ message });

  it('stores a signature the wallet made', async () => {
    expect(await signTerms({ ...context(owner.address), signMessage })).toEqual(
      { kind: 'signed' }
    );
    expect(stored(owner.address)).toMatchObject({
      walletAddress: owner.address,
      isContractWallet: false,
      signature: expect.stringMatching(/^0x[0-9a-f]{130}$/),
      timestamp: expect.any(String),
    });
  });

  it('keeps a contract wallet signature that only the chain can check', async () => {
    const p = context(owner.address);
    const accepts = { ...p.publicClient, verifyMessage: async () => true };
    const outcome = await signTerms({
      ...p,
      publicClient: accepts as unknown as PublicClient,
      signMessage: async () => JOINED,
    });
    expect(outcome).toEqual({ kind: 'signed' });
    expect(stored(owner.address)).toMatchObject({
      signature: JOINED,
      isContractWallet: true,
    });
  });

  it('refuses a signature another wallet made', async () => {
    const other = privateKeyToAccount(generatePrivateKey());
    const outcome = await signTerms({
      ...context(other.address),
      signMessage,
    });
    expect(outcome.kind).toBe('failed');
    expect(stored(other.address)).toBeUndefined();
  });

  it('passes on a rejection', async () => {
    const rejection = new UserRejectedRequestError(new Error('no'));
    await expect(
      signTerms({
        ...context(owner.address),
        signMessage: () => Promise.reject(rejection),
      })
    ).rejects.toBe(rejection);
  });

  it('keeps a signature that arrives after the terms closed', async () => {
    const closed = new AbortController();
    const outcome = await signTerms({
      ...context(owner.address, closed.signal),
      signMessage: (message) => {
        closed.abort();
        return signMessage(message);
      },
    });
    expect(outcome).toEqual({ kind: 'stopped' });
    expect(stored(owner.address)).toBeDefined();
  });
});

describe('a Safe', () => {
  it('stores the joined signature once every owner signed', async () => {
    const safe = scriptedSafe();
    const signMessage = vi.fn(async () => {
      safe.signed = 2;
      return '0x' as const;
    });
    const p = context(SAFE);
    expect(await signTerms({ ...p, signMessage })).toEqual({ kind: 'signed' });
    expect(stored(SAFE)).toMatchObject({
      signature: JOINED,
      walletAddress: SAFE,
      isContractWallet: true,
    });
    expect(getPendingTosTimestamp(SAFE)).toBeUndefined();
  });

  it('asks the wallet for the pending message again while Safe lacks it', async () => {
    setPendingTosTimestamp(SAFE, TIMESTAMP);
    const safe = scriptedSafe();
    const signMessage = vi.fn(async () => {
      safe.signed = 2;
      return '0x' as const;
    });
    await signTerms({ ...context(SAFE), signMessage });
    expect(signMessage).toHaveBeenCalledExactlyOnceWith(
      buildSpiceBazaarTosMessage(SAFE, TIMESTAMP)
    );
    expect(stored(SAFE).timestamp).toBe(TIMESTAMP);
  });

  it.each([
    [CHECKSUMMED_MESSAGE_ID, SAFE],
    [LOWER_CASE_MESSAGE_ID, SAFE.toLowerCase()],
  ])('does not ask the wallet once an owner signed %s', async (id, spelled) => {
    setPendingTosTimestamp(SAFE, TIMESTAMP);
    scriptedSafe({ signed: 2, id });
    const signMessage = vi.fn();
    expect(await signTerms({ ...context(SAFE), signMessage })).toEqual({
      kind: 'signed',
    });
    expect(signMessage).not.toHaveBeenCalled();
    expect(stored(SAFE).walletAddress).toBe(spelled);
    expect(useTOSVerification().isTOSSigned(SAFE)).toBe(true);
  });

  it('starts no second message while it cannot look for the first', async () => {
    setPendingTosTimestamp(SAFE, TIMESTAMP);
    scriptedSafe().unreadable = LOWER_CASE_MESSAGE_ID;
    const signMessage = vi.fn();
    const outcome = await signTerms({ ...context(SAFE), signMessage });
    expect(outcome.kind).toBe('failed');
    expect(signMessage).not.toHaveBeenCalled();
    expect(getPendingTosTimestamp(SAFE)).toBe(TIMESTAMP);
  });

  it('counts terms the owners signed on chain', async () => {
    scriptedSafe();
    const p = context(SAFE);
    const recorded = {
      ...p.publicClient,
      readContract: async () => MAGIC_VALUE,
    };
    const outcome = await signTerms({
      ...p,
      publicClient: recorded as unknown as PublicClient,
      signMessage: async () => '0x',
    });
    expect(outcome).toEqual({ kind: 'signed' });
    expect(stored(SAFE).signature).toBe('0x');
    expect(useTOSVerification().isTOSSigned(SAFE)).toBe(true);
  });

  it.each([
    ['checksummed', CHECKSUMMED_MESSAGE_ID, SAFE],
    ['lower case', LOWER_CASE_MESSAGE_ID, SAFE.toLowerCase()],
  ])('resumes an earlier message with a %s address', async (_, id, spelled) => {
    setPendingTosTimestamp(SAFE, TIMESTAMP);
    const safe = scriptedSafe({ signed: 1, id });
    const closed = new AbortController();
    const p = context(SAFE, closed.signal);
    const outcome = resumeTerms(p);
    await vi.waitFor(() => expect(p.waiting).toHaveLength(1));
    expect(p.waiting[0]).toMatchObject({
      kind: 'offchain',
      received: 1,
      required: 2,
    });
    closed.abort();
    expect(await outcome).toEqual({ kind: 'stopped' });
    // kept for the next visit
    expect(getPendingTosTimestamp(SAFE)).toBe(TIMESTAMP);

    safe.signed = 2;
    expect(await resumeTerms(context(SAFE))).toEqual({ kind: 'signed' });
    expect(stored(SAFE)).toMatchObject({
      timestamp: TIMESTAMP,
      walletAddress: spelled,
    });
    expect(getPendingTosTimestamp(SAFE)).toBeUndefined();
  });

  it('asks for a new message after the owners rejected one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    setPendingTosTimestamp(SAFE, TIMESTAMP);
    const safe = scriptedSafe();
    safe.proposal = encodeFunctionData({
      abi: parseAbi(['function signMessage(bytes _data)']),
      args: [hashMessage(buildSpiceBazaarTosMessage(SAFE, TIMESTAMP))],
    });
    const p = context(SAFE);
    const outcome = resumeTerms(p);
    await vi.waitFor(() => expect(p.waiting).toHaveLength(1));
    safe.rejected = true;
    await vi.advanceTimersByTimeAsync(SAFE_MSIG_POLL_MS);
    expect((await outcome).kind).toBe('failed');
    expect(getPendingTosTimestamp(SAFE)).toBeUndefined();
  });

  it('has nothing to resume before an owner signed', async () => {
    const safe = scriptedSafe();
    expect(await resumeTerms(context(SAFE))).toEqual({ kind: 'stopped' });
    expect(safe.asked).toEqual([]);
    setPendingTosTimestamp(SAFE, TIMESTAMP);
    expect(await resumeTerms(context(SAFE))).toEqual({ kind: 'stopped' });
  });

  it('signs nothing while Safe cannot say what the wallet is', async () => {
    vi.stubGlobal('fetch', async () => Response.json({}, { status: 422 }));
    const signMessage = vi.fn();
    const outcome = await signTerms({ ...context(SAFE), signMessage });
    expect(outcome.kind).toBe('failed');
    expect(signMessage).not.toHaveBeenCalled();
  });
});
