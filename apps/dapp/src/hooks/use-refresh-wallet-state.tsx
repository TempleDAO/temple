import { useCallback, useState } from 'react';
import { useWallet } from 'providers/WalletProvider';
import { useStaking } from 'providers/StakingProvider';

/**
 * Load new data for the connected wallet
 */
export const useRefreshWalletState = (): [
  { isLoading: boolean },
  () => Promise<void>
] => {
  const [isLoading, setIsLoading] = useState(false);
  const { isConnected, updateBalance } = useWallet();
  const { updateApy, updateLockedEntries } = useStaking();

  const refresh = useCallback(async () => {
    if (!isConnected) {
      return;
    }

    setIsLoading(true);

    try {
      await Promise.all([updateBalance(), updateLockedEntries(), updateApy()]);
    } catch (e) {
      console.error('Failed to refresh wallet state', e);
    } finally {
      setIsLoading(false);
    }
  }, [
    isConnected,
    updateBalance,
    updateLockedEntries,
    updateApy,
    setIsLoading,
  ]);

  return [
    {
      isLoading,
    },
    refresh,
  ];
};
