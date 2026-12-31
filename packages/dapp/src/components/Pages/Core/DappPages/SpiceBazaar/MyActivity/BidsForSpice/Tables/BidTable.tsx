import styled from 'styled-components';
import { useMediaQuery } from 'react-responsive';
import { queryPhone } from 'styles/breakpoints';
import { DataTableMobile } from '../DataTables/BidDataTableMobile';
import { DataTable } from '../DataTables/BidDataTable';
import { useMyActivityBidsSpiceHistory } from '../hooks/use-myActivity-bidsSpiceHistory';
import { useQueryClient } from '@tanstack/react-query';
import { useClaimPastAuction } from '../../hooks/use-claim-past-auction';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { SpiceAuctionConfig } from 'constants/config/types';

enum TableHeaders {
  EpochId = 'EPOCH ID',
  AuctionName = 'Auction Name',
  AuctionEndDateTime = 'Auction End',
  Claimable = 'Claimable',
  Price = 'Unit Price\n(TGLD)',
  BidTotal = 'Bid Total\n(TGLD)',
  Action = 'Action',
}

const tableHeaders = [
  { name: TableHeaders.EpochId },
  { name: TableHeaders.AuctionName },
  { name: TableHeaders.AuctionEndDateTime },
  { name: TableHeaders.Claimable },
  { name: TableHeaders.Price },
  { name: TableHeaders.BidTotal },
  { name: TableHeaders.Action },
];

enum TableHeadersMobile {
  AuctionDetails = 'Auction\nDetails',
  TokenAndBidDetails = 'Token and\nBid Details',
  Action = 'Action',
}

const tableHeadersMobile = [
  { name: TableHeadersMobile.AuctionDetails },
  { name: TableHeadersMobile.TokenAndBidDetails },
  { name: TableHeadersMobile.Action },
];

export const BidHistory = () => {
  const isPhoneOrAbove = useMediaQuery({ query: queryPhone });
  const { data, loading, refetch } = useMyActivityBidsSpiceHistory();
  const queryClient = useQueryClient();
  const claim = useClaimPastAuction();

  const handleClaim = async (
    auctionStaticConfig: SpiceAuctionConfig,
    epoch: number
  ) => {
    await claim(
      auctionStaticConfig.contractConfig,
      epoch,
      `Claimed rewards from epoch ${epoch}`
    );
    void queryClient.invalidateQueries({
      queryKey: pastAuctionKeys.redeemed,
    });
    void refetch();
  };

  return (
    <AuctionsHistoryContainer>
      {!isPhoneOrAbove ? (
        <DataTableMobile
          transactions={data || []}
          loading={loading}
          onClaim={handleClaim}
          title="Bids for SPICE History"
          tableHeaders={tableHeadersMobile}
        />
      ) : (
        <DataTable
          transactions={data || []}
          loading={loading}
          onClaim={handleClaim}
          title="Bids for SPICE History"
          tableHeaders={tableHeaders}
        />
      )}
    </AuctionsHistoryContainer>
  );
};

const AuctionsHistoryContainer = styled.div`
  display: flex;
  flex-direction: column;
`;
