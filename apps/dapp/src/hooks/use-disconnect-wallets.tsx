import { useCallback } from 'react';
import { useConfig } from 'wagmi';
import { useNotification } from 'providers/NotificationProvider';
import { disconnectAll } from 'utils/wallet/keep-current-wallet';

/** Disconnects every wallet, and tells the user if one stays connected. */
export const useDisconnectWallets = () => {
  const config = useConfig();
  const { openNotification } = useNotification();

  return useCallback(async () => {
    try {
      await disconnectAll(config);
    } catch {
      openNotification({
        title: 'Failed to disconnect. Check your connection and try again.',
        hash: `error-${Date.now()}`,
        isError: true,
      });
    }
  }, [config, openNotification]);
};
