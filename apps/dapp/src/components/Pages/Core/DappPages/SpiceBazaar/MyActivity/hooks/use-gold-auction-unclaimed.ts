import { useQuery } from '@tanstack/react-query';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';
import { useWallet } from 'providers/WalletProvider';
import { ZERO } from 'utils/amount';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { lastEndedEpoch } from './last-ended-epoch';

const { contracts, tokens } = getAppConfig();
const { daiGoldAuction } = contracts;

/** The last TGLD auction to end, and what the wallet can still claim from it. */
export const useGoldAuctionUnclaimed = () => {
  const { wallet } = useWallet();
  const { papi } = useApiManager();

  return useQuery({
    queryKey: pastAuctionKeys.unclaimedTgld(wallet),
    queryFn: async () => {
      if (!wallet) return { epoch: 0, unclaimedTgld: ZERO };

      const auction = await papi.getContract(daiGoldAuction);
      const epoch = await lastEndedEpoch(auction);
      if (epoch === 0) return { epoch, unclaimedTgld: ZERO };

      return {
        epoch,
        unclaimedTgld: tokens.templeGoldToken.brFromBi(
          (await auction.getClaimableAtEpoch(wallet, epoch)).toBigInt()
        ),
      };
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
};
