import { createPublicClient, http } from 'viem';
import { getAppConfig } from 'constants/config';
import type { ChainId } from 'constants/config/types';
import type { PublicClient } from './types';

const clients = new Map<ChainId, PublicClient>();

/**
 * The client for reading a configured chain. It uses the dapp's own RPC, so it
 * answers without a wallet and whatever network the wallet is on.
 */
export function getPublicClient(chainId: ChainId): PublicClient {
  let client = clients.get(chainId);
  if (!client) {
    const chain = getAppConfig().chains.find((c) => c.id === chainId);
    if (!chain) {
      throw new Error(`No chain configured for chain id ${chainId}`);
    }
    client = createPublicClient({
      chain: chain.viemChain,
      transport: http(chain.rpcUrl),
      // Reads made together go out as one multicall.
      batch: { multicall: true },
    });
    clients.set(chainId, client);
  }
  return client;
}
