import {
  StrategyKey,
  TrvKey,
} from 'components/Pages/Core/DappPages/Dashboard/DashboardConfig';
import {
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
};
