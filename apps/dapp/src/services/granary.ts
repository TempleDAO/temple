import type { Address } from 'viem';
import { complianceCheckAbi } from 'constants/abis/ComplianceCheck';
import { fixedPriceAuctionAbi } from 'constants/abis/FixedPriceAuction';
import type { AppConfig, ChainId } from 'constants/config/types';
import type { Amount } from 'utils/amount';
import type { Token } from 'utils/token';
import { isRevert } from 'utils/viem/errors';
import type { PublicClient } from 'utils/viem/types';

export interface GranaryProviderApi {
  /** What an account's deposit bought, or null if it has nothing to claim. */
  fetchClaimable: (
    auction: string,
    account: string,
    tokens: { bid: Token; fill: Token }
  ) => Promise<{ filledBid: Amount; fill: Amount; refund: Amount } | null>;
  /** Whether a compliance list bars the account. */
  fetchIsFlagged: (list: string, account: string) => Promise<boolean>;
}

export const createGranaryProviderApi = (
  { granary }: AppConfig,
  getClient: (chainId: ChainId) => PublicClient
): GranaryProviderApi => ({
  async fetchClaimable(auction, account, { bid, fill: fillToken }) {
    const client = getClient(granary.chainId);
    const contract = {
      address: auction as Address,
      abi: fixedPriceAuctionAbi,
    } as const;
    const [{ fill, refund }, deposit] = await Promise.all([
      client.readContract({
        ...contract,
        functionName: 'claimable',
        args: [account as Address],
      }),
      client.readContract({
        ...contract,
        functionName: 'deposits',
        args: [account as Address],
      }),
    ]);
    if (fill === 0n && refund === 0n) return null;
    return {
      filledBid: bid.brFromBi(deposit - refund),
      fill: fillToken.brFromBi(fill),
      refund: bid.brFromBi(refund),
    };
  },

  async fetchIsFlagged(list, account) {
    try {
      return await getClient(granary.chainId).readContract({
        address: list as Address,
        abi: complianceCheckAbi,
        functionName: 'isFlagged',
        args: [account as Address],
      });
    } catch (e) {
      // A reverted read counts as flagged; a network error is retried.
      if (isRevert(e)) return true;
      throw e;
    }
  },
});
