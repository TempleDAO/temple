import type { Hash, TransactionReceipt } from 'viem';
import type { TokenConfig } from 'constants/config/types';
import type { ProviderApi } from 'services/ProviderApi';
import type { SignerApi } from 'services/SignerApi';
import type { Amount } from 'utils/amount';

export interface Spend {
  token: TokenConfig;
  spender: string;
  amount: Amount;
  /** What to approve when the allowance is short, if not just the amount. */
  approve?: Amount;
}

export interface Transaction {
  account: string;
  /** What the write takes from the account, approved first if need be. */
  spend?: Spend;
  write: (
    sapi: SignerApi,
    onSafeWait: (hash: Hash) => void
  ) => Promise<TransactionReceipt>;
}

interface Wallet {
  fetchAllowance: ProviderApi['tokens']['fetchAllowance'];
  /** Reads the wallet afresh, and throws if it left the account or chain. */
  connect: (signal: AbortSignal) => Promise<SignerApi>;
  onApproved: (symbol: string, hash: Hash) => void;
  onSafeWait: (hash: Hash) => void;
}

/**
 * Sends a write, after an approval if it needs one, and waits until it is
 * mined. The signal stops the wait for an approval, which a Safe's owners can
 * take days over, and nothing more is asked of the wallet. Once the write waits
 * for its own Safe or to be mined, the signal no longer stops it.
 */
export async function runTransaction(
  { fetchAllowance, connect, onApproved, onSafeWait }: Wallet,
  { account, spend, write }: Transaction,
  signal: AbortSignal
): Promise<TransactionReceipt> {
  if (spend) {
    const { token, spender, amount, approve = amount } = spend;
    const allowance = await fetchAllowance(account, spender, token);
    signal.throwIfAborted();
    if (allowance.lt(amount)) {
      const { address, decimals, symbol } = token;
      const sapi = await connect(signal);
      const { transactionHash } = await sapi.tokens.approve(
        { token: address, spender, amount: approve, decimals },
        onSafeWait
      );
      onApproved(symbol, transactionHash);
    }
  }
  signal.throwIfAborted();
  // Dropped like the approval until its own Safe wait starts, which goes on.
  const asking = new AbortController();
  const drop = () => asking.abort();
  signal.addEventListener('abort', drop);
  // a signer of its own: the wallet can change while the approval mines
  const sapi = await connect(asking.signal);
  return write(sapi, (hash) => {
    signal.removeEventListener('abort', drop);
    onSafeWait(hash);
  });
}
