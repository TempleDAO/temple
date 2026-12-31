import { useQuery } from '@tanstack/react-query';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';
import { useWallet } from 'providers/WalletProvider';
import { ZERO } from 'utils/amount';
import { pastAuctionKeys } from 'utils/react-query-helpers';

const { daiGoldAuction } = getAppConfig().contracts;

/** The last TGLD auction to end, and what the wallet can still claim from it. */
export const useGoldAuctionUnclaimed = () => {
  const { wallet } = useWallet();
  const { papi } = useApiManager();

  return useQuery({
    queryKey: pastAuctionKeys.unclaimedTgld(wallet),
    queryFn: async () => {
      if (!wallet) return { epoch: 0, unclaimedTgld: ZERO };

      const epoch = await papi.pastAuctions.fetchLastEndedEpoch(daiGoldAuction);
      if (epoch === 0) return { epoch, unclaimedTgld: ZERO };

      return {
        epoch,
        unclaimedTgld: await papi.pastAuctions.fetchClaimableTgld(
          wallet,
          epoch
        ),
      };
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
};
