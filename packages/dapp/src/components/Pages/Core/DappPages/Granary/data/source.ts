import type {
  Amount,
  Auction,
  Balances,
  IndexerStatus,
  Pair,
  Position,
  SetWishRequest,
  Settlement,
  StakingSummary,
  TxReceipt,
  Wish,
  WishToken,
} from './types';

// A deposit's progress. 'approval' and 'deposit': waiting for a Safe to execute
// it, which the signal stops. 'confirm': a Safe's wallet is asked for the
// deposit. 'updating': mined, waiting for the indexer.
export type DepositStep = 'approval' | 'confirm' | 'deposit' | 'updating';
export interface DepositFlow {
  signal: AbortSignal;
  onStep: (step: DepositStep) => void;
}

// Everything GranaryProvider reads and writes goes through this interface.
// liveSource.ts implements it: auctions, pairs, positions and wishes from the
// Granary indexer; balances, claims, staking and compliance from the contracts
// in getAppConfig().granary.
export interface GranaryDataSource {
  /* ---------- indexer reads, pinned to one block ---------- */
  getAuctions(): Promise<Auction[]>;
  getPairs(): Promise<Pair[]>;
  getWishTokens(): Promise<WishToken[]>;
  getIndexerStatus(): Promise<IndexerStatus>;

  /* ---------- account reads ---------- */
  getPositions(account: string): Promise<Position[]>;
  getWishes(account: string): Promise<Wish[]>;

  /* ---------- contract reads ---------- */
  getClaimable(account: string, auction: Auction): Promise<Settlement | null>;
  // the wish tokens, plus these auction tokens (symbols)
  getBalances(account: string, symbols?: string[]): Promise<Balances>;
  // the pool's totals, plus the account's stake when given
  getStaking(account?: string): Promise<StakingSummary>;
  // The compliance lists (of those given) that flag the account. A list whose
  // isFlagged() reverts counts as flagging it.
  getFlaggedLists(account: string, lists: string[]): Promise<string[]>;

  /* ---------- writes: each resolves once mined ---------- */
  // Indexed writes also wait for the indexer to reach their block, for up to
  // about 90s; past that they resolve anyway, so indexed reads may lag.
  // FixedPriceAuction.deposit(amount), after ensuring the bid token allowance
  deposit(
    account: string,
    auction: Auction,
    amount: Amount,
    flow: DepositFlow
  ): Promise<TxReceipt>;
  // FixedPriceAuction.withdrawDeposit(amount); 'all' withdraws the exact deposit
  withdrawDeposit(
    account: string,
    auction: Auction,
    amount: Amount | 'all'
  ): Promise<TxReceipt>;
  // FixedPriceAuction.claim()
  claim(account: string, auction: Auction): Promise<TxReceipt>;
  // FixedPriceAuction.withdrawExcluded()
  withdrawExcluded(account: string, auction: Auction): Promise<TxReceipt>;
  // WishingWell.wish(give, get, amount, expiresAt)
  setWish(account: string, req: SetWishRequest): Promise<TxReceipt>;
  // WishingWell.wish(give, get, 0, 0)
  revokeWish(account: string, wish: Wish): Promise<TxReceipt>;

  /* ---------- staking writes: resolve once mined (not indexed) ---------- */
  // TempleGoldStaking.stake(amount), after ensuring the TEMPLE allowance.
  // With a Safe, a new stake aborts an earlier one still waiting for its approval.
  // The signal stops it until the stake itself is sent
  stake(
    account: string,
    amount: Amount,
    signal: AbortSignal
  ): Promise<TxReceipt>;
  // TempleGoldStaking.withdraw(amount, claimRewards)
  unstake(
    account: string,
    amount: Amount,
    claimRewards: boolean
  ): Promise<TxReceipt>;
  // TempleGoldStaking.getReward(account)
  claimStakingRewards(account: string): Promise<TxReceipt>;
  // TempleGoldStaking.delegate(delegatee)
  delegate(account: string, delegatee: string): Promise<TxReceipt>;
}

// Contract errors the UI explains in words. The data source decodes reverts
// into a GranaryError carrying the custom error name.
export type GranaryErrorCode =
  | 'InvalidPhase'
  | 'IsPaused'
  | 'FlaggedAccount'
  | 'DepositBelowMinimum'
  | 'InsufficientBalance'
  | 'AlreadyClaimed'
  | 'NothingToClaim'
  | 'ExpectedNonZero'
  | 'InvalidAmount'
  | 'InvalidAddress'
  | 'StakingPaused'
  | 'UnstakeLocked'
  | 'NotDeployed'
  | 'SafeLostContact'
  | 'UserRejected';

export class GranaryError extends Error {
  constructor(
    public code: GranaryErrorCode,
    message?: string
  ) {
    super(message ?? code);
    this.name = 'GranaryError';
  }
}
