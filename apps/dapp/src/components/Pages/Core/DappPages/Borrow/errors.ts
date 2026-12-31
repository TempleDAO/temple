import { revertName } from 'utils/viem/errors';

const TEXT: Record<string, string> = {
  BorrowPaused: 'Borrowing is paused',
  CapBreached: "Today's limit across all users has been reached",
  DebtCeilingBreached: 'The amount is above what is available to borrow',
  ExceededBorrowedAmount: 'The amount is more than your debt',
  ExceededMaxLtv: 'Your loan to value ratio would be too high',
  InsufficientAmount: 'The amount is below the minimum borrow',
  InsufficientBalance: 'The treasury does not hold enough DAI right now',
  Paused: 'This is paused for now',
  RepaysPaused: 'Repaying is paused',
  StrategyIsShutdown: 'Borrowing has been shut down',
};

/** Why the line of credit, or the treasury behind it, refused a transaction. */
export const refusalText = (e: unknown): string | undefined =>
  TEXT[revertName(e) ?? ''];
