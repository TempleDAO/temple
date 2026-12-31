import type {
  StrategyKey,
  TrvKey,
} from 'components/Pages/Core/DappPages/Dashboard/DashboardConfig';
import type {
  TxHistoryAvailableRowsProps,
  TxHistoryProps,
} from 'components/Pages/Core/DappPages/Dashboard/hooks/use-dashboardv2-txHistory';

// Centralize all the dApp react query keys in case we need to cancel or invalidate them
// through the app, this makes it easier to track them, please add new ones as required
export const getQueryKey = {
  txHistory: (props: TxHistoryProps) => [
    'TxHistory',
    props.dashboardData,
    props.txFilter,
    props.rowFilter,
    props.offset,
    props.limit,
    props.blockNumber,
    props.tableHeaders,
  ],
  txHistoryAvailableRows: (props: TxHistoryAvailableRowsProps) => [
    'TxHistoryAvailableRows',
    props.dashboardData,
    props.txFilter,
    props.rowFilter,
  ],
  metricsDashboard: (s: StrategyKey | TrvKey) => ['metricsDashboard', s],
  allStrategiesDailySnapshots: () => ['strategyDailySnapshots'],
  allStrategiesHourlySnapshots: () => ['strategyHourlySnapshots'],
  walletBalance: (account?: string) => ['walletBalance', account],
  ogTempleLocks: (account?: string) => ['ogTempleLocks', account],
  vaultBalances: (account?: string) => ['vaultBalances', account],
};

export const granaryKeys = {
  all: ['granary'] as const,
  auctions: () => ['granary', 'auctions'] as const,
  pairs: () => ['granary', 'pairs'] as const,
  wishTokens: () => ['granary', 'wishTokens'] as const,
  indexerStatus: () => ['granary', 'indexerStatus'] as const,
  account: (account?: string) => ['granary', 'account', account] as const,
  positions: (account?: string) =>
    [...granaryKeys.account(account), 'positions'] as const,
  wishes: (account?: string) =>
    [...granaryKeys.account(account), 'wishes'] as const,
  balances: (account?: string) =>
    [...granaryKeys.account(account), 'balances'] as const,
  staking: (account?: string) =>
    [...granaryKeys.account(account), 'staking'] as const,
  flagged: (account: string | undefined, lists: string[]) =>
    [...granaryKeys.account(account), 'flagged', ...lists] as const,
  claimable: (account: string | undefined, auctionId: string) =>
    [...granaryKeys.account(account), 'claimable', auctionId] as const,
};

// Claims from the Spice Bazaar auctions that came before the Granary
export const pastAuctionKeys = {
  unclaimed: ['pastAuctionsUnclaimed'] as const,
  unclaimedTgld: (account?: string) =>
    [...pastAuctionKeys.unclaimed, 'gold', account] as const,
  unclaimedSpice: (account?: string) =>
    [...pastAuctionKeys.unclaimed, 'spice', account] as const,
  redeemed: ['spiceRedeemAmount'] as const,
  redeemedSpice: (account?: string) =>
    [...pastAuctionKeys.redeemed, account] as const,
  tgldBids: (account?: string) => ['pastTgldBids', account] as const,
  spiceBids: (account?: string) => ['pastSpiceBids', account] as const,
  tgldTransactions: (account?: string) =>
    ['pastTgldTransactions', account] as const,
  spiceTransactions: (account?: string) =>
    ['pastSpiceTransactions', account] as const,
};
