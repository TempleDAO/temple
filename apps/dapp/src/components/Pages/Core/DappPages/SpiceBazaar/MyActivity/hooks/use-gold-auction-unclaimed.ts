import { useQuery } from '@tanstack/react-query';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';
import { useWallet } from 'providers/WalletProvider';
import { fromAtto } from 'utils/bigNumber';
import { lastEndedEpoch } from './last-ended-epoch';
import { UNCLAIMED_KEY } from './use-claim-past-auction';

const { daiGoldAuction } = getAppConfig().contracts;

/** The last TGLD auction to end, and what the wallet can still claim from it. */
export const useGoldAuctionUnclaimed = () => {
  const { wallet } = useWallet();
  const { papi } = useApiManager();

  return useQuery({
    queryKey: [UNCLAIMED_KEY, 'gold', wallet],
    queryFn: async () => {
      if (!wallet) return { epoch: 0, unclaimedTgld: 0 };

      const auction = await papi.getContract(daiGoldAuction);
      const epoch = await lastEndedEpoch(auction);
      if (epoch === 0) return { epoch, unclaimedTgld: 0 };

      return {
        epoch,
        unclaimedTgld: fromAtto(
          await auction.getClaimableAtEpoch(wallet, epoch)
        ),
      };
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
};
