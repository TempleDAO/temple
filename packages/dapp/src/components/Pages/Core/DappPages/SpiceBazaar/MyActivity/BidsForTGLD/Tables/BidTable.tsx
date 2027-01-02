import styled from 'styled-components';
import { DataTable } from '../DataTables/BidDataTable';
import { getAppConfig } from 'constants/config';
import { useClaimPastAuction } from '../../hooks/use-claim-past-auction';
import { useMyActivityBidsTGLDHistory } from '../hooks/use-myActivity-bidsTGLDHistory';

const { daiGoldAuction } = getAppConfig().contracts;

enum TableHeaders {
  EpochId = 'EPOCH\nID',
  AuctionEndDateTime = 'Auction End\nDate/Time',
  BidAmount = 'Bid Amount',
  Claimable = 'Claimable',
  Token = 'Token',
  Price = 'Price in USDS',
  Action = 'Action',
}

const tableHeaders = [
  { name: TableHeaders.EpochId },
  { name: TableHeaders.AuctionEndDateTime },
  { name: TableHeaders.BidAmount },
  { name: TableHeaders.Claimable },
  { name: TableHeaders.Token },
  { name: TableHeaders.Price },
  { name: TableHeaders.Action },
];

export const BidHistory = () => {
  const { data, loading, refetch } = useMyActivityBidsTGLDHistory();
  const claim = useClaimPastAuction();

  const handleClaim = async (epoch: number) => {
    await claim(daiGoldAuction, epoch, 'Claimed your TGLD');
    void refetch();
  };

  return (
    <AuctionsHistoryContainer>
      <DataTable
        transactions={data || []}
        loading={loading}
        onClaim={handleClaim}
        title="Bids for TGLD History"
        tableHeaders={tableHeaders}
      />
    </AuctionsHistoryContainer>
  );
};

const AuctionsHistoryContainer = styled.div`
  display: flex;
  flex-direction: column;
`;
