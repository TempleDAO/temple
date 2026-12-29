import { useWallet } from 'providers/WalletProvider';
import { useQuery } from '@tanstack/react-query';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { cachedSubgraphQuery, user } from 'utils/subgraph';
import { Auction } from '../../BidsForTGLD/hooks/use-myActivity-bidsTGLDHistory';
import { fromDecimal, sumBr } from 'utils/amount';
import { getAllSpiceBazaarSubgraphEndpoints } from 'constants/config/getSpiceBazaarEndpoints';

export const useMyActivityRedeemAmountSpice = () => {
  const { wallet } = useWallet();

  const { data: redeemAmount } = useQuery({
    queryKey: pastAuctionKeys.redeemedSpice(wallet),
    queryFn: async () => {
      if (!wallet) return null;

      try {
        const responses = await Promise.all(
          getAllSpiceBazaarSubgraphEndpoints().map((entry) =>
            cachedSubgraphQuery(entry.url, user(wallet, Auction.SpiceAuction))
          )
        );

        const claimed = responses.flatMap(
          (res) => res.user?.claimedTokens ?? []
        );
        return sumBr(
          claimed.map((token) => fromDecimal(token.amount))
        ).toDecimalString(2, { thousandsSeparator: ',' });
      } catch (err) {
        console.error('Failed to fetch redeemAmount', err);
        return '0';
      }
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
    enabled: !!wallet,
  });

  return redeemAmount;
};
