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
import { useConnectWallet, useSetChain } from '@web3-onboard/react';
import { useQuery } from '@tanstack/react-query';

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
import env from 'constants/env';
import { ZERO } from 'utils/bigNumber';
import { Nullable } from 'types/util';
import { estimateAndMine } from 'utils/ethers';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/newenv';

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

const WalletContext = createContext<WalletState>(INITIAL_STATE);

export const WalletProvider = (props: PropsWithChildren<object>) => {
  const { children } = props;

  const [{ wallet, connecting }] = useConnectWallet();
  const [signer, setSigner] = useState<Nullable<Signer>>(null);
  const [walletAddress, setWalletAddress] = useState<string | undefined>();
  const [ethersProvider, setEthersProvider] =
    useState<ethers.providers.Web3Provider | null>(null);

  const { papi } = useApiManager();

  // new methods and properties ---------------------------------------
  const [, setChain] = useSetChain();

  const getConnectedSigner = useCallback(() => {
    if (!wallet?.provider) {
      throw new Error('No wallet connected');
    }
    const provider = new ethers.providers.Web3Provider(wallet.provider, 'any');
    return provider.getSigner();
  }, [wallet]);

  const getCurrentChainId = useCallback(async (): Promise<number> => {
    if (!ethersProvider) {
      throw new Error('No provider available');
    }

    const { chainId } = await ethersProvider.getNetwork();
    return chainId;
  }, [ethersProvider]);

  const switchNetwork = useCallback(
    async (chainId: number) => {
      try {
        await setChain({ chainId: '0x' + chainId.toString(16) });

        const currentChainId = await getCurrentChainId();
        if (currentChainId !== chainId) {
          throw new Error(
            `Network switch failed: expected ${chainId}, but got ${currentChainId}`
          );
        }

        console.log(`Successfully switched to chain ${chainId}`);
      } catch (error) {
        console.error('Failed to switch network:', error);
      }
    },
    [getCurrentChainId, setChain]
  );

  // ------------------------------------------------------------

  useEffect(() => {
    if (wallet) {
      const ethersProvider = new ethers.providers.Web3Provider(wallet.provider);
      setEthersProvider(ethersProvider);
      setSigner(ethersProvider.getSigner());
      if (wallet.accounts.length > 0) {
        setWalletAddress(wallet.accounts[0].address);
      } else {
        setWalletAddress(undefined);
      }
    } else {
      setWalletAddress(undefined);
      setSigner(null);
      setEthersProvider(null);
    }
  }, [wallet, connecting]);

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

      if (getAppConfig().tokens.daiToken?.address) {
        const daiBalance = await papi.getTokenBalance(
          walletAddress,
          getAppConfig().tokens.daiToken
        );
        response = { ...response, DAI: daiBalance };
      }

      if (getAppConfig().tokens.ogTempleToken?.address) {
        const ogTempleBalance = await papi.getTokenBalance(
          walletAddress,
          getAppConfig().tokens.ogTempleToken
        );
        response = { ...response, OGTEMPLE: ogTempleBalance };
      }

      if (getAppConfig().tokens.templeToken?.address) {
        const templeBalance = await papi.getTokenBalance(
          walletAddress,
          getAppConfig().tokens.templeToken
        );
        response = { ...response, TEMPLE: templeBalance };
      }

      if (getAppConfig().contracts.templeGoldStaking.address) {
        const tgldBalance = await papi.getTokenBalance(
          walletAddress,
          getAppConfig().tokens.templeGoldToken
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
      // Should be ERC20, need to update Typechain (fix is in 8.0.x)
      erc20Token: any,
      spender: string,
      minAllowance: BigNumber,
      shouldUseMinAllowance = false
    ) => {
      // pre-condition
      if (!walletAddress || !signer) {
        throw new NoWalletAddressError();
      }

      const token = erc20Token as ERC20;
      const allowance = await token.allowance(walletAddress, spender);

      if (allowance.lt(minAllowance)) {
        // increase allowance
        const populatedTransaction = await token.populateTransaction.approve(
          spender,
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

      const allowance = await tokenContract.allowance(
        walletAddress,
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
      if (walletAddress && signer && env.contracts.teamPayments) {
        const contractAddress = env.contracts.teamPayments[epoch].address;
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
      isConnected: !!wallet,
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
      wallet,
      walletAddress,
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
