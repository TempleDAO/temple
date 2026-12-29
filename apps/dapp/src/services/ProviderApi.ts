import {
  AppConfig,
  Chain,
  ChainId,
  ContractConfig,
} from 'constants/config/types';
import { createMemoizedAsyncMap, MemoizedAsyncMap } from 'utils/memoized';
import { VMap } from 'utils/vmap';
import { getPublicClient } from 'utils/viem/clients';
import type { PublicClient } from 'utils/viem/types';
import { Contract, providers, Signer } from 'ethers';
import { type BorrowProviderApi, createBorrowProviderApi } from './borrow';
import { createGranaryProviderApi, type GranaryProviderApi } from './granary';
import { createLegacyProviderApi, type LegacyProviderApi } from './legacy';
import { createStakingProviderApi, type StakingProviderApi } from './staking';
import { createTokensProviderApi, type TokensProviderApi } from './tokens';
import { logged } from './utils';

export type ProviderApi = {
  chains: VMap<ChainId, Chain>;
  providers: VMap<ChainId, providers.JsonRpcProvider>;
  tokens: TokensProviderApi;
  borrow: BorrowProviderApi;
  granary: GranaryProviderApi;
  legacy: LegacyProviderApi;
  staking: StakingProviderApi;
  contracts: MemoizedAsyncMap<ContractConfig<Contract>, Contract>;
  getProvider: (chainId: ChainId) => providers.JsonRpcProvider;
  getContract: <T extends Contract>(config: ContractConfig<T>) => Promise<T>;
  getConnectedContract: <T extends Contract>(
    config: ContractConfig<T>,
    signer: Signer
  ) => Promise<T>;
};

class ProviderApiImpl implements ProviderApi {
  chains: VMap<ChainId, Chain>;
  providers: VMap<ChainId, providers.JsonRpcProvider>;
  tokens: TokensProviderApi;
  borrow: BorrowProviderApi;
  granary: GranaryProviderApi;
  legacy: LegacyProviderApi;
  staking: StakingProviderApi;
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

    this.tokens = createTokensProviderApi(getClient);

    this.borrow = createBorrowProviderApi(config, getClient);
    this.granary = createGranaryProviderApi(config, getClient);
    this.legacy = createLegacyProviderApi(config, getClient);
    this.staking = createStakingProviderApi(config, getClient);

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

export function createProviderApi(
  config: AppConfig,
  getClient = getPublicClient
): ProviderApi {
  return new ProviderApiImpl(config, getClient);
}
