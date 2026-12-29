import { useQuery } from '@tanstack/react-query';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';
import { useWallet } from 'providers/WalletProvider';
import { sumBr, ZERO } from 'utils/amount';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { lastEndedEpoch } from './last-ended-epoch';

const { spiceAuctions } = getAppConfig().spiceBazaar;

/** What the wallet can still claim, summed over every past spice auction. */
export const useSpiceAuctionsUnclaimed = () => {
  const { wallet } = useWallet();
  const { papi } = useApiManager();

  return useQuery({
    queryKey: pastAuctionKeys.unclaimedSpice(wallet),
    queryFn: async () => {
      if (!wallet) return ZERO;

      const totals = await Promise.all(
        spiceAuctions.map(async (config) => {
          const auction = await papi.getContract(config.contractConfig);
          const lastEpoch = await lastEndedEpoch(auction);
          const endedEpochs = Array.from(
            { length: lastEpoch },
            (_, i) => i + 1
          );
          const claimable = await auction.getClaimableForEpochs(
            wallet,
            endedEpochs
          );
          return sumBr(
            claimable.map((c) =>
              config.auctionToken.brFromBi(c.amount.toBigInt())
            )
          );
        })
      );
      return sumBr(totals);
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
};
