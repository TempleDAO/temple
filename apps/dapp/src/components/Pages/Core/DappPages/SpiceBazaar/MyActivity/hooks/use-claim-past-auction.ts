import { useQueryClient } from '@tanstack/react-query';
import { useTransaction } from 'hooks/use-transaction';
import { useWallet } from 'providers/WalletProvider';
import type { PastAuction } from 'services/past-auctions';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { clearSubgraphCache } from 'utils/subgraph';
import { revertName } from 'utils/viem/errors';

/** Claims one ended epoch. A failure shows a notification and does not throw. */
export const useClaimPastAuction = () => {
  const { wallet, updateBalance } = useWallet();
  const sendTransaction = useTransaction();
  const queryClient = useQueryClient();

  return async (auction: PastAuction, epoch: number, successTitle: string) => {
    if (!wallet) return;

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
    // the claim can still be mined when waiting for it fails
    clearSubgraphCache();
    if (!isMined) return;
    void queryClient.invalidateQueries({
      queryKey: pastAuctionKeys.unclaimed,
    });
    void updateBalance();
  };
};
