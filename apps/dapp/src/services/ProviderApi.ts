import { AppConfig, Chain, ChainId } from 'constants/config/types';
import { VMap } from 'utils/vmap';
import { getPublicClient } from 'utils/viem/clients';
import type { PublicClient } from 'utils/viem/types';
import { providers } from 'ethers';
import { type BorrowProviderApi, createBorrowProviderApi } from './borrow';
import { createGranaryProviderApi, type GranaryProviderApi } from './granary';
import { createLegacyProviderApi, type LegacyProviderApi } from './legacy';
import {
  createPastAuctionsProviderApi,
  type PastAuctionsProviderApi,
} from './past-auctions';
import { createStakingProviderApi, type StakingProviderApi } from './staking';
import { createTokensProviderApi, type TokensProviderApi } from './tokens';

export type ProviderApi = {
  chains: VMap<ChainId, Chain>;
  providers: VMap<ChainId, providers.JsonRpcProvider>;
  tokens: TokensProviderApi;
  borrow: BorrowProviderApi;
  granary: GranaryProviderApi;
  legacy: LegacyProviderApi;
  pastAuctions: PastAuctionsProviderApi;
  staking: StakingProviderApi;
  getProvider: (chainId: ChainId) => providers.JsonRpcProvider;
};

class ProviderApiImpl implements ProviderApi {
  chains: VMap<ChainId, Chain>;
  providers: VMap<ChainId, providers.JsonRpcProvider>;
  tokens: TokensProviderApi;
  borrow: BorrowProviderApi;
  granary: GranaryProviderApi;
  legacy: LegacyProviderApi;
  pastAuctions: PastAuctionsProviderApi;
  staking: StakingProviderApi;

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
    this.pastAuctions = createPastAuctionsProviderApi(config, getClient);
    this.staking = createStakingProviderApi(config, getClient);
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
