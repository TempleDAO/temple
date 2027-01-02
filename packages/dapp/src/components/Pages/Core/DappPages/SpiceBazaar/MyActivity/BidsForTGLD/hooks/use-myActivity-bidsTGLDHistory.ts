import { useQuery } from '@tanstack/react-query';
import { user, subgraphQuery } from 'utils/subgraph';
import type { Transaction } from '../DataTables/BidDataTable';
import { useWallet } from 'providers/WalletProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/config';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { type Amount, fromDecimal, isPositive } from 'utils/amount';

const { subgraphs } = getAppConfig();

export enum Auction {
  SpiceAuction = 'SpiceAuction',
  StableGoldAuction = 'StableGoldAuction',
}

export const useMyActivityBidsTGLDHistory = () => {
  const { wallet } = useWallet();
  const { papi } = useApiManager();

  // Keyed by wallet, so a slow read never shows another wallet's bids.
  const { data, isFetching, refetch } = useQuery({
    queryKey: pastAuctionKeys.tgldBids(wallet),
    queryFn: async () => {
      if (!wallet) return [];

      const response = await subgraphQuery(
        subgraphs.spiceBazaar, // stable/gold auctions only on eth network
        user(wallet, Auction.StableGoldAuction)
      );

      const positions = await Promise.all(
        (response.user?.positions || []).map(async (p) => {
          const canClaim =
            Number(p.auctionInstance.endTime) * 1000 <= Date.now() &&
            isPositive(fromDecimal(p.totalBidAmount)) &&
            !p.hasClaimed;

          let claimableTokens: Amount | undefined = undefined;
          if (canClaim) {
            try {
              claimableTokens = await papi.pastAuctions.fetchClaimableTgld(
                wallet,
                Number(p.auctionInstance.epoch)
              );
            } catch (err) {
              console.error(
                `Failed to fetch claimable tokens for epoch ${p.auctionInstance.epoch}`,
                err
              );
            }
          }

          return {
            epochId: p.auctionInstance.epoch,
            auctionEndDateTime: p.auctionInstance.endTime,
            bidAmount: fromDecimal(p.totalBidAmount).toDecimalString(2),
            claimableTokens,
            unit: 'TGLD',
            unitPrice: fromDecimal(
              p.auctionInstance.priceRatio
            ).toDecimalString(5),
          };
        })
      );

      return positions as Transaction[];
    },
    refetchOnWindowFocus: false,
  });

  return { data, loading: isFetching, refetch };
};
