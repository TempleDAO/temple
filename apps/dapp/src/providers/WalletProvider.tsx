import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useState,
  useMemo,
} from 'react';
import { BigNumber, ethers, Signer } from 'ethers';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import { useQuery } from '@tanstack/react-query';
import type { EIP1193Provider } from 'viem';
import { type Connector, useAccount, useConfig, useSwitchChain } from 'wagmi';

import { useNotification } from 'providers/NotificationProvider';
import { NoWalletAddressError } from 'providers/errors';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import { toAtto } from 'utils/bigNumber';
import { asyncNoop } from 'utils/helpers';
import { WalletState, Balance } from 'providers/types';
import {
  ERC20__factory,
  TempleTeamPayments__factory,
  ERC20,
} from 'types/typechain';
import { ZERO } from 'utils/bigNumber';
import { estimateAndMine } from 'utils/ethers';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/config';
import { isUserRejection } from 'utils/viem/errors';
import { disconnectAll } from 'utils/wallet/keep-current-wallet';

const { contracts, teamPayments, tokens } = getAppConfig();

// We want to save gas burn $ for the Templars,
// so we approving 1M up front, so only 1 approve TXN is required for approve
const DEFAULT_ALLOWANCE = toAtto(100000000);

const INITIAL_STATE: WalletState = {
  balance: {
    DAI: ZERO,
    TEMPLE: ZERO,
    OGTEMPLE: ZERO,
    TGLD: ZERO,
  },
  wallet: undefined,
  walletAddress: undefined,
  isConnected: false,
  isReconnecting: false,
  chainId: undefined,
  connect: () => {},
  disconnect: asyncNoop,
  signer: null,
  updateBalance: asyncNoop,
  collectTempleTeamPayment: asyncNoop,
  ensureAllowance: asyncNoop,
  ensureAllowanceWithSigner: asyncNoop,
  ethersProvider: null,
  // new properties
  switchNetwork: asyncNoop,
  getConnectedSigner: () => {
    throw new Error('Not implemented');
  },
};

/**
 * The connected wallet's EIP-1193 provider. wagmi looks it up asynchronously,
 * so it is undefined for a moment after the wallet connects.
 */
const useConnectorProvider = () => {
  const { connector: current } = useAccount();
  // Until a page load reconnects the wallet, this is a copy from storage
  // without its methods.
  const connector = current && 'getProvider' in current ? current : undefined;
  const [resolved, setResolved] = useState<{
    connector: Connector;
    provider: EIP1193Provider;
  }>();

  useEffect(() => {
    if (!connector) return;
    let stale = false;
    connector.getProvider().then(
      (provider) => {
        if (stale || !provider) return;
        setResolved({ connector, provider: provider as EIP1193Provider });
      },
      (error) => console.error('Failed to reach the wallet:', error)
    );
    return () => {
      stale = true;
    };
  }, [connector]);

  return resolved && resolved.connector === connector
    ? resolved.provider
    : undefined;
};

const WalletContext = createContext<WalletState>(INITIAL_STATE);

export const WalletProvider = (props: PropsWithChildren<object>) => {
  const { children } = props;

  const provider = useConnectorProvider();
  const { address, chainId: accountChainId, isReconnecting } = useAccount();
  const { openConnectModal } = useConnectModal();
  const config = useConfig();
  const { switchChainAsync } = useSwitchChain();
  const { papi } = useApiManager();

  // Until the provider is known the wallet can't sign, so show none.
  const walletAddress = provider ? address : undefined;
  const chainId = provider ? accountChainId : undefined;

  const connect = useCallback(() => openConnectModal?.(), [openConnectModal]);

  const disconnect = useCallback(() => disconnectAll(config), [config]);

  // The code still on ethers gets its provider and signer from here. "any"
  // lets the wallet change network; a new provider on each change makes the
  // code that depends on it read again.
  const ethersProvider = useMemo(
    () =>
      provider && chainId
        ? new ethers.providers.Web3Provider(
            provider as ethers.providers.ExternalProvider,
            'any'
          )
        : null,
    [provider, chainId]
  );
  const signer = useMemo(
    () =>
      ethersProvider && walletAddress
        ? ethersProvider.getSigner(walletAddress)
        : null,
    [ethersProvider, walletAddress]
  );

  const getConnectedSigner = useCallback(() => {
    if (!provider || !walletAddress) {
      throw new Error('No wallet connected');
    }
    return new ethers.providers.Web3Provider(
      provider as ethers.providers.ExternalProvider,
      'any'
    ).getSigner(walletAddress);
  }, [provider, walletAddress]);

  // Resolves whether or not the wallet switched, so callers check the chain.
  const switchNetwork = useCallback(
    async (chainId: number) => {
      try {
        await switchChainAsync({ chainId });
      } catch (error) {
        if (!isUserRejection(error)) {
          console.error('Failed to switch network:', error);
        }
      }
    },
    [switchChainAsync]
  );

  const { openNotification } = useNotification();

  const TTL_IN_SECONDS = 30;

  const { data: balanceData = INITIAL_STATE.balance, refetch: refetchBalance } =
    useQuery({
      queryKey: ['walletBalance', walletAddress],
      queryFn: () =>
        walletAddress ? getBalance(walletAddress) : INITIAL_STATE.balance,
      staleTime: TTL_IN_SECONDS * 1000, // 30 seconds
      refetchOnWindowFocus: false,
      enabled: !!walletAddress,
    });

  const getBalance = useCallback(
    async (walletAddress: string) => {
      if (!walletAddress) {
        throw new NoWalletAddressError();
      }

      let response: Balance = {
        TEMPLE: ZERO,
        OGTEMPLE: ZERO,
        DAI: ZERO,
        TGLD: ZERO,
      };

      if (tokens.daiToken.address) {
        const daiBalance = await papi.getTokenBalance(
          walletAddress,
          tokens.daiToken
        );
        response = { ...response, DAI: daiBalance };
      }

      if (tokens.ogTempleToken.address) {
        const ogTempleBalance = await papi.getTokenBalance(
          walletAddress,
          tokens.ogTempleToken
        );
        response = { ...response, OGTEMPLE: ogTempleBalance };
      }

      if (tokens.templeToken.address) {
        const templeBalance = await papi.getTokenBalance(
          walletAddress,
          tokens.templeToken
        );
        response = { ...response, TEMPLE: templeBalance };
      }

      if (contracts.templeGoldStaking.address) {
        const tgldBalance = await papi.getTokenBalance(
          walletAddress,
          tokens.templeGoldToken
        );
        response = { ...response, TGLD: tgldBalance };
      }

      return response;
    },
    [papi]
  );

  const updateBalance = useCallback(async () => {
    await refetchBalance();
  }, [refetchBalance]);

  /**
   * Always use this to increase allowance for TOKENS
   * @param tokenName
   * @param token
   * @param spender
   * @param minAllowance
   */

  const ensureAllowance = useCallback(
    async (
      tokenName: string,
      token: ERC20,
      spender: string,
      minAllowance: BigNumber
    ) => {
      // pre-condition
      if (!walletAddress || !signer) {
        throw new NoWalletAddressError();
      }

      const allowance = await token.allowance(walletAddress, spender);

      if (allowance.lt(minAllowance)) {
        // increase allowance
        const populatedTransaction = await token.populateTransaction.approve(
          spender,
          DEFAULT_ALLOWANCE
        );

        const receipt = await estimateAndMine(signer, populatedTransaction);

        // Show feedback to user
        openNotification({
          title: `${tokenName} allowance approved`,
          hash: receipt.transactionHash,
        });
      }
    },
    [walletAddress, signer, openNotification]
  );

  // The reason we have this is that, with the new network agnostic implementation
  // we can't use the contract bound to a signer that might not be on the right chain
  // or a wallet signer at all. So it could cause problems.
  // This should be moved to a new signer api with a better approach but it's fine for now
  const ensureAllowanceWithSigner = useCallback(
    async (
      tokenName: string,
      tokenAddress: string,
      spenderAddress: string,
      minAllowance: BigNumber,
      shouldUseMinAllowance = false,
      signer: Signer
    ) => {
      // pre-condition
      if (!walletAddress || !signer) {
        throw new NoWalletAddressError();
      }

      const tokenContract = new ERC20__factory(signer).attach(tokenAddress);

      // The wallet may have changed account since it gave the signer.
      const allowance = await tokenContract.allowance(
        await signer.getAddress(),
        spenderAddress
      );

      if (allowance.lt(minAllowance)) {
        // increase allowance
        const populatedTransaction =
          await tokenContract.populateTransaction.approve(
            spenderAddress,
            shouldUseMinAllowance ? minAllowance : DEFAULT_ALLOWANCE
          );

        const receipt = await estimateAndMine(signer, populatedTransaction);

        // Show feedback to user
        openNotification({
          title: `${tokenName} allowance approved`,
          hash: receipt.transactionHash,
        });
      }
    },
    [walletAddress, openNotification]
  );

  const collectTempleTeamPayment = useCallback(
    async (epoch: number) => {
      if (walletAddress && signer && teamPayments) {
        const contractAddress = teamPayments[epoch].address;
        const teamPaymentContract = new TempleTeamPayments__factory(
          signer
        ).attach(contractAddress);

        const collectTxn = await teamPaymentContract.claim();
        const txnReceipt = await collectTxn.wait();

        openNotification({
          title: `${
            epoch <= 14 ? TICKER_SYMBOL.TEMPLE_TOKEN : TICKER_SYMBOL.DAI
          } claimed`,
          hash: collectTxn.hash,
        });

        return txnReceipt;
      } else {
        console.error('Missing wallet address');
      }
    },
    [walletAddress, signer, openNotification]
  );

  const contextValue = useMemo(
    () => ({
      balance: balanceData,
      wallet: walletAddress,
      walletAddress,
      isConnected: !!walletAddress,
      // wagmi goes on to try the other wallets once this one is back
      isReconnecting: isReconnecting && !walletAddress,
      chainId,
      connect,
      disconnect,
      signer,
      updateBalance,
      collectTempleTeamPayment,
      ensureAllowance,
      ensureAllowanceWithSigner,
      ethersProvider,
      switchNetwork,
      getConnectedSigner,
    }),
    [
      balanceData,
      walletAddress,
      isReconnecting,
      chainId,
      connect,
      disconnect,
      signer,
      updateBalance,
      collectTempleTeamPayment,
      ensureAllowance,
      ensureAllowanceWithSigner,
      ethersProvider,
      switchNetwork,
      getConnectedSigner,
    ]
  );

  return (
    <WalletContext.Provider value={contextValue}>
      {children}
    </WalletContext.Provider>
  );
};

export const useWallet = () => useContext(WalletContext);
