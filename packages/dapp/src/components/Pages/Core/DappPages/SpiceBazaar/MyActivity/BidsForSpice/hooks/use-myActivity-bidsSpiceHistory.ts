import { useQuery } from '@tanstack/react-query';
import { user, cachedSubgraphQuery } from 'utils/subgraph';
import { useWallet } from 'providers/WalletProvider';
import type { Transaction } from '../DataTables/BidDataTable';
import { Auction } from 'components/Pages/Core/DappPages/SpiceBazaar/MyActivity/BidsForTGLD/hooks/use-myActivity-bidsTGLDHistory';
import { useApiManager } from 'hooks/use-api-manager';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { type Amount, fromDecimal, isPositive } from 'utils/amount';
import { getAppConfig } from 'constants/config';
import { getAllSpiceBazaarSubgraphEndpoints } from 'constants/config/getSpiceBazaarEndpoints';

const { spiceAuctions } = getAppConfig().spiceBazaar;

export const useMyActivityBidsSpiceHistory = () => {
  const { wallet } = useWallet();
  const { papi } = useApiManager();

  // Keyed by wallet, so a slow read never shows another wallet's bids.
  const { data, isFetching, refetch } = useQuery({
    queryKey: pastAuctionKeys.spiceBids(wallet),
    queryFn: async () => {
      if (!wallet) return [];

      const responses = await Promise.all(
        getAllSpiceBazaarSubgraphEndpoints().map((entry) =>
          cachedSubgraphQuery(
            entry.url,
            user(wallet, Auction.SpiceAuction)
          ).then((res) => ({
            data: res,
            label: entry.label,
          }))
        )
      );

      const allPositions = responses.flatMap(({ data, label }) =>
        (data.user?.positions || []).map((p) => ({
          ...p,
          _subgraphLabel: label,
        }))
      );

      const positions = await Promise.all(
        allPositions.map(async (p) => {
          const canClaim =
            Number(p.auctionInstance.endTime) * 1000 <= Date.now() &&
            isPositive(fromDecimal(p.totalBidAmount)) &&
            !p.hasClaimed;

          let claimableTokens: Amount | undefined = undefined;

          const auctionId = p.auctionInstance.id;
          const auctionAddress = auctionId?.split('-')[0]?.toLowerCase();
          const targetAuction = spiceAuctions.find(
            (a) => a.contractConfig.address.toLowerCase() === auctionAddress
          );

          if (!targetAuction) {
            console.warn(
              `Could not find matching auction config for auction address ${auctionAddress}`
            );
          } else if (canClaim) {
            try {
              [claimableTokens] = await papi.pastAuctions.fetchClaimableSpice(
                targetAuction.contractConfig,
                targetAuction.auctionToken,
                wallet,
                [Number(p.auctionInstance.epoch)]
              );
            } catch (err) {
              console.error(
                `Failed to fetch claimable tokens for epoch ${p.auctionInstance.epoch}`,
                err
              );
            }
          }

          return {
            id: `${p.auctionInstance.id}-${p._subgraphLabel}`, // just to make them unique for testing
            epoch: p.auctionInstance.epoch,
            auctionEndDateTime: p.auctionInstance.endTime,
            claimableTokens,
            unitPrice: fromDecimal(
              p.auctionInstance.priceRatio
            ).toDecimalString(5),
            bidTotal: fromDecimal(p.totalBidAmount).toDecimalString(2),
            auctionStaticConfig: targetAuction,
            token: targetAuction?.auctionToken.symbol,
            name: p.auctionInstance.spiceAuction?.name || '-',
          };
        })
      );

      return positions as Transaction[];
    },
    refetchOnWindowFocus: false,
  });

  return { data, loading: isFetching, refetch };
};
