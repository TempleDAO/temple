import type { ChartSupportedTimeInterval } from 'utils/time-intervals';
import type { AxisDomain } from 'recharts/types/util/types';
import { useState } from 'react';
import styled, { useTheme } from 'styled-components';
import { format } from 'date-fns';
import { LineChart, IntervalToggler } from 'components/Charts';
import Loader from 'components/Loader/Loader';
import useRefreshableProtocolMetrics, {
  ProtocolMetrics,
} from 'hooks/use-refreshable-protocol-metrics';
import { formatNumberFixedDecimals } from 'utils/formatter';
import { formatTimestampedChartData } from 'utils/charts';

type XAxisTickFormatter = (timestamp: number) => string;

const tickFormatters: Record<ChartSupportedTimeInterval, XAxisTickFormatter> = {
  '1D': (timestamp) => format(timestamp, 'h aaa'),
  '1W': (timestamp) => format(timestamp, 'eee d LLL'),
  '1M': (timestamp) => format(timestamp, 'MMM do'),
  '1Y': (timestamp) => format(timestamp, 'MMM do y'),
};

const tooltipLabelFormatters: Record<
  ChartSupportedTimeInterval,
  XAxisTickFormatter
> = {
  ...tickFormatters,
  '1D': (timestamp) => format(timestamp, 'MMM do, h aaa'),
};

const tooltipValueNames = {
  tpiUSD: 'Treasury price index (USD)',
  templePriceUSD: 'Temple price (USD)',
};

const tooltipValuesFormatter = (value: number, name: string) => [
  formatNumberFixedDecimals(value, 4).toString(),
  name,
];

// The default LineChart tick formatter prints raw floats for values < 1000,
// which overflow the y-axis width for prices like 1.0234300783...
const yTickFormatter = (value: number | string) =>
  `$${Number(value).toFixed(3)}`;

const yDomain: AxisDomain = ([dataMin, dataMax]) => [
  dataMin - dataMin * 0.01,
  dataMax + dataMax * 0.01,
];

export const TemplePriceChart = () => {
  const [selectedInterval, setSelectedInterval] =
    useState<ChartSupportedTimeInterval>('1M');
  const { dailyMetrics, hourlyMetrics } = useRefreshableProtocolMetrics();
  const theme = useTheme();

  if (dailyMetrics.length === 0 || hourlyMetrics.length === 0) {
    return <Loader iconSize={48} />;
  }

  const formattedData = formatTimestampedChartData(
    dailyMetrics,
    hourlyMetrics,
    formatData
  );

  return (
    <>
      <ChartHeader>
        <IntervalToggler
          selectedInterval={selectedInterval}
          setSelectedInterval={setSelectedInterval}
        />
      </ChartHeader>
      <LineChart
        chartData={formattedData[selectedInterval].reverse()}
        xDataKey="timestamp"
        lines={[
          { series: 'templePriceUSD', color: theme.palette.brand },
          { series: 'tpiUSD', color: theme.palette.light },
        ]}
        xTickFormatter={tickFormatters[selectedInterval]}
        yTickFormatter={yTickFormatter}
        tooltipLabelFormatter={tooltipLabelFormatters[selectedInterval]}
        yDomain={yDomain}
        legendFormatter={(name) =>
          name === 'tpiUSD'
            ? tooltipValueNames.tpiUSD
            : tooltipValueNames.templePriceUSD
        }
        tooltipValuesFormatter={(value, name) =>
          tooltipValuesFormatter(
            value,
            name === 'tpiUSD'
              ? tooltipValueNames.tpiUSD
              : tooltipValueNames.templePriceUSD
          )
        }
      />
    </>
  );
};

function formatData(metric: ProtocolMetrics) {
  return {
    timestamp: metric.timestamp * 1000,
    templePriceUSD: metric.templePrice,
    tpiUSD: metric.treasuryPriceIndex,
  };
}

const ChartHeader = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;
  gap: 1.25rem;
  width: 90%;
`;
