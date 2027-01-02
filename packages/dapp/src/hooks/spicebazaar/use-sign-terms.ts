import { useCallback, useEffect, useRef, useState } from 'react';
import { getAddress } from 'viem';
import { useConfig } from 'wagmi';
import { getAccount } from 'wagmi/actions';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';
import { useWallet } from 'providers/WalletProvider';
import { safeMsigService, type SafeWaiting } from 'utils/safe';
import { resumeTerms, signTerms, type TermsOutcome } from 'utils/signTerms';
import { getPublicClient } from 'utils/viem/clients';
import { isUserRejection, txErrorMessage } from 'utils/viem/errors';

const { chains, granary } = getAppConfig();

// The terms are signed on the Granary's network, as a deposit is: a Safe is
// looked up, and its signature checked, there.
const termsChain = () => {
  const { chainId } = granary;
  const chain = chains.find((c) => c.id === chainId);
  if (!chain) throw new Error(`No chain configured for chain id ${chainId}`);
  return {
    service: safeMsigService(chainId, chain.safeShortName),
    publicClient: getPublicClient(chainId),
  };
};

/**
 * Signs the Granary terms with the connected wallet. If a Safe's owners
 * started signing earlier, it carries on waiting for them by itself. Calls
 * onSigned unless the wallet changed or the terms closed first.
 */
export const useSignTerms = (onSigned: () => void) => {
  const config = useConfig();
  const { connectSigner } = useApiManager();
  const { walletAddress, switchNetwork } = useWallet();
  const [isSigning, setIsSigning] = useState(false);
  const [waiting, setWaiting] = useState<SafeWaiting>();
  const [error, setError] = useState<string>();

  const latestOnSigned = useRef(onSigned);
  useEffect(() => {
    latestOnSigned.current = onSigned;
  });

  // One controller per wallet: switching wallets, or closing, ends its wait.
  const controller = useRef<AbortController>(undefined);

  const run = useCallback(
    async (signal: AbortSignal, start: () => Promise<TermsOutcome>) => {
      setError(undefined);
      try {
        const outcome = await start();
        if (signal.aborted) return;
        if (outcome.kind === 'signed') latestOnSigned.current();
        if (outcome.kind === 'failed') setError(outcome.message);
      } catch (e) {
        if (signal.aborted) return;
        console.error('TOS signature failed:', e);
        setError(
          isUserRejection(e)
            ? 'Signature rejected. Please try again.'
            : txErrorMessage(e)
        );
      } finally {
        if (!signal.aborted) {
          setIsSigning(false);
          setWaiting(undefined);
        }
      }
    },
    []
  );

  useEffect(() => {
    setIsSigning(false);
    setWaiting(undefined);
    setError(undefined);
    if (!walletAddress) return;
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    void run(signal, () =>
      resumeTerms({
        ...termsChain(),
        account: getAddress(walletAddress),
        onWaiting: (w) => !signal.aborted && setWaiting(w),
        signal,
      })
    );
    // sign() may have replaced it since
    return () => controller.current?.abort();
  }, [walletAddress, run]);

  const sign = useCallback(async () => {
    if (!walletAddress) return;
    // ends a resume that is still looking
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    setIsSigning(true);
    await run(signal, async () => {
      const { chainId } = granary;
      if (getAccount(config).chainId !== chainId) await switchNetwork(chainId);
      if (signal.aborted) return { kind: 'stopped' };
      const account = getAddress(walletAddress);
      const sapi = await connectSigner({ account, chainId }, signal);
      return signTerms({
        ...termsChain(),
        account,
        sign: sapi.terms.sign,
        onWaiting: (w) => !signal.aborted && setWaiting(w),
        signal,
      });
    });
  }, [config, connectSigner, run, switchNetwork, walletAddress]);

  return { sign, isSigning, waiting, error };
};
