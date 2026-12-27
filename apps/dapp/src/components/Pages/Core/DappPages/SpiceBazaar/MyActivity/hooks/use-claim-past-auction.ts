import { useQueryClient } from '@tanstack/react-query';
import { ContractConfig } from 'constants/config/types';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { useApiManager } from 'hooks/use-api-manager';
import { useNotification } from 'providers/NotificationProvider';
import { useWallet } from 'providers/WalletProvider';
import { DaiGoldAuction, SpiceAuction } from 'types/typechain';
import { estimateAndMine } from 'utils/ethers';
import { clearSubgraphCache } from 'utils/subgraph';

/** Claims one ended epoch. A failure shows a notification and does not throw. */
export const useClaimPastAuction = () => {
  const { wallet, updateBalance, getConnectedSigner, switchNetwork } =
    useWallet();
  const { papi } = useApiManager();
  const { openNotification } = useNotification();
  const queryClient = useQueryClient();

  return async (
    auctionConfig: ContractConfig<DaiGoldAuction | SpiceAuction>,
    epoch: number,
    successTitle: string
  ) => {
    if (!wallet) return;

    try {
      await switchNetwork(auctionConfig.chainId);
      const signer = getConnectedSigner();
      // switchNetwork does not throw when the wallet refuses to switch
      if ((await signer.getChainId()) !== auctionConfig.chainId)
        throw new Error(`Wallet is not on chain ${auctionConfig.chainId}`);

      const auction = await papi.getConnectedContract(auctionConfig, signer);
      const receipt = await estimateAndMine(
        signer,
        await auction.populateTransaction.claim(epoch)
      );
      openNotification({ title: successTitle, hash: receipt.transactionHash });

      void queryClient.invalidateQueries({
        queryKey: pastAuctionKeys.unclaimed,
      });
      void updateBalance();
    } catch (err) {
      console.error('Error while claiming rewards', err);
      openNotification({ title: 'Error claiming rewards', hash: '' });
    } finally {
      // the claim can still be mined when waiting for it fails
      clearSubgraphCache();
    }
  };
};
