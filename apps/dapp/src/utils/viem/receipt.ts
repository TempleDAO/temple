import type { Client, Hash, Transaction, TransactionReceipt } from 'viem';
import { getTransaction } from 'viem/actions';
import { sleep } from './sleep';
import type { PublicClient } from './types';

const POLL_MS = 4_000;

// the wallet's node and the dapp's RPC can spell an address differently
const isSame = (a: string | null, b: string | null) =>
  a?.toLowerCase() === b?.toLowerCase();

// the RPC's nodes can be a little apart
const fewBefore = (block: bigint) => (block > 5n ? block - 5n : 0n);

/**
 * Waits for a sent transaction and answers its receipt, or the receipt of the
 * same call sped up in the wallet. Undefined if the wallet replaced it with
 * something else, such as a cancel. There is no timeout and a failed read never
 * ends the wait, because the transaction is out either way.
 *
 * viem's own wait gives up on a failed read, and looks for a replacement only
 * in the newest block, so it misses one mined while the RPC was down.
 *
 * A replacement is found by the first transaction's nonce. The wallet, if given,
 * is asked for that one too: the dapp's RPC may never have held it. sentAtBlock is
 * the newest block before the send. Without it, one mined before the first look
 * that gets an answer can be missed. tx is the transaction, if already read: the
 * RPC may drop it once a replacement is sent.
 */
export async function waitForReceipt(
  client: PublicClient,
  hash: Hash,
  {
    signal,
    wallet,
    sentAtBlock,
    tx,
  }: {
    signal?: AbortSignal;
    wallet?: Client;
    sentAtBlock?: bigint;
    tx?: Transaction;
  } = {}
): Promise<TransactionReceipt | undefined> {
  // the first block that can hold a replacement
  let searchFrom =
    sentAtBlock === undefined ? undefined : fewBefore(sentAtBlock);

  const look = async (): Promise<
    { receipt: TransactionReceipt | undefined } | 'pending'
  > => {
    const receipt = await client
      .getTransactionReceipt({ hash })
      .catch(() => undefined);
    if (receipt) return { receipt };
    tx ??= await client.getTransaction({ hash }).catch((e) => {
      if (wallet) return getTransaction(wallet, { hash });
      throw e;
    });
    const { from, nonce } = tx;
    const block = await client.getBlockNumber({ cacheTime: 0 });
    const used = await client.getTransactionCount({ address: from });
    if (searchFrom === undefined || used <= nonce) {
      searchFrom = fewBefore(block);
    }
    if (used <= nonce) return 'pending';
    for (let n = searchFrom; n <= block; n++) {
      const { transactions } = await client.getBlock({
        blockNumber: n,
        includeTransactions: true,
      });
      const mined = transactions.find(
        (t) => isSame(t.from, from) && t.nonce === nonce
      );
      if (!mined) continue;
      const isSameCall =
        isSame(mined.to, tx.to) &&
        mined.value === tx.value &&
        mined.input === tx.input;
      return {
        receipt: isSameCall
          ? await client.getTransactionReceipt({ hash: mined.hash })
          : undefined,
      };
    }
    return 'pending';
  };

  for (;;) {
    signal?.throwIfAborted();
    const found = await look().catch(() => 'pending' as const);
    if (found !== 'pending') return found.receipt;
    await sleep(POLL_MS, signal);
  }
}
