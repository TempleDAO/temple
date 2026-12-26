// src/components/Pages/Core/DappPages/SpiceBazaar/components/SpiceBazaarTOS.tsx

import { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';
import { Button } from 'components/Button/Button';
import { useWallet } from 'providers/WalletProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/newenv';
import { useConnectWallet } from '@web3-onboard/react';
import * as breakpoints from 'styles/breakpoints';
import { backgroundImage, buttonResets } from 'styles/mixins';
import close from 'assets/icons/close.svg';
import { SpiceBazaarTOSContent } from './SpiceBazaarTOSContent';
import {
  buildSpiceBazaarTosMessage,
  checkSafeTosSignature,
  getPendingTosTimestamp,
  getSafeAppUrl,
  getSafeThreshold,
  getSpiceBazaarTosStorageKey,
  isSpiceBazaarTosSignatureValidAsync,
  setPendingTosTimestamp,
} from 'utils/spiceBazaarTos';
import type { Signer } from 'ethers';

interface SpiceBazaarTOSProps {
  onSuccess: () => void;
  onCancel: () => void;
}

const WALLET_CONNECTION_ERROR = 'Connect a wallet to sign the Terms.';

export const SpiceBazaarTOS = ({
  onSuccess,
  onCancel,
}: SpiceBazaarTOSProps) => {
  const {
    wallet: walletAddress,
    getConnectedSigner,
    switchNetwork,
  } = useWallet();
  const [{}, connect] = useConnectWallet();
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isWalletConnected = !!walletAddress;
  // Resume and poll on the auction chain even if WalletConnect changes networks.
  const { papi } = useApiManager();
  const safeProvider = papi.getProvider(getAppConfig().granary.chainId);
  // a Safe whose owners are still signing: the message, and how far they've got
  const [safe, setSafe] = useState<{
    wallet: string;
    timestamp: string;
    threshold: number;
    signed: number;
    url?: string;
  }>();
  // the owners can finish after the modal closed: their signature is still
  // stored, but the deposit doesn't go ahead on its own
  const open = useRef(true);
  const done = useRef(false);
  const success = useRef(onSuccess);
  success.current = onSuccess;
  // a signature finishing for a wallet that's no longer connected is stored,
  // but starts nothing for the wallet that is
  const connected = useRef(walletAddress);
  connected.current = walletAddress;
  const isConnected = (wallet: string) =>
    connected.current?.toLowerCase() === wallet.toLowerCase();
  // switched wallets mid-wait: the old Safe's wait is over here
  useEffect(() => {
    setSafe((s) => (s && !isConnected(s.wallet) ? undefined : s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletAddress]);
  useEffect(() => {
    // set on every mount: StrictMode's test unmount would leave it false
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const finishSafe = (wallet: string, timestamp: string, signature: string) => {
    if (done.current) return;
    done.current = true;
    window.localStorage[getSpiceBazaarTosStorageKey(wallet)] = JSON.stringify({
      signature,
      timestamp,
      walletAddress: wallet,
      isContractWallet: true,
    });
    setPendingTosTimestamp(wallet, undefined);
    if (open.current && isConnected(wallet)) success.current();
  };

  // show the wait, and start looking for the owners' signature
  const showWait = async (
    wallet: string,
    timestamp: string,
    threshold: number,
    signed: number,
    provider: NonNullable<Signer['provider']>
  ) => {
    const { chainId } = await provider.getNetwork();
    if (open.current && !done.current)
      setSafe({
        wallet,
        timestamp,
        threshold,
        signed,
        url: getSafeAppUrl(wallet, chainId),
      });
  };

  // A Safe whose owners are already signing the terms: carry on if they're
  // done, else open on the wait instead of the terms and a new prompt.
  useEffect(() => {
    const wallet = walletAddress;
    const timestamp = wallet && getPendingTosTimestamp(wallet);
    const provider = safeProvider;
    if (!wallet || !timestamp || !provider) return;
    let live = true;
    (async () => {
      const threshold = await getSafeThreshold(wallet, provider);
      if (!live || threshold === undefined) return;
      const progress = await checkSafeTosSignature(
        wallet,
        timestamp,
        threshold,
        provider
      );
      if (!live || !progress) return;
      if (progress.signature)
        return finishSafe(wallet, timestamp, progress.signature);
      if (progress.signed > 0)
        await showWait(wallet, timestamp, threshold, progress.signed, provider);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletAddress]);

  // while the owners sign, look for their finished signature every 10s
  useEffect(() => {
    if (!safe) return;
    const provider = safeProvider;
    if (!provider) return;
    const { wallet, timestamp, threshold } = safe;
    const id = setInterval(async () => {
      const progress = await checkSafeTosSignature(
        wallet,
        timestamp,
        threshold,
        provider
      );
      if (!progress) return;
      if (progress.signature) finishSafe(wallet, timestamp, progress.signature);
      else
        setSafe((s) =>
          s?.timestamp === timestamp ? { ...s, signed: progress.signed } : s
        );
    }, 10_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safe?.wallet, safe?.timestamp]);

  // A Safe with more than one owner to sign can't answer at once: it returns
  // nothing usable, or nothing at all, while the owners sign in Safe's app.
  // Ask for one message, kept until it's signed, and wait for the owners.
  const signWithSafe = async (
    activeSigner: Signer,
    provider: NonNullable<Signer['provider']>,
    wallet: string,
    threshold: number
  ) => {
    const pending = getPendingTosTimestamp(wallet);
    const timestamp = pending ?? new Date().toISOString();
    setPendingTosTimestamp(wallet, timestamp);
    // the owners may have signed it already, after an earlier try
    const progress = await checkSafeTosSignature(
      wallet,
      timestamp,
      threshold,
      provider
    );
    if (progress?.signature)
      return finishSafe(wallet, timestamp, progress.signature);
    await showWait(
      wallet,
      timestamp,
      threshold,
      progress?.signed ?? 0,
      provider
    );
    // Safe already holds this message: its owners sign it there, so don't
    // ask the wallet again
    if (pending && progress && progress.signed > 0) return;
    // closed or switched wallets during the lookups: don't prompt the wallet
    if (!open.current || !isConnected(wallet)) return;
    // a wallet holding every owner's key can answer the full signature at once
    activeSigner
      .signMessage(buildSpiceBazaarTosMessage(wallet, timestamp))
      .then(async (signature) => {
        if (!signature || signature === '0x') return;
        const { isValid } = await isSpiceBazaarTosSignatureValidAsync(
          wallet,
          timestamp,
          signature,
          provider
        );
        if (isValid) finishSafe(wallet, timestamp, signature);
      })
      .catch((err: { code?: number | string; message?: string }) => {
        console.error('TOS signature failed:', err);
        if (!open.current || done.current) return;
        if (err?.code === 'ACTION_REJECTED' || err?.code === 4001) {
          setSafe(undefined);
          setError('Signature rejected. Please try again.');
        } else {
          // the owners can still sign it in Safe's app
          setError(
            `${err?.message || 'Signature failed.'} Still checking your Safe.`
          );
        }
      });
  };

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const threshold = 10;
    const isBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      threshold;

    if (isBottom && !hasScrolledToBottom) {
      setHasScrolledToBottom(true);
    }
  };

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    // Check if content is already fully visible (no scrolling needed)
    if (container.scrollHeight <= container.clientHeight) {
      setHasScrolledToBottom(true);
    }
  }, []);

  const handleSign = async () => {
    if (!walletAddress) {
      setError(WALLET_CONNECTION_ERROR);
      return;
    }

    // Clear any previous error when retrying
    setError(null);
    setIsLoading(true);

    try {
      // sign on the Granary's network, as a deposit does: a Safe is looked up,
      // and its signature checked, on the chain the wallet is on
      const { chainId } = getAppConfig().granary;
      if ((await getConnectedSigner().getChainId()) !== chainId)
        await switchNetwork(chainId);
      const activeSigner = getConnectedSigner();
      if ((await activeSigner.getChainId()) !== chainId)
        throw new Error('Switch your wallet to the Granary network');
      if (!activeSigner?.provider) {
        throw new Error('No signer provider');
      }

      const safeThreshold = await getSafeThreshold(walletAddress, safeProvider);
      if (safeThreshold !== undefined) {
        await signWithSafe(
          activeSigner,
          safeProvider,
          walletAddress,
          safeThreshold
        );
        return;
      }

      const normalizedWallet = walletAddress.toLowerCase();
      const messageWallet = walletAddress;
      const timestamp = new Date().toISOString();
      const message = buildSpiceBazaarTosMessage(messageWallet, timestamp);
      // closed or switched wallets during the network switch: don't prompt
      if (!open.current || !isConnected(messageWallet)) return;
      const signature = await activeSigner.signMessage(message);

      if (!signature) {
        throw new Error('Empty signature');
      }

      const provider = activeSigner.provider;
      if (!provider) {
        throw new Error('No provider available');
      }

      const { isValid, isContractWallet } =
        await isSpiceBazaarTosSignatureValidAsync(
          messageWallet,
          timestamp,
          signature,
          provider
        );
      if (!isValid) {
        throw new Error('Signature does not match connected wallet');
      }

      // Store signature with timestamp only after a valid signature
      const tosData = JSON.stringify({
        signature,
        timestamp,
        walletAddress: messageWallet,
        isContractWallet,
      });
      window.localStorage[getSpiceBazaarTosStorageKey(normalizedWallet)] =
        tosData;
      // closed while the wallet was signing: keep the signature, but don't
      // start a deposit nobody is waiting for
      if (open.current && isConnected(messageWallet)) onSuccess();
    } catch (err: unknown) {
      console.error('TOS signature failed:', err);
      const typedError = err as { code?: number | string; message?: string };
      // Show error message instead of closing the modal
      const errorMessage =
        typedError?.code === 'ACTION_REJECTED' || typedError?.code === 4001
          ? 'Signature rejected. Please try again.'
          : typedError?.message || 'Signature failed. Please try again.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Container>
      <CloseIcon onClick={onCancel} />
      <TitleContainer>
        <Title>Granary Terms</Title>
      </TitleContainer>

      <ScrollContainer ref={scrollContainerRef} onScroll={handleScroll}>
        <TOSText>
          <SpiceBazaarTOSContent />
        </TOSText>
      </ScrollContainer>

      <ConfirmationText>
        <ConfirmationTitle>
          BY CLICKING &quot;I AGREE&quot;, YOU:
        </ConfirmationTitle>
        <ConfirmationList>
          <li>
            confirm you have read and agree to be bound by these Terms and the{' '}
            <a href="/privacypolicy" target="_blank" rel="noopener noreferrer">
              Privacy Policy
            </a>
            ;
          </li>
          <li>
            confirm you are not a Restricted Person and are not using VPN/proxy
            to evade controls;
          </li>
          <li>
            acknowledge Granary is not your broker/dealer/adviser/custodian and
            provides no advice;
          </li>
          <li>
            acknowledge on-chain transactions are final and you assume all
            risks;
          </li>
          <li>
            agree to the disclaimers, limitation of liability, indemnity, and
            dispute resolution provisions
          </li>
        </ConfirmationList>
      </ConfirmationText>

      {error && (
        <ErrorMessage>
          <ErrorText>{error}</ErrorText>
        </ErrorMessage>
      )}

      {safe ? (
        <Waiting>
          Waiting for your Safe&apos;s owners to sign the terms
          {safe.signed > 0 &&
            ` (${safe.signed} of ${safe.threshold} so far)`}.{' '}
          {safe.url ? (
            <a href={safe.url} target="_blank" rel="noopener noreferrer">
              Sign it in the Safe app
            </a>
          ) : (
            'Sign it in your Safe'
          )}
          . This carries on by itself once they have.
        </Waiting>
      ) : isWalletConnected ? (
        <SignButton
          onClick={handleSign}
          disabled={!hasScrolledToBottom || isLoading}
        >
          {isLoading ? 'SIGNING...' : 'I AGREE'}
        </SignButton>
      ) : (
        <SignButton
          onClick={() => {
            connect();
          }}
        >
          CONNECT WALLET
        </SignButton>
      )}
    </Container>
  );
};

const Container = styled.div`
  display: flex;
  flex-direction: column;
  width: 90vw;
  max-width: 600px;
  padding: 0px 24px 10px 24px;
  gap: 24px;
  background: ${({ theme }) => theme.palette.black};
  position: relative;

  ${breakpoints.phoneAndAbove(`
    padding: 0px 32px 10px 32px;
  `)}
`;

const CloseIcon = styled.button`
  ${backgroundImage(close)}
  ${buttonResets}
  width: 24px;
  height: 24px;
  position: absolute;
  right: 2rem;
  top: 26.5px;
  z-index: 10;
`;

const TitleContainer = styled.div`
  display: flex;
  flex-direction: row;
  height: 77px;
  width: 100%;
  justify-content: center;
  align-items: center;
  background: ${({ theme }) => theme.palette.gradients.grey};
`;

const Title = styled.h3`
  display: flex;
  color: ${({ theme }) => theme.palette.brandLight};
  font-size: 24px;
  line-height: 44px;
  text-align: center;
  margin: 0px;
`;

const ScrollContainer = styled.div`
  display: flex;
  flex-direction: column;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 12px;
  border: 1px solid ${({ theme }) => theme.palette.brand};
  border-radius: 10px;
  background: ${({ theme }) => theme.palette.brandDarker};
  padding: 20px;

  /* Custom scrollbar styling */
  &::-webkit-scrollbar {
    width: 8px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.palette.black};
    border-radius: 4px;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.palette.brand};
    border-radius: 4px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: ${({ theme }) => theme.palette.brandLight};
  }
`;

const TOSText = styled.div`
  color: ${({ theme }) => theme.palette.brandLight};
  font-size: 14px;
  line-height: 1.6;

  ${breakpoints.phoneAndAbove(`
    font-size: 15px;
  `)}
`;

const ConfirmationText = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  border: 2px solid transparent;
  border-image-source: linear-gradient(
    180deg,
    rgba(149, 97, 63, 0.1) 0%,
    rgba(255, 255, 255, 0) 100%
  );
  border-image-slice: 1;
  border-radius: 6px;
  padding: 16px 10px 16px 10px;
  gap: 12px;
  background: #24272c;
`;

const ConfirmationTitle = styled.div`
  font-size: 12px;
  font-weight: 700;
  color: ${({ theme }) => theme.palette.brandLight};
  text-transform: uppercase;
  letter-spacing: 0.5px;
  line-height: 18px;
`;

const ConfirmationList = styled.ul`
  margin: 0;
  padding-left: 20px;
  color: ${({ theme }) => theme.palette.brandLight};
  font-size: 12px;
  line-height: 18px;
  font-weight: 700;

  li {
    margin-bottom: 8px;

    &:last-child {
      margin-bottom: 0;
    }
  }
`;

const ErrorMessage = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: rgba(220, 38, 38, 0.1);
  border: 1px solid rgba(220, 38, 38, 0.3);
  border-radius: 8px;
  width: 100%;
`;

const ErrorText = styled.p`
  margin: 0;
  color: #fca5a5;
  font-size: 14px;
  line-height: 18px;
  font-weight: 600;
`;

const Waiting = styled.p`
  margin: 0;
  text-align: center;
  color: ${({ theme }) => theme.palette.brandLight};
  font-size: 14px;
  line-height: 20px;

  a {
    color: ${({ theme }) => theme.palette.brand};
    text-decoration: underline;
  }
`;

const SignButton = styled(Button)`
  padding: 10px 20px;
  width: auto;
  height: min-content;
  align-self: center;
  background: linear-gradient(90deg, #58321a 20%, #95613f 84.5%);
  border: 1px solid ${({ theme }) => theme.palette.brandDark};
  box-shadow: 0px 0px 20px 0px #de5c0666;
  border-radius: 10px;
  font-size: 16px;
  line-height: 20px;
  font-weight: 700;
  color: ${({ theme }) => theme.palette.brandLight};

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;
