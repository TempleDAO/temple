import { describe, expect, it } from 'vitest';
import type { Address } from 'viem';
import {
  createPublicClient,
  custom,
  encodeFunctionData,
  encodeFunctionResult,
  multicall3Abi,
  parseAbi,
  hashMessage,
  hashTypedData,
  http,
  numberToHex,
} from 'viem';
import { mainnet } from 'viem/chains';

import type { PublicClient } from 'utils/viem/types';
import type { FetchFn } from './fetch';
import { SafeApi } from './api';
import type { SafeService, SafeSignable } from './types';

const SERVICE: SafeService = {
  chainId: 1,
  txServiceUrl: 'https://safe-tx.example',
  appUrl: 'https://app.safe.example',
  shortName: 'eth',
};

const ADDRESS = '0x781B4c57100738095222bd92D37B07ed034AB696' as Address;
const MESSAGE = 'I agree';
const TEXT: SafeSignable = { kind: 'text', text: MESSAGE };
const erc1271Abi = parseAbi([
  'function isValidSignature(bytes32, bytes) view returns (bytes4)',
]);
const HASH = ('0x' + 'a'.repeat(64)) as `0x${string}`;

// A real client with the one call under test answered here. Nothing reaches
// the transport, because that call is the only one made.
function wallet(
  code: `0x${string}`,
  readContract?: (call: { args: readonly unknown[] }) => Promise<unknown>
): PublicClient {
  return Object.assign(
    createPublicClient({ chain: mainnet, transport: http('http://unused') }),
    {
      getCode: async () => code,
      // Answered here too, so nothing reaches a transport that is not there:
      // a Safe's threshold unless a test needs another call.
      readContract: readContract ?? (async () => 2n),
    }
  );
}

// Asks a node that gives this answer whether a signature is valid.
const askNode = (answer: () => unknown, batch?: { multicall: true }) => () =>
  createPublicClient({
    chain: mainnet,
    batch,
    transport: custom({ request: async () => answer() }, { retryCount: 0 }),
  }).readContract({
    address: ADDRESS,
    abi: erc1271Abi,
    functionName: 'isValidSignature',
    args: [HASH, '0x'],
  });

// Answers the service from the test, and records what was asked.
function answering(
  reply: (url: string) => { status: number; body?: unknown }
): { fetch: FetchFn; urls: string[] } {
  const urls: string[] = [];
  const fetch: FetchFn = async (input) => {
    const url = input instanceof Request ? input.url : input.toString();
    urls.push(url);
    const { status, body } = reply(url);
    return new Response(JSON.stringify(body ?? {}), { status });
  };
  return { fetch, urls };
}

// The lookup answers with this threshold and nonce; everything else comes from
// the test. Building the api is the lookup, so every test needs it to succeed.
async function api(
  reply: (url: string) => { status: number; body?: unknown },
  { code = '0x6080', required = 2, nonce = 5 } = {} as {
    code?: `0x${string}`;
    required?: number;
    nonce?: number;
  }
) {
  const { fetch, urls } = answering((url) =>
    url.endsWith(`/safes/${ADDRESS}/`)
      ? { status: 200, body: { threshold: required, nonce: `${nonce}` } }
      : reply(url)
  );
  const found = await SafeApi.create(SERVICE, wallet(code), ADDRESS, fetch);
  if (found.isErr())
    throw new Error(`expected a multisig: ${found.error.kind}`);
  return { safe: found.value, urls };
}

const SAFE_TX_HASH = ('0x' + 'b'.repeat(64)) as `0x${string}`;
const OTHER_TX_HASH = ('0x' + 'c'.repeat(64)) as `0x${string}`;

// Answers "which transaction spent that nonce", the read that tells a
// replacement from an execution Safe has yet to index. Undefined for neither
// recorded yet.
const TOOK_NONCE = (safeTxHash?: `0x${string}`) => ({
  status: 200,
  body: { results: safeTxHash ? [{ safeTxHash }] : [] },
});

const isNonceQuery = (url: string) => url.includes('multisig-transactions/?');

const TX = (over: Record<string, unknown>) => ({
  status: 200,
  body: {
    safe: ADDRESS,
    safeTxHash: SAFE_TX_HASH,
    nonce: 5,
    isExecuted: false,
    transactionHash: null,
    isSuccessful: null,
    confirmations: [{}, {}],
    ...over,
  },
});

describe('asking a Safe deployment about one wallet', () => {
  it('looks the wallet up with a checksummed address', async () => {
    // The service answers 422 to a lower case address.
    const { urls } = await api(() => ({ status: 200 }));

    expect(urls[0]).toContain(ADDRESS);
  });

  it('reads a 422 as no answer', async () => {
    // A retry with the right checksum can still succeed, so a 422 must not settle the wallet.
    const { fetch } = answering(() => ({ status: 422 }));

    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080'),
      ADDRESS,
      fetch
    );

    expect(found._unsafeUnwrapErr().kind).toBe('unidentifiedContract');
  });

  it("retries a 429, which is Safe's per-second limit", async () => {
    let reads = 0;
    const { fetch } = answering(() =>
      ++reads === 1
        ? { status: 429 }
        : { status: 200, body: { threshold: 2, nonce: '5' } }
    );

    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080'),
      ADDRESS,
      fetch
    );

    expect(found.isOk()).toBe(true);
    expect(reads).toBe(2);
  });

  it('reports a 429 that outlasts three tries as unavailable', async () => {
    const { safe, urls } = await api(() => ({ status: 429 }));

    expect((await safe.getOffchainMessage(TEXT))._unsafeUnwrapErr().kind).toBe(
      'unavailable'
    );
    expect(urls.filter((u) => u.includes('/messages/'))).toHaveLength(3);
  });

  it('never asks the service when the node does not answer getCode', async () => {
    // A failed read of the code says nothing about the address, so it is
    // told apart from a contract the service could not identify.
    const { fetch, urls } = answering(() => ({ status: 200 }));
    const client = Object.assign(
      createPublicClient({ chain: mainnet, transport: http('http://unused') }),
      { getCode: () => Promise.reject(new Error('node unreachable')) }
    );

    const found = await SafeApi.create(SERVICE, client, ADDRESS, fetch);

    expect(found._unsafeUnwrapErr().kind).toBe('unavailable');
    expect(urls).toEqual([]);
  });

  it('never asks the service about an ordinary wallet', async () => {
    const { fetch, urls } = answering(() => ({ status: 200 }));

    const found = await SafeApi.create(SERVICE, wallet('0x'), ADDRESS, fetch);

    expect(found._unsafeUnwrapErr()).toEqual({ kind: 'notASafe' });
    expect(urls).toEqual([]);
  });

  it('says not a multisig for an address the service does not hold', async () => {
    const { fetch } = answering(() => ({ status: 404 }));

    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080'),
      ADDRESS,
      fetch
    );

    expect(found._unsafeUnwrapErr()).toEqual({ kind: 'notASafe' });
  });

  // Reading a failure as "not a multisig" would last as long as the caller
  // holds it, so the chain has to rule the multisig out.
  const answers =
    (returnData: `0x${string}`, success = true) =>
    () =>
      encodeFunctionResult({
        abi: multicall3Abi,
        functionName: 'aggregate3',
        result: [{ success, returnData }],
      });
  it.each<[string, () => unknown, 'notASafe' | 'unidentifiedContract']>([
    ['a contract that reverts', answers('0x', false), 'notASafe'],
    ['a contract that returns nothing', answers('0x'), 'notASafe'],
    ['a Safe', answers(numberToHex(2, { size: 32 })), 'unidentifiedContract'],
    ['a contract with a short answer', answers('0x01'), 'unidentifiedContract'],
    [
      'a node that fails',
      () => {
        throw new Error('node unreachable');
      },
      'unidentifiedContract',
    ],
  ])('asks the chain while the service is down: %s', async (_, call, kind) => {
    const { fetch } = answering(() => ({ status: 422 }));
    const client = createPublicClient({
      chain: mainnet,
      batch: { multicall: true },
      transport: custom(
        {
          request: async ({ method }: { method: string }) =>
            method === 'eth_getCode' ? '0x6080' : call(),
        },
        { retryCount: 0 }
      ),
    });

    const found = await SafeApi.create(SERVICE, client, ADDRESS, fetch);

    expect(found._unsafeUnwrapErr().kind).toBe(kind);
  });

  it('refuses a nonce that is not written in digits', async () => {
    // Number() reads '' as zero and '0x10' as sixteen. Either would answer
    // with a nonce the service never sent, and every transaction would then
    // be classified against it.
    for (const nonce of ['', '0x10', ' 5 ']) {
      const { fetch } = answering(() => ({
        status: 200,
        body: { threshold: 2, nonce },
      }));

      const found = await SafeApi.create(
        SERVICE,
        wallet('0x6080'),
        ADDRESS,
        fetch
      );

      expect(found._unsafeUnwrapErr().kind).toBe('unidentifiedContract');
    }
  });

  it('reads each nonce the way its own endpoint sends it', async () => {
    // /safes/ writes the nonce as a decimal string and /multisig-transactions/
    // as a number. Reading either as the other turns every live multisig into
    // a service that cannot answer, and so into an ordinary wallet.
    const { fetch } = answering((url) =>
      url.endsWith(`/safes/${ADDRESS}/`)
        ? { status: 200, body: { threshold: 2, nonce: '8' } }
        : TX({ nonce: 8 })
    );
    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080'),
      ADDRESS,
      fetch
    );

    expect(
      (await found._unsafeUnwrap().getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({ status: 'pending' });
  });

  it('reads a transaction the owners are still signing', async () => {
    const { safe } = await api(() => TX({ nonce: 5, isExecuted: false }), {
      nonce: 5,
    });

    expect((await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()).toEqual({
      status: 'pending',
      safeTxHash: SAFE_TX_HASH,
      received: 2,
      required: 2,
    });
  });

  it('reads a transaction whose nonce another one took as replaced', async () => {
    // Safe marks the loser in no way at all: it keeps every confirmation it
    // had and reads exactly like one still waiting to be sent. Naming the
    // transaction that spent the nonce is what settles it.
    const { safe } = await api(
      (url) =>
        isNonceQuery(url)
          ? TOOK_NONCE(OTHER_TX_HASH)
          : TX({ nonce: 5, isExecuted: false }),
      { nonce: 6 }
    );

    expect((await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()).toEqual({
      status: 'replaced',
      safeTxHash: SAFE_TX_HASH,
      received: 2,
      required: 2,
    });
  });

  it('does not read its own execution as a replacement', async () => {
    // The execution lands between the two reads one classification makes.
    // Whichever is read first is the stale one, and only the nonce read moving
    // is indistinguishable from another transaction having taken it.
    let reads = 0;
    let executed = false;
    const { fetch } = answering((url) => {
      const before = executed;
      // The owners execute right after the first of the pair is answered.
      if (++reads === 2) executed = true;
      if (url.endsWith(`/safes/${ADDRESS}/`)) {
        return {
          status: 200,
          body: { threshold: 2, nonce: before ? '6' : '5' },
        };
      }
      return TX({
        nonce: 5,
        isExecuted: before,
        isSuccessful: before ? true : null,
        transactionHash: before ? HASH : null,
      });
    });
    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080'),
      ADDRESS,
      fetch
    );
    const safe = found._unsafeUnwrap();

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'executed',
    });
  });

  it('does not read a differently cased answer as a replacement', async () => {
    // Both endpoints name the same transaction; only the case differs. The
    // parser accepts either case, so the comparison must too: replaced is
    // terminal, and this transaction executed.
    const UPPERCASED = ('0x' + 'B'.repeat(64)) as `0x${string}`;
    const { safe } = await api(
      (url) =>
        isNonceQuery(url)
          ? TOOK_NONCE(UPPERCASED)
          : TX({ nonce: 5, isExecuted: false }),
      { nonce: 6 }
    );

    expect((await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()).toEqual({
      status: 'pending',
      safeTxHash: SAFE_TX_HASH,
      received: 2,
      required: 2,
    });
  });

  it('reads the threshold as freshly as the nonce', async () => {
    // Owners come and go over a days-long signing, and the read that fetches
    // the nonce carries the threshold anyway.
    let threshold = 2;
    const { fetch } = answering((url) =>
      url.endsWith(`/safes/${ADDRESS}/`)
        ? { status: 200, body: { threshold, nonce: '5' } }
        : TX({})
    );
    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080'),
      ADDRESS,
      fetch
    );
    const safe = found._unsafeUnwrap();
    threshold = 3;

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      required: 3,
    });
  });

  it('reads both of two live transactions at one nonce as pending', async () => {
    // Two proposals can contest a nonce, and until one executes both can still
    // run. Only the multisig having moved past the nonce settles it, so the
    // presence of a rival says nothing.
    const { safe } = await api(() => TX({ nonce: 8, isExecuted: false }), {
      nonce: 8,
    });

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'pending',
    });
  });

  it('reads a fully signed transaction that lost its nonce as replaced', async () => {
    // A rejection is an ordinary transaction at the same nonce, so the loser
    // keeps every signature it had. Read as pending it would say "2 of 2
    // signed, awaiting execution" for ever.
    const { safe } = await api(
      (url) =>
        isNonceQuery(url)
          ? TOOK_NONCE(OTHER_TX_HASH)
          : TX({ nonce: 7, isExecuted: false, confirmations: [{}, {}] }),
      { nonce: 8 }
    );

    expect((await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()).toEqual({
      status: 'replaced',
      safeTxHash: SAFE_TX_HASH,
      received: 2,
      required: 2,
    });
  });

  it('waits while Safe has yet to record what spent the nonce', async () => {
    // The gap this closes: the nonce comes from the chain and moves the moment
    // a transaction executes, while the executed flag waits on Safe's indexer.
    // Measured at 9 seconds apart. In between, a transaction that succeeded
    // reads exactly like one another took the nonce from, and replaced is
    // terminal.
    const { safe } = await api(
      (url) =>
        isNonceQuery(url) ? TOOK_NONCE() : TX({ nonce: 5, isExecuted: false }),
      { nonce: 6 }
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'pending',
    });
  });

  it('waits when the nonce was spent by this transaction', async () => {
    // Safe recorded the execution in the list before the record itself.
    const { safe } = await api(
      (url) =>
        isNonceQuery(url)
          ? TOOK_NONCE(SAFE_TX_HASH)
          : TX({ nonce: 5, isExecuted: false }),
      { nonce: 6 }
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'pending',
    });
  });

  it('asks nothing more while the nonce can still be spent', async () => {
    const { safe, urls } = await api(() => TX({ nonce: 5 }), { nonce: 5 });

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'pending',
    });
    expect(urls.filter(isNonceQuery)).toEqual([]);
  });

  it('reads a rejection as the successful transaction it is', async () => {
    // Safe rejects by executing a 0-value call to itself at the same nonce.
    // Nothing marks it as a rejection; it succeeded, and it spent the nonce.
    const { safe } = await api(() =>
      TX({
        nonce: 7,
        isExecuted: true,
        isSuccessful: true,
        transactionHash: HASH,
      })
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'executed',
      succeeded: true,
    });
  });

  it('reads an executed transaction with its hash', async () => {
    const { safe } = await api(() =>
      TX({ isExecuted: true, isSuccessful: true, transactionHash: HASH })
    );

    expect((await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()).toEqual({
      status: 'executed',
      safeTxHash: SAFE_TX_HASH,
      transactionHash: HASH,
      succeeded: true,
      received: 2,
      required: 2,
    });
  });

  it('says nothing about an outcome Safe has not seen a receipt for', async () => {
    const { safe } = await api(() =>
      TX({ isExecuted: true, isSuccessful: null, transactionHash: HASH })
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'executed',
      succeeded: undefined,
    });
  });

  it('waits rather than believes an execution with no hash', async () => {
    // The multisig's nonce has moved past this transaction, as it always has
    // once the transaction executed. Only a missing executed flag may read
    // that as a replacement.
    const { safe } = await api(() => TX({ isExecuted: true }), { nonce: 6 });

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrap()
    ).toMatchObject({
      status: 'pending',
    });
  });

  it('refuses a record missing a field rather than defaulting it', async () => {
    // A response without one of the shape's fields is not an answer. A default
    // would hand the caller a state to wait on; a parse failure reads as the
    // service being unavailable, and is asked again.
    const { safe } = await api(() => {
      const { isExecuted: _dropped, ...rest } = TX({}).body;
      return { status: 200, body: rest };
    });

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrapErr().kind
    ).toBe('unavailable');
  });

  it('says a transaction Safe has not indexed is not found', async () => {
    const { safe } = await api(() => ({ status: 404 }));

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrapErr().kind
    ).toBe('notFound');
  });

  it('refuses a transaction that belongs to another multisig', async () => {
    // One service serves one chain, so this is a misconfiguration and asking
    // again will not fix it.
    const { safe } = await api(() =>
      TX({ safe: '0x' + '0'.repeat(36) + 'dead' })
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrapErr().kind
    ).toBe('wrongSafe');
  });

  it('refuses a record describing another proposal', async () => {
    // A record for a different proposal must never stand in for the one asked
    // about. Unavailable is what keeps the caller asking.
    const { safe } = await api(() =>
      TX({ safeTxHash: OTHER_TX_HASH, isExecuted: true, transactionHash: HASH })
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrapErr().kind
    ).toBe('unavailable');
  });

  it('reports a service that cannot answer', async () => {
    const { safe } = await api((url) =>
      url.includes('multisig-transactions') ? { status: 500 } : { status: 200 }
    );

    expect(
      (await safe.getTxFromHash(SAFE_TX_HASH))._unsafeUnwrapErr().kind
    ).toBe('unavailable');
  });

  it('counts an off-chain message against the threshold', async () => {
    // Safe fills preparedSignature from the first signature onward, so its
    // presence says nothing.
    const { safe } = await api(() => ({
      status: 200,
      body: { safe: ADDRESS, preparedSignature: '0xabcd', confirmations: [{}] },
    }));

    expect((await safe.getOffchainMessage(TEXT))._unsafeUnwrap()).toEqual({
      received: 1,
      required: 2,
      signature: '0xabcd',
    });
  });

  it('answers no signature when Safe holds none yet', async () => {
    // The schema declares preparedSignature nullable, and confirmations
    // neither nullable nor absent.
    const { safe } = await api(() => ({
      status: 200,
      body: { safe: ADDRESS, preparedSignature: null, confirmations: [] },
    }));

    expect((await safe.getOffchainMessage(TEXT))._unsafeUnwrap()).toEqual({
      received: 0,
      required: 2,
      signature: undefined,
    });
  });

  it('says a message nobody proposed is not found', async () => {
    const { safe } = await api(() => ({ status: 404 }));

    expect((await safe.getOffchainMessage(TEXT))._unsafeUnwrapErr().kind).toBe(
      'notFound'
    );
  });

  it('finds an on-chain signing by its calldata', async () => {
    const data = encodeFunctionData({
      abi: [
        {
          name: 'signMessage',
          type: 'function',
          stateMutability: 'nonpayable',
          inputs: [{ name: '_data', type: 'bytes' }],
          outputs: [],
        },
      ] as const,
      functionName: 'signMessage',
      args: [hashMessage(MESSAGE)],
    });
    const { safe, urls } = await api(() => ({
      status: 200,
      body: {
        results: [{ safeTxHash: SAFE_TX_HASH, data, confirmations: [{}, {}] }],
      },
    }));

    // The id is what lets a caller link to this one rather than the queue.
    expect((await safe.getTxFromMessage(TEXT))._unsafeUnwrap()).toEqual({
      status: 'pending',
      safeTxHash: SAFE_TX_HASH,
      received: 2,
      required: 2,
    });
    // Only what can still execute, so the page is bounded however much history
    // the multisig has.
    expect(urls.some((u) => u.includes('nonce__gte='))).toBe(true);
  });

  it('ignores a pending transaction that signs something else', async () => {
    const { safe } = await api(() => ({
      status: 200,
      body: {
        results: [
          { safeTxHash: SAFE_TX_HASH, data: '0x85a5affe', confirmations: [{}] },
        ],
      },
    }));

    expect((await safe.getTxFromMessage(TEXT))._unsafeUnwrapErr().kind).toBe(
      'notFound'
    );
  });

  it('keys a typed-data message by its EIP-712 hash', async () => {
    // Safe files a message under its own hash of the signed hash, so a typed
    // message hashed as text would never be found.
    const typedData = {
      domain: { name: 'Example', chainId: 1 },
      types: { Note: [{ name: 'text', type: 'string' }] },
      primaryType: 'Note',
      message: { text: MESSAGE },
    } as const;
    const typed: SafeSignable = { kind: 'typed', typedData };
    const id = hashTypedData({
      domain: { chainId: 1, verifyingContract: ADDRESS },
      types: { SafeMessage: [{ name: 'message', type: 'bytes' }] },
      primaryType: 'SafeMessage',
      message: { message: hashTypedData(typedData) },
    });
    const asked: (readonly unknown[])[] = [];
    const { fetch, urls } = answering((url) =>
      url.endsWith(`/safes/${ADDRESS}/`)
        ? { status: 200, body: { threshold: 2, nonce: '5' } }
        : { status: 404 }
    );
    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080', async ({ args }) => {
        asked.push(args);
        return '0xffffffff';
      }),
      ADDRESS,
      fetch
    );
    const safe = found._unsafeUnwrap();

    await safe.getOffchainMessage(typed);
    await safe.isValidSignature(typed, '0x');

    expect(urls).toContain(`${SERVICE.txServiceUrl}/api/v1/messages/${id}/`);
    expect(asked).toEqual([[hashTypedData(typedData), '0x']]);
  });

  it.each([
    {
      name: 'accepts the EIP-1271 magic value',
      answer: async () => '0x1626ba7e',
      expected: true,
    },
    {
      name: 'reads any other answer as no',
      answer: async () => '0xffffffff',
      expected: false,
    },
    {
      name: 'reads a revert as no',
      answer: askNode(() => {
        throw Object.assign(new Error('reverted'), { code: 3, data: '0x' });
      }),
      expected: false,
    },
    {
      name: 'reads a revert inside a multicall as no',
      answer: askNode(
        () =>
          encodeFunctionResult({
            abi: multicall3Abi,
            functionName: 'aggregate3',
            result: [{ success: false, returnData: '0x' }],
          }),
        { multicall: true }
      ),
      expected: false,
    },
    {
      name: "reads a node's internal error as unavailable",
      answer: askNode(() => {
        throw Object.assign(new Error('Internal error'), { code: -32603 });
      }),
      expected: 'unavailable',
    },
    {
      name: "reads a node's internal error with details as unavailable",
      answer: askNode(() => {
        throw Object.assign(new Error('Internal error'), {
          code: -32603,
          data: 'timeout',
        });
      }),
      expected: 'unavailable',
    },
    {
      name: 'reads a node that did not answer as unavailable',
      answer: () => Promise.reject(new Error('node unreachable')),
      expected: 'unavailable',
    },
  ])('checks a signature with the multisig: $name', async (row) => {
    const signature = `0x${'11'.repeat(65)}` as const;
    const asked: (readonly unknown[])[] = [];
    const { fetch } = answering(() => ({
      status: 200,
      body: { threshold: 2, nonce: '5' },
    }));
    const found = await SafeApi.create(
      SERVICE,
      wallet('0x6080', ({ args }) => {
        asked.push(args);
        return row.answer();
      }),
      ADDRESS,
      fetch
    );

    const valid = await found._unsafeUnwrap().isValidSignature(TEXT, signature);

    expect(valid.isOk() ? valid.value : valid.error.kind).toBe(row.expected);
    expect(asked).toEqual([[hashMessage(MESSAGE), signature]]);
  });

  it('addresses the app by short name and checksum', async () => {
    const { safe } = await api(() => ({ status: 200 }));

    expect(safe.messagesUrl).toBe(
      `https://app.safe.example/transactions/messages?safe=eth:${ADDRESS}`
    );
    expect(safe.queueUrl).toBe(
      `https://app.safe.example/transactions/queue?safe=eth:${ADDRESS}`
    );
    expect(safe.txUrl('0xabc')).toContain(`id=multisig_${ADDRESS}_0xabc`);
  });
});
