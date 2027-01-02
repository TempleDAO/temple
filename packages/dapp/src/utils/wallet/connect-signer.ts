import {
  type Config,
  ConnectorAccountNotFoundError,
  ConnectorChainMismatchError,
} from 'wagmi';
import { getAccount, getWalletClient } from 'wagmi/actions';
import { type ConnectSigner, createSignerApi } from 'services/SignerApi';
import { getAppConfig } from 'constants/config';
import type { ChainId } from 'constants/config/types';
import type { PublicClient } from 'utils/viem/types';
import { WalletChangedError } from 'utils/viem/errors';
import { guardWalletClient } from './guard-wallet-client';

// Reads the wallet afresh: wagmi keeps the client it makes at render, so a
// network switch can leave that one stale.
export const createConnectSigner =
  (
    config: Config,
    getClient: (chainId: ChainId) => PublicClient
  ): ConnectSigner =>
  async ({ account, chainId }, signal, showSafePrompt) => {
    const { connector } = getAccount(config);
    if (!connector) throw new Error('Connect a wallet first.');
    try {
      const client = await getWalletClient(config, {
        account,
        chainId,
        // makes wagmi ask the wallet, not its own store
        connector,
      });
      return createSignerApi(getAppConfig(), {
        walletClient: guardWalletClient(client, connector, signal),
        publicClient: getClient(chainId),
        signal,
        showSafePrompt,
      });
    } catch (e) {
      if (e instanceof ConnectorAccountNotFoundError) {
        throw new WalletChangedError('account');
      }
      if (e instanceof ConnectorChainMismatchError) {
        const chain = config.chains.find((c) => c.id === chainId);
        throw new Error(`Switch your wallet to ${chain?.name}.`);
      }
      throw e;
    }
  };
