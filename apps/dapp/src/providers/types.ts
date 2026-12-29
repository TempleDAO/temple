import type { ethers, Signer } from 'ethers';
import type { Amount } from 'utils/amount';
import { Nullable } from 'types/util';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';

export type Balance = Record<TICKER_SYMBOL, Amount>;

export interface WalletState {
  // has the user connected a wallet to the dapp
  wallet: string | undefined;
  walletAddress: string | undefined;
  // current
  balance: Balance;

  isConnected: boolean;
  // true while a page load restores the last wallet
  isReconnecting: boolean;
  // the wallet's chain, which may be one the dapp doesn't support
  chainId: number | undefined;
  // opens the wallet picker
  connect: () => void;
  disconnect: () => Promise<void>;

  updateBalance(): Promise<void>;
  ethersProvider: Nullable<ethers.providers.Web3Provider>;

  // new methods and properties ---------------------------------------
  switchNetwork: (chainId: number) => Promise<void> | null;
  getConnectedSigner: () => Signer;
}
