import type { EIP1193Provider } from 'viem';
import type { Amount } from 'utils/amount';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';

export type Balance = Record<TICKER_SYMBOL, Amount>;

export interface WalletState {
  // has the user connected a wallet to the dapp
  wallet: string | undefined;
  walletAddress: string | undefined;
  // current
  balance: Balance;
  // the balances couldn't be read, so the zeros in `balance` mean nothing
  isBalanceUnknown: boolean;

  isConnected: boolean;
  // true while a page load restores the last wallet
  isReconnecting: boolean;
  // the wallet's chain, which may be one the dapp doesn't support
  chainId: number | undefined;
  // opens the wallet picker
  connect: () => void;
  disconnect: () => Promise<void>;

  updateBalance(): Promise<void>;
  // for code outside the dapp that asks the wallet itself
  provider: EIP1193Provider | undefined;

  switchNetwork: (chainId: number) => Promise<void> | null;
}
