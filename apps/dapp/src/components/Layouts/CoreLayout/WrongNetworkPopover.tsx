import { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { useLocation } from 'react-router-dom';

import { UnstyledList } from 'styles/common';
import { Button } from 'components/Button/Button';
import { NETWORK_AGNOSTIC_ROUTE_PATTERNS } from 'constants/routes';

import { Popover } from 'components/Popover';
import { Nullable } from 'types/util';
import { useSwitchChain } from 'wagmi';
import { useWallet } from 'providers/WalletProvider';
import { txErrorMessage } from 'utils/viem/errors';
import {
  ENV_CHAIN_MAPPING,
  MAINNET_CHAIN,
  getChainById,
  isSupportedChain,
} from 'utils/envChainMapping';

const ENV_VARS = import.meta.env;
const ENV = ENV_VARS.VITE_ENV;
const IS_PROD = ENV === 'production';

export const WrongNetworkPopover = () => {
  const { chainId: currentNetworkId } = useWallet();
  const { switchChainAsync, isPending: loading } = useSwitchChain();
  const { pathname } = useLocation();

  const isNetworkAgnosticRoute = useMemo(
    () =>
      pathname === '/' ||
      NETWORK_AGNOSTIC_ROUTE_PATTERNS.some((pattern) =>
        pathname.startsWith(pattern)
      ),
    [pathname]
  );

  const currentChain = getChainById(currentNetworkId);
  const [dismissedChainId, setDismissedChainId] = useState<number>();
  const [isOpen, setIsOpen] = useState(false);

  const [error, setError] = useState<Nullable<string>>(null);

  const defaultChainForEnv = ENV_CHAIN_MAPPING.get(ENV) || MAINNET_CHAIN;

  useEffect(() => {
    if (
      loading ||
      !currentNetworkId ||
      dismissedChainId === currentNetworkId ||
      isNetworkAgnosticRoute
    ) {
      return;
    }

    const isSupported = isSupportedChain(currentNetworkId);
    if (
      (!isSupported && !isOpen) ||
      defaultChainForEnv.id !== currentNetworkId
    ) {
      setIsOpen(true);
    } else if (isSupported && isOpen) {
      setIsOpen(false);
    }
  }, [
    currentNetworkId,
    setIsOpen,
    isOpen,
    loading,
    dismissedChainId,
    defaultChainForEnv,
    isNetworkAgnosticRoute,
  ]);

  const onDismiss = () => {
    // Only allow dismissing popover in staging and dev environments.
    setIsOpen(false);
    setDismissedChainId(currentNetworkId);
  };

  const switchNetwork = async () => {
    setError(null);
    try {
      await switchChainAsync({ chainId: defaultChainForEnv.id });
    } catch (e) {
      // Shown for a rejection too: a wallet that can't switch may report one.
      setError(txErrorMessage(e));
    }
  };

  return (
    <Popover
      isOpen={isOpen}
      onClose={onDismiss}
      showCloseButton={!IS_PROD}
      header="Wrong Network"
    >
      <Message>
        {IS_PROD || !defaultChainForEnv ? (
          <>This app only works on Ethereum Mainnet.</>
        ) : (
          <>
            The default chain for {ENV} is {defaultChainForEnv.name}.
          </>
        )}
      </Message>
      <Menu>
        <li>
          <SwitchNetworkButton
            role="button"
            isSmall
            disabled={loading}
            onClick={switchNetwork}
          >
            Switch to {defaultChainForEnv.name}
          </SwitchNetworkButton>
        </li>
        {!IS_PROD && (
          <li>
            <SwitchNetworkButton
              role="button"
              isSmall
              disabled={loading}
              onClick={onDismiss}
            >
              {currentChain?.name ? (
                <>Continue with {currentChain.name}</>
              ) : (
                <>Continue</>
              )}
            </SwitchNetworkButton>
          </li>
        )}
      </Menu>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </Popover>
  );
};

const Message = styled.p`
  text-align: center;
  color: ${({ theme }) => theme.palette.brand};
  margin: 0 0 3rem;
`;

const SwitchNetworkButton = styled(Button)`
  border: 1px solid;
  color: ${({ theme }) => theme.palette.brand};
  margin: 0;
`;

const ErrorMessage = styled.span`
  display: flex;
  justify-content: center;
  color: ${({ theme }) => theme.palette.enclave.chaos};
  margin: 1rem 0 0;
`;

const Menu = styled(UnstyledList)`
  > li {
    ${SwitchNetworkButton} {
      border-bottom: none;
    }

    &:last-of-type {
      ${SwitchNetworkButton} {
        border-bottom: 1px solid;
      }
    }
  }
`;
