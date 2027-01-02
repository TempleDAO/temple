import { useQueryClient } from '@tanstack/react-query';
import { useTransaction } from 'hooks/use-transaction';
import { useNotification } from 'providers/NotificationProvider';
import { useWallet } from 'providers/WalletProvider';
import type { PastAuction } from 'services/past-auctions';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { clearSubgraphCache } from 'utils/subgraph';
import { revertName } from 'utils/viem/errors';

// The claims under way. A Safe's owners can take days, past the page closing,
// and two parts of it can claim the same epoch, so no component can hold them.
const underWay = new Set<string>();

/**
 * Claims one ended epoch, unless that claim is already under way. A failure
 * shows a notification and does not throw.
 */
export const useClaimPastAuction = () => {
  const { wallet, updateBalance } = useWallet();
  const sendTransaction = useTransaction();
  const { openNotification } = useNotification();
  const queryClient = useQueryClient();

  return async (auction: PastAuction, epoch: number, successTitle: string) => {
    if (!wallet) return;
    const claim = [wallet, auction.chainId, auction.address, epoch].join();
    if (underWay.has(claim)) {
      openNotification({
        title: 'This claim is already waiting in your wallet.',
        hash: `claim-${Date.now()}`,
      });
      return;
    }
    underWay.add(claim);

    const isMined = await sendTransaction({
      chainId: auction.chainId,
      account: wallet,
      write: (sapi, onSafeWait) =>
        sapi.pastAuctions.claim(
          { auction: auction.address, epoch },
          onSafeWait
        ),
      ok: successTitle,
      fail: 'Error claiming rewards',
      explain: (e) =>
        revertName(e) === 'AlreadyClaimed'
          ? 'You already claimed this epoch'
          : undefined,
    });
    underWay.delete(claim);
    // the claim can still be mined when waiting for it fails
    clearSubgraphCache();
    if (!isMined) return;
    void queryClient.invalidateQueries({
      queryKey: pastAuctionKeys.unclaimed,
    });
    void updateBalance();
  };
};
