import {
  AppConfig,
  Chain,
  ChainId,
  ContractConfig,
  TokenConfig,
} from 'constants/config/types';
import { createMemoizedAsyncMap, MemoizedAsyncMap } from 'utils/memoized';
import { VMap } from 'utils/vmap';
import { type Amount, fromUnits } from 'utils/amount';
import { getPublicClient } from 'utils/viem/clients';
import type { PublicClient } from 'utils/viem/types';
import { Contract, providers, Signer } from 'ethers';
import { type Address, erc20Abi } from 'viem';

import { logged } from './utils';

interface TokensApi {
  fetchBalance: (account: string, token: TokenConfig) => Promise<Amount>;
}

export type ProviderApi = {
  chains: VMap<ChainId, Chain>;
  providers: VMap<ChainId, providers.JsonRpcProvider>;
  tokens: TokensApi;
  contracts: MemoizedAsyncMap<ContractConfig<Contract>, Contract>;
  getProvider: (chainId: ChainId) => providers.JsonRpcProvider;
  getContract: <T extends Contract>(config: ContractConfig<T>) => Promise<T>;
  getConnectedContract: <T extends Contract>(
    config: ContractConfig<T>,
    signer: Signer
  ) => Promise<T>;
};

export class ProviderApiImpl implements ProviderApi {
  chains: VMap<ChainId, Chain>;
  providers: VMap<ChainId, providers.JsonRpcProvider>;
  tokens: TokensApi;
  contracts: MemoizedAsyncMap<ContractConfig<Contract>, Contract>;

  constructor(
    readonly config: AppConfig,
    getClient: (chainId: ChainId) => PublicClient
  ) {
    this.chains = new VMap((c) => c.toString());

    for (const c of config.chains) {
      this.chains.put(c.id, c);
    }

    this.providers = new VMap<ChainId, providers.JsonRpcProvider>((cid) =>
      cid.toString()
    );

    this.tokens = {
      fetchBalance: async (account, { chainId, address, decimals }) =>
        fromUnits(
          await getClient(chainId).readContract({
            address: address as Address,
            abi: erc20Abi,
            functionName: 'balanceOf',
            args: [account as Address],
          }),
          decimals
        ),
    };

    this.contracts = createMemoizedAsyncMap(
      (c) => c.address + '/' + c.chainId,
      (c) => this.loadContract(c)
    );
  }

  /**
   * Get a contract from the provider api.
   * If the contract is already loaded, it will be returned from the cache.
   * If the contract is not loaded, it will be loaded and then returned.
   *
   * @param config The contract config
   * @returns The contract
   */
  async getContract<T extends Contract>(config: ContractConfig<T>): Promise<T> {
    return this.contracts.get(config) as unknown as T;
  }

  // TODO: Possibly move to signer API
  async getConnectedContract<T extends Contract>(
    config: ContractConfig<T>,
    signer: Signer
  ): Promise<T> {
    const contract = await this.getContract(config);
    return contract.connect(signer) as T;
  }

  async loadContract<T extends Contract>(
    config: ContractConfig<T>
  ): Promise<T> {
    return logged(this._loadContract(config), {
      label: 'loadContract',
      req: [config],
    });
  }

  async _loadContract<T extends Contract>(
    config: ContractConfig<T>
  ): Promise<T> {
    const provider = this.getProvider(config.chainId);
    if (provider === undefined) {
      throw new Error('No provider configured for chain id ' + config.chainId);
    }

    return config.contractFactory.connect(config.address, provider) as T;
  }

  getProvider(chainId: ChainId): providers.JsonRpcProvider {
    // use a cached provider if available
    // lazily load a new provider if not available
    let provider = this.providers.get(chainId);
    if (provider === undefined) {
      const chain = this.chains.get(chainId);
      if (chain === undefined) {
        throw new Error('No chain configured for chain id ' + chainId);
      }
      provider = new providers.JsonRpcProvider(chain.rpcUrl);
      this.providers.put(chainId, provider);
    }
    return provider;
  }
}

export function createProviderApi(config: AppConfig): ProviderApiImpl {
  return new ProviderApiImpl(config, getPublicClient);
}
