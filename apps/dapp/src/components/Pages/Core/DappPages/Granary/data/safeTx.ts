import { type BigNumber, Contract, providers, utils } from 'ethers';
import { getAppConfig } from 'constants/config';
import { isRevert } from 'utils/ethers';

// how often to look on chain for the owners' execution: often at first
const POLL_MS = 10_000;
const SLOW_POLL_MS = 60_000;
const SLOW_AFTER_MS = 5 * 60_000;
// Safe's service said too many requests: wait this long before asking again
const RATE_LIMITED_POLL_MS = 60_000;
// Safe's service allows 5,000 requests a month without a key: while a proposal
// waits, ask less and less often, down to this
const SERVICE_MAX_POLL_MS = 60 * 60_000;
// how long one attempt watches a sent transaction before starting afresh
const SENT_ATTEMPT_MS = 60_000;

// the same topic whether or not a Safe's version indexes txHash
const EXECUTION_FAILURE = utils.id('ExecutionFailure(bytes32,uint256)');

const EXECUTED_BUT_FAILED =
  'Your Safe executed the transaction, but it failed.';
// Reverted or replaced in the executor's wallet, the Safe's nonce is unused and
// the signed proposal can still execute. Under 120 characters each: the
// notification cuts longer ones.
const MAY_STILL_EXECUTE =
  'It may still be in your Safe: check there before you try again.';

type SafeTx = {
  safe: string;
  safeTxHash: string;
  nonce: string;
  isExecuted: boolean;
  isSuccessful: boolean | null;
  transactionHash: string | null;
};

// never throws: status 0 when the service couldn't be asked
const fetchFromSafeService = async <T>(
  url: string
): Promise<{ status: number; body?: T }> => {
  try {
    const resp = await fetch(url);
    return {
      status: resp.status,
      body: resp.ok ? await resp.json() : undefined,
    };
  } catch {
    return { status: 0 };
  }
};

export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    // an aborted signal doesn't fire 'abort' again
    if (signal?.aborted) return reject(signal.reason);
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });

/**
 * A Safe's signing threshold; undefined for any other wallet. A failed read
 * throws, so a Safe can't be taken for an ordinary wallet.
 */
export const getSafeThreshold = async (
  walletAddress: string,
  provider: providers.Provider
): Promise<number | undefined> => {
  if ((await provider.getCode(walletAddress)) === '0x') return undefined;
  try {
    const safe = new Contract(
      walletAddress,
      ['function getThreshold() view returns (uint256)'],
      provider
    );
    return ((await safe.getThreshold()) as BigNumber).toNumber();
  } catch (err) {
    if (isRevert(err)) return undefined;
    throw err;
  }
};

// A Safe can catch a failed call to pay its executor, leaving the receipt a
// success: its ExecutionFailure event says so. Given a safeTxHash, only that
// proposal's event counts, as one transaction can execute several.
const throwIfFailed = (
  receipt: providers.TransactionReceipt,
  safe: string,
  safeTxHash = ''
) => {
  if (receipt.status === 0)
    throw new Error(`The transaction failed. ${MAY_STILL_EXECUTE}`);
  const failedInside = receipt.logs.some(
    (l) =>
      l.address.toLowerCase() === safe.toLowerCase() &&
      l.topics[0] === EXECUTION_FAILURE &&
      `${l.topics.join()}${l.data}`.includes(safeTxHash.slice(2))
  );
  if (failedInside) throw new Error(EXECUTED_BUT_FAILED);
};

// Waits for a transaction already sent to the chain. One sped up in the wallet
// rejects with ethers' TRANSACTION_REPLACED, its reason 'repriced'.
const waitForSentTx = async (
  safe: string,
  tx: providers.TransactionResponse,
  provider: providers.BaseProvider,
  signal?: AbortSignal
) => {
  let startBlock: number | undefined;
  const attempt = async () => {
    // look for a replacement from the last block seen without one, less a few
    // as the RPC's nodes can be a little apart
    const block = await provider.getBlockNumber();
    const count = await provider.getTransactionCount(tx.from);
    if (startBlock === undefined || count <= tx.nonce)
      startBlock = Math.max(block - 5, 0);
    return provider._waitForTransaction(tx.hash, 1, SENT_ATTEMPT_MS, {
      data: tx.data,
      from: tx.from,
      nonce: tx.nonce,
      to: tx.to ?? '',
      value: tx.value,
      startBlock,
    });
  };
  for (;;) {
    const receipt = await Promise.race([
      attempt(),
      sleep(SENT_ATTEMPT_MS, signal),
    ]).catch((err) => {
      if (err?.code === 'TRANSACTION_REPLACED') {
        if (err.reason !== 'repriced')
          throw new Error(
            `The transaction was replaced in the wallet. ${MAY_STILL_EXECUTE}`
          );
        throwIfFailed(err.receipt, safe);
        throw err;
      }
      // timed out or a failed read: the transaction is sent, so look again
      return undefined;
    });
    if (receipt) {
      throwIfFailed(receipt, safe);
      return receipt;
    }
    await sleep(POLL_MS, signal);
  }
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
  safe: string,
  safeTxOrTxHash: string,
  chainId: number,
  provider: providers.BaseProvider,
  signal?: AbortSignal
): Promise<providers.TransactionReceipt> => {
  const chain = getAppConfig().chains.find(
    (c) => c.id === chainId
  )?.safeShortName;
  const api = `https://api.safe.global/tx-service/${chain}/api/v2`;
  const hash = safeTxOrTxHash.toLowerCase();
  const safeContract = new Contract(
    safe,
    ['function nonce() view returns (uint256)'],
    provider
  );
  const isNonceUsed = async (nonce: string): Promise<boolean> => {
    try {
      return (await safeContract.nonce()).gt(nonce);
    } catch {
      return false;
    }
  };

  const started = Date.now();
  let proposal: SafeTx | undefined;
  let timesMissing = 0;
  let askServiceAt = started;
  let executedIn: string | undefined;
  for (;;) {
    signal?.throwIfAborted();
    let pollMs =
      Date.now() - started < SLOW_AFTER_MS || executedIn
        ? POLL_MS
        : SLOW_POLL_MS;

    if (executedIn) {
      const receipt = await provider
        .getTransactionReceipt(executedIn)
        .catch(() => null);
      if (receipt) {
        throwIfFailed(receipt, safe, hash);
        return receipt;
      }
    } else {
      if (!proposal) {
        const sent = await provider.getTransaction(hash).catch(() => null);
        if (sent) return waitForSentTx(safe, sent, provider, signal);
      }
      // the nonce is used once the owners execute this proposal, or another
      // in its place: only then does the service have something new to say
      const nonceUsed = !!proposal && (await isNonceUsed(proposal.nonce));
      let tx: SafeTx | undefined;
      if (chain && proposal && nonceUsed) {
        const { status, body } = await fetchFromSafeService<{
          results?: SafeTx[];
        }>(
          `${api}/safes/${utils.getAddress(
            safe
          )}/multisig-transactions/?nonce=${proposal.nonce}&executed=true`
        );
        if (status === 429) pollMs = RATE_LIMITED_POLL_MS;
        // none yet: the service can lag the chain
        tx = body?.results?.[0];
      } else if (chain && Date.now() >= askServiceAt) {
        const { status, body } = await fetchFromSafeService<SafeTx>(
          `${api}/multisig-transactions/${hash}/`
        );
        askServiceAt =
          Date.now() + Math.min(Date.now() - started, SERVICE_MAX_POLL_MS);
        if (status === 429) {
          pollMs = RATE_LIMITED_POLL_MS;
          askServiceAt = 0;
        } else if (status === 404 && proposal) {
          // an owner deleted it, which uses no nonce. Ask twice to be sure.
          timesMissing += 1;
          if (timesMissing > 1)
            throw new Error(
              'This transaction was removed from your Safe. Start it again.'
            );
          askServiceAt = 0;
        } else if (body?.safe?.toLowerCase() === safe.toLowerCase()) {
          tx = proposal = body;
          timesMissing = 0;
        }
      }
      if (tx?.isExecuted && tx.transactionHash) {
        if (tx.safeTxHash.toLowerCase() !== hash)
          throw new Error(
            'Your Safe replaced this transaction with another. Start it again.'
          );
        if (tx.isSuccessful === false) throw new Error(EXECUTED_BUT_FAILED);
        executedIn = tx.transactionHash;
        continue;
      }
    }
    await sleep(pollMs, signal);
  }
};
