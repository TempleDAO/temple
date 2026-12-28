import { useCallback } from 'react';
import { useConfig } from 'wagmi';
import { useNotification } from 'providers/NotificationProvider';
import { disconnectAll } from 'utils/wallet/keep-current-wallet';

/** Disconnects every wallet, and tells the user if one fails to. */
export const useDisconnectWallets = () => {
  const config = useConfig();
  const { openNotification } = useNotification();

  return useCallback(async () => {
    try {
      await disconnectAll(config);
    } catch {
      openNotification({
        title:
          'Failed to disconnect fully. Your wallet may still show Temple as connected.',
        hash: `error-${Date.now()}`,
        isError: true,
      });
    }
  }, [config, openNotification]);
};
