import { BigNumber, Contract, providers, utils } from 'ethers';
import { SAFE_CHAINS } from 'utils/spiceBazaarTos';

// how often to ask Safe's service whether the owners executed a proposal:
// often at first, then less, as Safe limits requests made without a key
const POLL_MS = 10_000;
const SLOW_POLL_MS = 60_000;
const SLOW_AFTER_MS = 5 * 60_000;
// Safe's service said too many requests: wait this long before asking again
const LIMITED_MS = 60_000;

type SafeTx = {
  safe: string;
  safeTxHash: string;
  nonce: number | string;
  isExecuted: boolean;
  isSuccessful: boolean | null;
  transactionHash: string | null;
};

// Safe's service: the answer, 'limited' on a 429, else undefined (it doesn't
// have it yet, or couldn't be asked) to ask again later
const ask = async <T>(url: string): Promise<T | 'limited' | undefined> => {
  try {
    const resp = await fetch(url);
    if (resp.status === 429) return 'limited';
    return resp.ok ? await resp.json() : undefined;
  } catch {
    return undefined;
  }
};

const sleep = (ms: number, signal?: AbortSignal) =>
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
 * A Safe answers a transaction request with its proposal's safeTxHash, which
 * never resolves as a chain transaction. Waits until the owners execute the
 * proposal, then answers the receipt of the transaction that executed it.
 * Nothing gives up on the caller's behalf: owners can take days, so only the
 * signal ends the wait early, and the proposal stays in Safe.
 */
export const waitForSafeExecution = async (
  safe: string,
  hash: string,
  provider: providers.Provider,
  signal?: AbortSignal
): Promise<providers.TransactionReceipt> => {
  const { chainId } = await provider.getNetwork();
  const chain = SAFE_CHAINS[chainId];
  const api = `https://api.safe.global/tx-service/${chain}/api/v1`;
  const address = utils.getAddress(safe);
  const safeContract = new Contract(
    safe,
    ['function nonce() view returns (uint256)'],
    provider
  );
  const started = Date.now();
  for (;;) {
    signal?.throwIfAborted();
    let limited = false;
    // a wallet that sent it as an ordinary transaction answered its real hash
    const direct = await provider.getTransactionReceipt(hash).catch(() => null);
    if (direct) {
      if (direct.status === 0) throw new Error('The transaction failed.');
      return direct;
    }
    const tx = chain
      ? await ask<SafeTx>(`${api}/multisig-transactions/${hash}/`)
      : undefined;
    if (tx === 'limited') limited = true;
    else if (tx && String(tx.safe).toLowerCase() === safe.toLowerCase()) {
      if (tx.isExecuted && tx.transactionHash) {
        const receipt = await provider.waitForTransaction(tx.transactionHash);
        // Safe can catch a failed call to pay its executor, leaving the
        // receipt a success: its service says whether the call itself failed
        if (receipt.status === 0 || tx.isSuccessful === false)
          throw new Error('Your Safe executed the transaction, but it failed.');
        return receipt;
      }
      // the nonce is spent: replaced only if Safe's service shows another
      // proposal executed at it, as it can lag the chain on this one's
      const nonce: BigNumber | undefined = await safeContract
        .nonce()
        .catch(() => undefined);
      if (nonce?.gt(tx.nonce)) {
        const spent = await ask<{ results?: SafeTx[] }>(
          `${api}/safes/${address}/multisig-transactions/?nonce=${tx.nonce}&executed=true`
        );
        if (spent === 'limited') limited = true;
        else {
          const by = spent?.results?.[0]?.safeTxHash;
          if (by && by.toLowerCase() !== hash.toLowerCase())
            throw new Error(
              'Your Safe replaced this transaction with another. Start it again.'
            );
        }
      }
    }
    await sleep(
      limited
        ? LIMITED_MS
        : Date.now() - started < SLOW_AFTER_MS
        ? POLL_MS
        : SLOW_POLL_MS,
      signal
    );
  }
};
