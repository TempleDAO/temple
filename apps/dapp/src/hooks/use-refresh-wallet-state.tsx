import { useCallback } from 'react';
import { useWallet } from 'providers/WalletProvider';
import { useStaking } from 'providers/StakingProvider';

/**
 * Load new data for the connected wallet
 */
export const useRefreshWalletState = () => {
  const { isConnected, updateBalance } = useWallet();
  const { updateLockedEntries } = useStaking();

  return useCallback(async () => {
    if (!isConnected) {
      return;
    }

    try {
      await Promise.all([updateBalance(), updateLockedEntries()]);
    } catch (e) {
      console.error('Failed to refresh wallet state', e);
    }
  }, [isConnected, updateBalance, updateLockedEntries]);
};
