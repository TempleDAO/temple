import type { Address } from 'viem';
import type { AppConfig, ChainId } from 'constants/config/types';
import type { Sender } from 'utils/viem/send';
import { type BorrowSignerApi, createBorrowSignerApi } from './borrow';
import { createGranarySignerApi, type GranarySignerApi } from './granary';
import { createLegacySignerApi, type LegacySignerApi } from './legacy';
import {
  createPastAuctionsSignerApi,
  type PastAuctionsSignerApi,
} from './past-auctions';
import { createStakingSignerApi, type StakingSignerApi } from './staking';
import { createTermsSignerApi, type TermsSignerApi } from './terms';
import { createTokensSignerApi, type TokensSignerApi } from './tokens';

/**
 * What the dapp asks the wallet to do, as one account on one chain. Each thing
 * has a function here; there is none to sign or send just anything.
 */
export interface SignerApi {
  terms: TermsSignerApi;
  tokens: TokensSignerApi;
  /** The TEMPLE line of credit: DAI borrowed against TEMPLE. */
  borrow: BorrowSignerApi;
  granary: GranarySignerApi;
  legacy: LegacySignerApi;
  /** The Spice Bazaar auctions that came before the Granary. */
  pastAuctions: PastAuctionsSignerApi;
  staking: StakingSignerApi;
}

/**
 * Makes a signer. Throws if the wallet is on another account or chain. Call it
 * when the user acts, not at render, because the wallet may leave either.
 * showSafePrompt is called as a Safe is asked for each transaction.
 */
export type ConnectSigner = (
  as: { account: Address; chainId: ChainId },
  signal: AbortSignal,
  showSafePrompt?: Sender['showSafePrompt']
) => Promise<SignerApi>;

export const createSignerApi = (
  config: AppConfig,
  sender: Sender
): SignerApi => ({
  terms: createTermsSignerApi(sender.walletClient),
  tokens: createTokensSignerApi(sender),
  borrow: createBorrowSignerApi(config, sender),
  granary: createGranarySignerApi(config, sender),
  legacy: createLegacySignerApi(config, sender),
  pastAuctions: createPastAuctionsSignerApi(sender),
  staking: createStakingSignerApi(config, sender),
});
