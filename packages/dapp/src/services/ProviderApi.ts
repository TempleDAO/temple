import type { AppConfig } from 'constants/config/types';
import { getPublicClient } from 'utils/viem/clients';
import { type BorrowProviderApi, createBorrowProviderApi } from './borrow';
import { createGranaryProviderApi, type GranaryProviderApi } from './granary';
import { createLegacyProviderApi, type LegacyProviderApi } from './legacy';
import {
  createPastAuctionsProviderApi,
  type PastAuctionsProviderApi,
} from './past-auctions';
import { createStakingProviderApi, type StakingProviderApi } from './staking';
import { createTokensProviderApi, type TokensProviderApi } from './tokens';

/** What the dapp reads from the chains, by area. */
export interface ProviderApi {
  tokens: TokensProviderApi;
  borrow: BorrowProviderApi;
  granary: GranaryProviderApi;
  legacy: LegacyProviderApi;
  pastAuctions: PastAuctionsProviderApi;
  staking: StakingProviderApi;
}

export const createProviderApi = (
  config: AppConfig,
  getClient = getPublicClient
): ProviderApi => ({
  tokens: createTokensProviderApi(getClient),
  borrow: createBorrowProviderApi(config, getClient),
  granary: createGranaryProviderApi(config, getClient),
  legacy: createLegacyProviderApi(config, getClient),
  pastAuctions: createPastAuctionsProviderApi(config, getClient),
  staking: createStakingProviderApi(config, getClient),
});
