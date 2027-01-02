import { useCallback } from 'react';
import { useDisconnect } from 'wagmi';
import { useNotification } from 'providers/NotificationProvider';

/** Disconnects the wallet, and tells the user if it fails to. */
export const useDisconnectWallet = () => {
  const { disconnectAsync } = useDisconnect();
  const { openNotification } = useNotification();

  return useCallback(async () => {
    try {
      await disconnectAsync();
    } catch {
      openNotification({
        title: 'Failed to disconnect. Check your connection and try again.',
        hash: `error-${Date.now()}`,
        isError: true,
      });
    }
  }, [disconnectAsync, openNotification]);
};
