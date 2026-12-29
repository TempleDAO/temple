import {
  type Address,
  type Hash,
  parseAbi,
  toEventSelector,
  type TransactionReceipt,
} from 'viem';
import { getAppConfig } from 'constants/config';
import { isRevert } from 'utils/viem/errors';
import { waitForReceipt } from 'utils/viem/receipt';
import { sleep } from 'utils/viem/sleep';
import type { PublicClient } from 'utils/viem/types';
import { createSafeTxs, type RawTx } from './api';
import { FetchError } from './fetch';
import { type SafeApiError, safeMsigService } from './types';

const safeAbi = parseAbi([
  'function getThreshold() view returns (uint256)',
  'function nonce() view returns (uint256)',
]);

// how often to look on chain for the owners' execution: often at first
const POLL_MS = 10_000;
const SLOW_POLL_MS = 60_000;
const SLOW_AFTER_MS = 5 * 60_000;
// Safe's service said too many requests: wait this long before asking again
const RATE_LIMITED_POLL_MS = 60_000;
// Safe's service allows 5,000 requests a month without a key: while a proposal
// waits, ask less and less often, down to this
const SERVICE_MAX_POLL_MS = 60 * 60_000;
// the same topic whether or not a Safe's version indexes txHash
const EXECUTION_FAILURE = toEventSelector('ExecutionFailure(bytes32,uint256)');

const EXECUTED_BUT_FAILED =
  'Your Safe executed the transaction, but it failed.';
// Reverted or replaced in the executor's wallet, the Safe's nonce is unused and
// the signed proposal can still execute. Under 120 characters each: the
// notification cuts longer ones.
const MAY_STILL_EXECUTE =
  'It may still be in your Safe: check there before you try again.';

const isRateLimited = (e: SafeApiError) =>
  e.kind === 'unavailable' &&
  e.cause instanceof FetchError &&
  e.cause.httpStatus === 429;

/**
 * Whether an account is a Safe. A failed read throws, so a Safe can't be taken
 * for an ordinary wallet.
 */
export const isSafe = async (
  client: PublicClient,
  account: Address
): Promise<boolean> => {
  const code = await client.getCode({ address: account });
  if (code === undefined || code === '0x') return false;
  try {
    await client.readContract({
      address: account,
      abi: safeAbi,
      functionName: 'getThreshold',
    });
    return true;
  } catch (err) {
    if (isRevert(err)) return false;
    throw err;
  }
};

// A Safe can catch a failed call to pay its executor, leaving the receipt a
// success: its ExecutionFailure event says so. Given a safeTxHash, only that
// proposal's event counts, as one transaction can execute several.
const throwIfFailed = (
  receipt: TransactionReceipt,
  safe: Address,
  safeTxHash = ''
) => {
  if (receipt.status === 'reverted')
    throw new Error(`The transaction failed. ${MAY_STILL_EXECUTE}`);
  const failedInside = receipt.logs.some(
    (l) =>
      l.address.toLowerCase() === safe.toLowerCase() &&
      l.topics[0] === EXECUTION_FAILURE &&
      `${l.topics.join()}${l.data}`.includes(safeTxHash.slice(2))
  );
  if (failedInside) throw new Error(EXECUTED_BUT_FAILED);
};

/**
 * A Safe answers a transaction request with its proposal's safeTxHash, which
 * never resolves as a chain transaction, or with the transaction's own hash if
 * it executed at once. Waits until it's executed, then answers the receipt.
 * Throws if it failed, or if the owners replaced or removed the proposal.
 * Owners can take days, so there is no timeout: only the signal stops the wait
 * early, and the proposal then stays in Safe. A failed read never ends it.
 */
export const waitForSafeExecution = async (
  client: PublicClient,
  safe: Address,
  safeTxOrTxHash: Hash,
  signal: AbortSignal
): Promise<TransactionReceipt> => {
  const chain = getAppConfig().chains.find((c) => c.id === client.chain.id);
  const txs =
    chain &&
    createSafeTxs(safeMsigService(chain.id, chain.safeShortName), safe, false);
  const hash = safeTxOrTxHash.toLowerCase() as Hash;
  const isNonceUsed = async (nonce: number): Promise<boolean> => {
    try {
      const next = await client.readContract({
        address: safe,
        abi: safeAbi,
        functionName: 'nonce',
      });
      return next > BigInt(nonce);
    } catch {
      return false;
    }
  };

  const started = Date.now();
  let proposal: RawTx | undefined;
  let timesMissing = 0;
  let askServiceAt = started;
  let executedIn: Hash | undefined;
  for (;;) {
    signal.throwIfAborted();
    let pollMs =
      Date.now() - started < SLOW_AFTER_MS || executedIn
        ? POLL_MS
        : SLOW_POLL_MS;

    if (executedIn) {
      const receipt = await client
        .getTransactionReceipt({ hash: executedIn })
        .catch(() => null);
      if (receipt) {
        throwIfFailed(receipt, safe, hash);
        return receipt;
      }
    } else {
      if (!proposal) {
        const sent = await client.getTransaction({ hash }).catch(() => null);
        if (sent) {
          const receipt = await waitForReceipt(client, hash, {
            signal,
            tx: sent,
          });
          if (!receipt)
            throw new Error(
              `The transaction was replaced in the wallet. ${MAY_STILL_EXECUTE}`
            );
          throwIfFailed(receipt, safe);
          return receipt;
        }
      }
      // the nonce is used once the owners execute this proposal, or another
      // in its place: only then does the service have something new to say
      const nonceUsed = !!proposal && (await isNonceUsed(proposal.nonce));
      let error: SafeApiError | undefined;
      if (txs && proposal && nonceUsed) {
        const tx = await txs.getTx(hash);
        if (tx.isOk()) proposal = tx.value;
        if (tx.isErr() && tx.error.kind !== 'notFound') error = tx.error;
        else if (tx.isErr() || !tx.value.executed) {
          const took = await txs.getExecutedAtNonce(proposal.nonce);
          if (took.isErr()) error = took.error;
          // none yet: the service can lag the chain
          else if (took.value && took.value.toLowerCase() !== hash)
            throw new Error(
              'Your Safe replaced this transaction with another. Start it again.'
            );
        }
      } else if (txs && Date.now() >= askServiceAt) {
        const tx = await txs.getTx(hash);
        askServiceAt =
          Date.now() + Math.min(Date.now() - started, SERVICE_MAX_POLL_MS);
        if (tx.isOk()) {
          proposal = tx.value;
          timesMissing = 0;
        } else if (tx.error.kind === 'notFound' && proposal) {
          // an owner deleted it, which uses no nonce. Ask twice to be sure.
          timesMissing += 1;
          if (timesMissing > 1)
            throw new Error(
              'This transaction was removed from your Safe. Start it again.'
            );
          askServiceAt = 0;
        } else error = tx.error;
      }
      if (error && isRateLimited(error)) {
        pollMs = RATE_LIMITED_POLL_MS;
        askServiceAt = 0;
      }
      if (proposal?.executed && proposal.transactionHash) {
        if (proposal.succeeded === false) throw new Error(EXECUTED_BUT_FAILED);
        executedIn = proposal.transactionHash;
        continue;
      }
    }
    await sleep(pollMs, signal);
  }
};
