import { BigNumber, Contract, providers } from 'ethers';
import { SAFE_CHAINS } from 'utils/spiceBazaarTos';

// how often to ask Safe's service whether the owners executed a proposal
const POLL_MS = 10_000;
// Safe's service can lag the chain, so a spent nonce must be seen this many
// times in a row before the proposal counts as replaced
const REPLACED_POLLS = 3;

type SafeTx = {
  safe: string;
  nonce: number | string;
  isExecuted: boolean;
  isSuccessful: boolean | null;
  transactionHash: string | null;
};

const getSafeTx = async (
  chain: string,
  safeTxHash: string
): Promise<SafeTx | undefined> => {
  try {
    const resp = await fetch(
      `https://api.safe.global/tx-service/${chain}/api/v1/multisig-transactions/${safeTxHash}/`
    );
    // 404 until Safe has the proposal: ask again later
    return resp.ok ? await resp.json() : undefined;
  } catch {
    return undefined;
  }
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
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
  const safeContract = new Contract(
    safe,
    ['function nonce() view returns (uint256)'],
    provider
  );
  let spent = 0;
  for (;;) {
    signal?.throwIfAborted();
    // a wallet that sent it as an ordinary transaction answered its real hash
    const direct = await provider.getTransactionReceipt(hash).catch(() => null);
    if (direct) return direct;
    const tx = chain ? await getSafeTx(chain, hash) : undefined;
    if (tx && String(tx.safe).toLowerCase() === safe.toLowerCase()) {
      if (tx.isExecuted && tx.transactionHash) {
        const receipt = await provider.waitForTransaction(tx.transactionHash);
        // Safe can catch a failed call to pay its executor, leaving the
        // receipt a success: its service says whether the call itself failed
        if (receipt.status === 0 || tx.isSuccessful === false)
          throw new Error('Your Safe executed the transaction, but it failed.');
        return receipt;
      }
      // another proposal spent this one's nonce: it can never execute
      const nonce: BigNumber | undefined = await safeContract
        .nonce()
        .catch(() => undefined);
      spent = nonce?.gt(tx.nonce) ? spent + 1 : 0;
      if (spent >= REPLACED_POLLS)
        throw new Error(
          'Your Safe replaced this transaction with another. Start it again.'
        );
    }
    await sleep(POLL_MS, signal);
  }
};
