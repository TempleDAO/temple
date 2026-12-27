import { BigNumber, ethers, Signer } from 'ethers';
import type { Amount } from 'utils/amount';
import { Nullable } from 'types/util';
import { TransactionReceipt } from '@ethersproject/abstract-provider';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import type { ERC20 } from 'types/typechain';

export type Balance = Record<TICKER_SYMBOL, Amount>;

export interface LockedEntry {
  // OG_Temple balance
  balanceOGTemple: Amount;
  // timestamp in milliseconds when balance can be unlocked
  lockedUntilTimestamp: number;
}

export interface StakingService {
  lockedEntries: Array<LockedEntry>;

  unstake(amountToUnstake: Amount): Promise<void>;

  updateLockedEntries(): Promise<void>;

  claimOgTemple(lockedEntryIndex: number): Promise<void>;
}

export interface WalletState {
  // has the user connected a wallet to the dapp
  wallet: string | undefined;
  walletAddress: string | undefined;
  // current
  balance: Balance;
  signer: Nullable<Signer>;

  isConnected: boolean;
  // true while a page load restores the last wallet
  isReconnecting: boolean;
  // the wallet's chain, which may be one the dapp doesn't support
  chainId: number | undefined;
  // opens the wallet picker
  connect: () => void;
  disconnect: () => Promise<void>;

  updateBalance(): Promise<void>;
  collectTempleTeamPayment(epoch: number): Promise<void | TransactionReceipt>;

  ensureAllowance(
    tokenName: string,
    token: ERC20,
    spender: string,
    minAllowance: BigNumber
  ): Promise<void>;

  ensureAllowanceWithSigner(
    tokenName: string,
    tokenAddress: string,
    spenderAddress: string,
    minAllowance: BigNumber,
    shouldUseMinAllowance?: boolean,
    signer?: Signer
  ): Promise<void>;

  ethersProvider: Nullable<ethers.providers.Web3Provider>;

  // new methods and properties ---------------------------------------
  switchNetwork: (chainId: number) => Promise<void> | null;
  getConnectedSigner: () => Signer;
}
