import { useCallback, useEffect, useRef } from 'react';
import { getAddress } from 'viem';
import type { ChainId } from 'constants/config/types';
import { useApiManager } from 'hooks/use-api-manager';
import { useNotification } from 'providers/NotificationProvider';
import { useWallet } from 'providers/WalletProvider';
import { noticeText, SafeLostContactError } from 'utils/viem/errors';
import { runTransaction, type Transaction } from 'utils/wallet/run-transaction';

interface Request extends Transaction {
  chainId: ChainId;
  /** The notification once it is mined, and the start of the one if it fails. */
  ok: string;
  fail: string;
  /** Explains a failure. Undefined leaves it to the general text. */
  explain?: (e: unknown) => string | undefined;
  /** A Safe's owners are being waited for. */
  onWaiting?: () => void;
  /** Drops it as closing the page does. */
  signal?: AbortSignal;
}

/**
 * Sends a transaction and tells the user how it went. Answers whether it was
 * mined, and never throws. One that waits for an approval is dropped when
 * another starts or the page closes, so that the wallet isn't asked for a
 * second step nobody expects.
 */
export function useTransaction(): (request: Request) => Promise<boolean> {
  const { switchNetwork } = useWallet();
  const { papi, connectSigner } = useApiManager();
  const { openNotification } = useNotification();
  const latest = useRef<AbortController>();
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      latest.current?.abort();
    };
  }, []);

  return useCallback(
    async ({
      chainId,
      ok,
      fail,
      explain,
      onWaiting,
      signal,
      ...transaction
    }) => {
      // a caller that sends several goes on after the page closed
      if (!isOpen.current) return false;
      latest.current?.abort();
      const controller = (latest.current = new AbortController());
      signal?.addEventListener('abort', () => controller.abort());
      try {
        const { transactionHash: hash } = await runTransaction(
          {
            fetchAllowance: papi.tokens.fetchAllowance,
            connect: async (signal) => {
              await switchNetwork(chainId);
              const account = getAddress(transaction.account);
              return connectSigner({ account, chainId }, signal);
            },
            onApproved: (symbol, hash) =>
              openNotification({ title: `${symbol} allowance approved`, hash }),
            onSafeWait: (hash) => {
              // confirmed in the Safe after it was dropped, so nothing waits
              const isDropped = controller.signal.aborted;
              openNotification({
                title: isDropped
                  ? 'Sent to your Safe. Check there for the result.'
                  : 'Sent to your Safe. Waiting for it to execute.',
                // not a bare hash: a proposal's has no page on the explorer
                hash: `safe-${hash}`,
              });
              if (!isDropped) onWaiting?.();
            },
          },
          transaction,
          controller.signal
        );
        openNotification({ title: ok, hash });
        return true;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return false;
        console.error(fail, e);
        openNotification({
          title: `${fail}: ${explain?.(e) ?? noticeText(e)}`,
          hash: `error-${Date.now()}`,
          isError: true,
          // the user may need to check their Safe before trying again
          persistent: e instanceof SafeLostContactError,
        });
        return false;
      }
    },
    [papi, connectSigner, switchNetwork, openNotification]
  );
}
