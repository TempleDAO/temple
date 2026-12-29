import { backOff } from 'exponential-backoff';
import { err, ok, type Result } from 'neverthrow';
import type { Address, Hash, Hex } from 'viem';
import {
  encodeFunctionData,
  getAddress,
  hashMessage,
  hashTypedData,
  isAddress,
} from 'viem';
import { z } from 'zod';

import { isRevert } from 'utils/viem/errors';
import type { PublicClient } from 'utils/viem/types';
import { type LCAddress, lcAddress } from './address';
import {
  FetchError,
  type FetchFn,
  globalFetch,
  truncated,
  withTimeout,
} from './fetch';
import type {
  CreateSafeApiError,
  SafeApiError,
  SafeUnavailable,
  SafeMessage,
  SafeService,
  SafeSignable,
  SafeTx,
  SafePendingTx,
} from './types';

export interface SafeApi {
  /** The multisig this client speaks for, lower case. */
  address: LCAddress;

  /**
   * The Safe transaction details. A Safe answers writeContract
   * with one of these ids rather than a chain transaction hash.
   */
  getTxFromHash(safeTxHash: string): Promise<Result<SafeTx, SafeApiError>>;

  /**
   * The transaction that will record this message on chain, while the owners
   * are still signing it. A Safe configured to sign on chain answers a signature
   * request by proposing a transaction that delegatecalls SignMessageLib, so
   * it queues with the ordinary transactions and never appears as a message.
   *
   * Finds only one that can still execute; readMessageProgress also reads the
   * executed case.
   */
  getTxFromMessage: (
    signable: SafeSignable
  ) => Promise<Result<SafePendingTx, SafeApiError>>;

  /**
   * How far the owners have got signing this message off chain, and the joined
   * signature Safe has assembled from them so far. Safe holds both in its own
   * service and puts nothing on the chain, so no contract call finds them.
   */
  getOffchainMessage: (
    signable: SafeSignable
  ) => Promise<Result<SafeMessage, SafeApiError>>;

  /**
   * Whether the multisig accepts this signature for what was signed, under
   * EIP-1271. A revert or an empty answer is false; a node that did not
   * answer is unavailable.
   */
  isValidSignature: (
    signable: SafeSignable,
    signature: Hex
  ) => Promise<Result<boolean, SafeUnavailable>>;

  /** The Safe app page for one transaction, where an owner signs or sends it. */
  txUrl(safeTxHash: string): string;

  /**
   * The Safe app page listing messages awaiting signatures. Safe gives a
   * message no page of its own, so this is as close as an owner can be sent.
   */
  messagesUrl: string;

  /** The Safe app page listing transactions awaiting signatures. */
  queueUrl: string;
}

/** One transaction as Safe reports it, before the nonce decides its status. */
export interface RawTx {
  safeTxHash: Hash;
  received: number;
  nonce: number;
  executed: boolean;
  transactionHash: Hash | undefined;
  succeeded: boolean | undefined;
}

/** Safe's record of one multisig's transactions. */
interface SafeTxs {
  getTx(safeTxHash: string): Promise<Result<RawTx, SafeApiError>>;

  /**
   * Which transaction spent a nonce, or undefined while Safe's indexer has yet
   * to record one.
   */
  getExecutedAtNonce(
    nonce: number
  ): Promise<Result<Hash | undefined, SafeApiError>>;
}

// Safe marks the v1 reads of transactions as deprecated, but not those of a
// Safe or its messages.
const txsUrl = (service: SafeService) => `${service.txServiceUrl}/api/v2`;

/**
 * Reads transactions without first looking the multisig up, for a wallet
 * already known to be one. Turn retries off for a caller that polls: they
 * hold up its cancellation and use up Safe's monthly limit.
 */
export function createSafeTxs(
  service: SafeService,
  wallet: Address,
  retries: boolean,
  fetchFn?: FetchFn
): SafeTxs {
  const api = txsUrl(service);
  const get = withTimeout(fetchFn ?? globalFetch);
  const address = lcAddress(wallet);

  return {
    getTx: async (safeTxHash) => {
      const held = await ask(
        () =>
          getTx(get, `${api}/multisig-transactions/${safeTxHash}/`, address),
        retries
      );
      if (held.isErr()) return err(held.error);
      const raw = held.value;
      // Check it is the proposal asked about. A different one is a wrong
      // answer, so report unavailable and let the caller ask again.
      if (raw.safeTxHash.toLowerCase() !== safeTxHash.toLowerCase()) {
        return err({
          kind: 'unavailable',
          cause: new Error(
            `safe answered for proposal ${raw.safeTxHash}, not ${safeTxHash}`
          ),
        });
      }
      return ok(raw);
    },

    getExecutedAtNonce: (nonce) =>
      ask(
        () =>
          getExecutedAtNonce(
            get,
            `${api}/safes/${getAddress(wallet)}/multisig-transactions/?nonce=${nonce}&executed=true&limit=1`
          ),
        retries
      ),
  };
}

export const SafeApi = {
  create: createSafeApi,
};

export async function createSafeApi(
  service: SafeService,
  client: PublicClient,
  wallet: Address,
  fetchFn?: FetchFn
): Promise<Result<SafeApi, CreateSafeApiError>> {
  const api = `${service.txServiceUrl}/api/v1`;
  const get = withTimeout(fetchFn ?? globalFetch);
  const txs = createSafeTxs(service, wallet, true, fetchFn);

  const code = await isContract(client, wallet);
  if (code.isErr()) return err(code.error);
  if (!code.value) return err({ kind: 'notASafe' });

  const address = lcAddress(wallet);
  const checksummed = getAddress(wallet);
  // Every path segment in Safe's API takes the EIP-55 checksummed form. Send the lower case
  // one and the service answers 422, which reads as a failure rather than as
  // "no such Safe".
  const found = await ask(() => getSafeInfo(get, safeUrl(api, checksummed)));
  if (found.isErr()) {
    // A deployment that has never heard of the address is how it says the
    // wallet is not one of its multisigs.
    if (found.error.kind === 'notFound') return err({ kind: 'notASafe' });
    // The service didn't answer, but the chain can still rule a Safe out.
    if (await lacksThreshold(client, wallet)) return err({ kind: 'notASafe' });
    return err({ kind: 'unidentifiedContract', cause: found.error.cause });
  }
  const required = found.value.threshold;

  // The threshold as it stands, and the next nonce this multisig will spend.
  // Safe spends nonces in order, so anything below has had its nonce taken and
  // can never execute. Read fresh each time, since every execution moves it.
  async function infoNow(): Promise<Result<SafeInfo, SafeApiError>> {
    return ask(() => getSafeInfo(get, safeUrl(api, checksummed)));
  }

  // Safe published schema (assumes all chains are the same as Eth mainnet):
  // https://api.safe.global/tx-service/eth/schema
  const safe: SafeApi = {
    address,

    getTxFromHash: async (safeTxHash) => {
      const info = await infoNow();
      if (info.isErr()) return err(info.error);
      const held = await txs.getTx(safeTxHash);
      if (held.isErr()) return err(held.error);
      const raw = held.value;
      const confirmations = {
        received: raw.received,
        required: info.value.threshold,
      };

      if (raw.executed && raw.transactionHash) {
        return ok({
          status: 'executed',
          safeTxHash: raw.safeTxHash,
          transactionHash: raw.transactionHash,
          succeeded: raw.succeeded,
          ...confirmations,
        });
      }

      // Safe writes the executed flag and the hash together, so a flag with no
      // hash is a record caught mid-write.
      //
      // Safe spends nonces in order, so a nonce below the multisig's own has
      // been spent and this transaction can never execute. That alone does not
      // say by what. The service reports the multisig's nonce ahead of the
      // proposal's executed flag, by 9 seconds in one case measured live, so a
      // transaction that has just executed reads exactly like a replaced one.
      // Only naming the transaction that took the nonce tells them apart.
      if (!raw.executed && raw.nonce < info.value.nonce) {
        const took = await txs.getExecutedAtNonce(raw.nonce);
        if (took.isErr()) return err(took.error);
        // Nothing executed on record yet, so the indexer is behind on whatever
        // did. Wait: the next read names it, and it may well be this one.
        if (
          took.value !== undefined &&
          took.value.toLowerCase() !== raw.safeTxHash.toLowerCase()
        ) {
          return ok({
            status: 'replaced',
            safeTxHash: raw.safeTxHash,
            ...confirmations,
          });
        }
      }

      return ok({
        status: 'pending',
        safeTxHash: raw.safeTxHash,
        ...confirmations,
      });
    },

    getTxFromMessage: async (signable) => {
      // Ask only for what can still execute, which keeps this to one page
      // whatever the multisig's history. A queue holding more than 100
      // executable proposals pushes the signing transaction off the page,
      // which reads as notFound. Check any filter you add against the
      // service: it ignores names it does not know instead of rejecting them,
      // so a typo silently widens the query.
      const info = await infoNow();
      if (info.isErr()) return err(info.error);
      const held = await ask(() =>
        getSignMessageTx(
          get,
          `${txsUrl(service)}/safes/${checksummed}/multisig-transactions/?executed=false&nonce__gte=${info.value.nonce}&limit=100`,
          signMessageCalldata(signedHash(signable))
        )
      );
      return held.map(
        (t): SafePendingTx => ({
          status: 'pending',
          safeTxHash: t.safeTxHash,
          received: t.received,
          required: info.value.threshold,
        })
      );
    },

    getOffchainMessage: async (signable) => {
      const held = await ask(() =>
        getMessage(
          get,
          `${api}/messages/${messageHash(service.chainId, checksummed, signedHash(signable))}/`,
          address
        )
      );
      return held.map((m) => ({
        received: m.received,
        required,
        signature: m.signature,
      }));
    },

    isValidSignature: (signable, signature) =>
      isValidSignature(client, wallet, signedHash(signable), signature),

    txUrl: (safeTxHash) =>
      `${service.appUrl}/transactions/tx?safe=${service.shortName}:${checksummed}&id=multisig_${checksummed}_${safeTxHash}`,

    messagesUrl: `${service.appUrl}/transactions/messages?safe=${service.shortName}:${checksummed}`,

    queueUrl: `${service.appUrl}/transactions/queue?safe=${service.shortName}:${checksummed}`,
  };
  return ok(safe);
}

const SAFE_THRESHOLD = [
  {
    name: 'getThreshold',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

// Every Safe answers getThreshold, so a contract that reverts or returns
// nothing isn't one. A failed read or any other answer rules nothing out.
async function lacksThreshold(
  client: PublicClient,
  address: Address
): Promise<boolean> {
  try {
    await client.readContract({
      address,
      abi: SAFE_THRESHOLD,
      functionName: 'getThreshold',
    });
    return false;
  } catch (cause: unknown) {
    return isRevert(cause);
  }
}

const safeUrl = (api: string, checksummed: string) =>
  `${api}/safes/${checksummed}/`;

/**
 * Runs one read, retrying a server fault unless retries is off. A failure that
 * outlasts them is reported as unavailable, never as notFound, which means Safe
 * holds no record.
 *
 * A 429 may be Safe's per-second limit, which a short retry clears, or its
 * monthly one, which it doesn't.
 */
async function ask<T, E extends SafeApiError>(
  read: () => Promise<Result<T, E>>,
  retries = true
): Promise<Result<T, E | SafeUnavailable>> {
  try {
    return await backOff(
      () =>
        backOff(
          async () => {
            const r = await read();
            // backOff decides by catching, so throw the one kind worth another
            // attempt. notFound and wrongSafe return as they are.
            if (r.isErr()) {
              const e: SafeApiError = r.error;
              if (e.kind === 'unavailable') throw e.cause;
            }
            return r;
          },
          {
            retry: (e: unknown, attempt: number) => {
              if (!(e instanceof FetchError)) return false;
              const status = e.httpStatus;
              if (status >= 500 && status < 600) {
                console.warn(`safe answered ${status}, attempt ${attempt}`);
                return true;
              }
              return false;
            },
            numOfAttempts: retries ? 5 : 1,
          }
        ),
      {
        retry: (e: unknown) => e instanceof FetchError && e.httpStatus === 429,
        startingDelay: 500,
        jitter: 'full',
        numOfAttempts: retries ? 3 : 1,
      }
    );
  } catch (cause: unknown) {
    return err({ kind: 'unavailable', cause });
  }
}

/**
 * Reads one answer into its own shape. A body that does not parse throws out
 * of here into ask, which reports it as unavailable, because a record of the
 * wrong shape is not an answer to wait on.
 */
async function body<T>(
  resp: Response,
  call: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): Promise<Result<T, SafeUnavailable>> {
  if (!resp.ok) {
    const text = await resp.text();
    return err({
      kind: 'unavailable',
      cause: new FetchError(
        resp.status,
        `safe.${call} failed with status: ${resp.status}, body: ${truncated(text)}`
      ),
    });
  }
  return ok(schema.parse(await resp.json()));
}

const zHex = z.custom<Hex>(
  (v) => typeof v === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(v),
  'expected 0x hex bytes'
);

const zHash = z.custom<Hash>(
  (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v),
  'expected a 32-byte hash'
);

const zLcAddress = z
  .custom<Address>(
    (v) => typeof v === 'string' && isAddress(v, { strict: false }),
    'expected an address'
  )
  .transform(lcAddress);

// The service writes a nonce as a decimal string. Number() alone would take ''
// and '0x10' as well.
const zNonce = z
  .string()
  .regex(/^[0-9]+$/, 'expected a nonce')
  .transform(Number);

const zSafeInfo = z.object({
  threshold: z.number(),
  nonce: zNonce,
});

interface SafeInfo {
  threshold: number;
  nonce: number;
}

/**
 * How many owners must sign, and the next nonce the multisig will spend.
 * notFound for an address this deployment lacks.
 */
async function getSafeInfo(
  get: Get,
  url: string
): Promise<Result<SafeInfo, { kind: 'notFound' } | SafeUnavailable>> {
  const resp = await get(url);
  if (resp.status === 404) return err({ kind: 'notFound' });
  return body(resp, 'getSafeInfo', zSafeInfo);
}

// The single call every read makes. Tests supply their own and answer it
// without a network.
type Get = (url: string) => Promise<Response>;

// Safe sends every one of these on every transaction, using null for the ones
// an unexecuted transaction has no value for. A record missing one is not this
// shape: the parse fails loudly into unavailable, where a default would hand
// the caller a wrong answer to wait on.
const zTx = z.object({
  safe: zLcAddress,
  safeTxHash: zHash,
  nonce: zNonce,
  isExecuted: z.boolean(),
  transactionHash: zHash.nullable(), // observations show nulls, even though the schema says non-nullable
  isSuccessful: z.boolean().nullable(),
  confirmations: z.array(z.unknown()),
});

async function getTx(
  get: Get,
  url: string,
  address: LCAddress
): Promise<Result<RawTx, SafeApiError>> {
  const resp = await get(url);
  if (resp.status === 404) return err({ kind: 'notFound' });
  return (await body(resp, 'getTx', zTx)).andThen((tx) => {
    // This answer decides whether the owners rejected the proposal, so check
    // it describes the multisig we asked about.
    if (tx.safe !== address) {
      return err<RawTx, SafeApiError>({
        kind: 'wrongSafe',
        answeredFor: tx.safe,
      });
    }
    return ok({
      safeTxHash: tx.safeTxHash,
      received: tx.confirmations.length,
      nonce: tx.nonce,
      executed: tx.isExecuted,
      transactionHash: tx.transactionHash ?? undefined,
      succeeded: tx.isSuccessful ?? undefined,
    });
  });
}

const zMessage = z.object({
  safe: zLcAddress,
  confirmations: z.array(z.unknown()),
  preparedSignature: zHex.nullable(),
});

type GetMessageRes = { received: number; signature: Hex | undefined };

async function getMessage(
  get: Get,
  url: string,
  address: LCAddress
): Promise<Result<GetMessageRes, SafeApiError>> {
  const resp = await get(url);
  if (resp.status === 404) return err({ kind: 'notFound' });
  return (await body(resp, 'getMessage', zMessage)).andThen((held) => {
    if (held.safe !== address) {
      return err<GetMessageRes, SafeApiError>({
        kind: 'wrongSafe',
        answeredFor: held.safe,
      });
    }
    return ok({
      received: held.confirmations.length,
      signature: held.preparedSignature ?? undefined,
    });
  });
}

const zPending = z.object({
  results: z.array(
    z.object({
      safeTxHash: zHash,
      data: z.string().nullable(),
      confirmations: z.array(z.unknown()),
    })
  ),
});

async function getSignMessageTx(
  get: Get,
  url: string,
  calldata: string
): Promise<Result<{ safeTxHash: Hash; received: number }, SafeApiError>> {
  const resp = await get(url);
  return (await body(resp, 'getSignMessageTx', zPending)).andThen((page) => {
    const held = page.results.find((t) => t.data?.toLowerCase() === calldata);
    return held === undefined
      ? err<{ safeTxHash: Hash; received: number }, SafeApiError>({
          kind: 'notFound',
        })
      : ok({
          safeTxHash: held.safeTxHash,
          received: held.confirmations.length,
        });
  });
}

const zExecutedAtNonce = z.object({
  results: z.array(z.object({ safeTxHash: zHash })),
});

/**
 * Which transaction spent a nonce, or undefined while Safe's indexer has yet
 * to record one. The service ignores a filter name it does not know rather
 * than rejecting it, so check any you add against the schema: a typo widens
 * the query and this would answer for the wrong nonce.
 */
async function getExecutedAtNonce(
  get: Get,
  url: string
): Promise<Result<Hash | undefined, SafeApiError>> {
  const resp = await get(url);
  return (await body(resp, 'getExecutedAtNonce', zExecutedAtNonce)).map(
    (page) => page.results[0]?.safeTxHash
  );
}

const SIGN_MESSAGE_LIB = [
  {
    name: 'signMessage',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: '_data', type: 'bytes' }],
    outputs: [],
  },
] as const;

// The hash a signer signs, which every Safe record of the message is keyed by.
function signedHash(signable: SafeSignable): Hash {
  switch (signable.kind) {
    case 'text':
      return hashMessage(signable.text);
    case 'typed':
      return hashTypedData(signable.typedData);
  }
}

// SignMessageLib sits at a different address per Safe version and chain, so
// match on the call instead. No other transaction carries this message hash.
function signMessageCalldata(signedHash: Hash): string {
  return encodeFunctionData({
    abi: SIGN_MESSAGE_LIB,
    functionName: 'signMessage',
    args: [signedHash],
  }).toLowerCase();
}

/**
 * The id Safe files a message under. An EIP-712 hash of its own over the
 * hash a signer signs, with the multisig and chain in the domain so the
 * same hash signed elsewhere gets a different id.
 */
function messageHash(
  chainId: number,
  verifyingContract: Address,
  signedHash: Hash
): Hash {
  return hashTypedData({
    domain: { chainId, verifyingContract },
    types: { SafeMessage: [{ name: 'message', type: 'bytes' }] },
    primaryType: 'SafeMessage',
    message: { message: signedHash },
  });
}

const EIP1271_MAGIC_VALUE = '0x1626ba7e';

const IERC1271 = [
  {
    name: 'isValidSignature',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'hash', type: 'bytes32' },
      { name: 'signature', type: 'bytes' },
    ],
    outputs: [{ name: '', type: 'bytes4' }],
  },
] as const;

async function isValidSignature(
  client: PublicClient,
  address: Address,
  signedHash: Hash,
  signature: Hex
): Promise<Result<boolean, SafeUnavailable>> {
  try {
    const result = await client.readContract({
      address,
      abi: IERC1271,
      functionName: 'isValidSignature',
      args: [signedHash, signature],
    });
    return ok(result === EIP1271_MAGIC_VALUE);
  } catch (cause: unknown) {
    // A Safe that rejects the signature reverts, and a wallet without the
    // function returns nothing. Both mean no. Anything else means the node
    // never answered, which is not the same and must not read as a no.
    if (isRevert(cause)) return ok(false);
    return err({ kind: 'unavailable', cause });
  }
}

const EIP7702_DESIGNATOR = '0xef0100';

// An account delegated under EIP-7702 holds code and still signs, so it
// answers false.
async function isContract(
  client: PublicClient,
  address: Address
): Promise<Result<boolean, SafeUnavailable>> {
  try {
    const code = await client.getCode({ address });
    if (code === undefined || code === '0x') return ok(false);
    return ok(!code.startsWith(EIP7702_DESIGNATOR));
  } catch (cause: unknown) {
    return err({ kind: 'unavailable', cause });
  }
}
