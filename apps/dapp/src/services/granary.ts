import { type Address, getAddress } from 'viem';
import { complianceCheckAbi } from 'constants/abis/ComplianceCheck';
import { fixedPriceAuctionAbi } from 'constants/abis/FixedPriceAuction';
import { wishingWellAbi } from 'constants/abis/WishingWell';
import type { AppConfig, ChainId } from 'constants/config/types';
import { type Amount, fromUnits, toBaseUnits } from 'utils/amount';
import { isSafe } from 'utils/safe/execution';
import { isRevert } from 'utils/viem/errors';
import { type Send, sendCall, type Sender } from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface GranaryProviderApi {
  fetchIsSafe: (account: string) => Promise<boolean>;
  fetchDeposit: (
    auction: string,
    account: string,
    decimals: number
  ) => Promise<Amount>;
  /** What an account's deposit bought, or null if it has nothing to claim. */
  fetchClaimable: (
    auction: string,
    account: string,
    decimals: { bid: number; fill: number }
  ) => Promise<{ filledBid: Amount; fill: Amount; refund: Amount } | null>;
  /** Whether a compliance list bars the account. */
  fetchIsFlagged: (list: string, account: string) => Promise<boolean>;
}

export const createGranaryProviderApi = (
  { granary }: AppConfig,
  getClient: (chainId: ChainId) => PublicClient
): GranaryProviderApi => ({
  fetchIsSafe: (account) =>
    isSafe(getClient(granary.chainId), account as Address),

  async fetchDeposit(auction, account, decimals) {
    return fromUnits(
      await getClient(granary.chainId).readContract({
        address: auction as Address,
        abi: fixedPriceAuctionAbi,
        functionName: 'deposits',
        args: [account as Address],
      }),
      decimals
    );
  },

  async fetchClaimable(auction, account, decimals) {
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
      filledBid: fromUnits(deposit - refund, decimals.bid),
      fill: fromUnits(fill, decimals.fill),
      refund: fromUnits(refund, decimals.bid),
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

type TokenAmount = { amount: Amount; decimals: number };

export interface GranarySignerApi {
  deposit: Send<{ auction: string } & TokenAmount>;
  withdrawDeposit: Send<{ auction: string } & TokenAmount>;
  withdrawExcluded: Send<{ auction: string }>;
  claim: Send<{ auction: string }>;
  /** Sets the wish for a pair of tokens. An amount of zero removes it. */
  wish: Send<{ give: string; get: string; expiresAt: number } & TokenAmount>;
}

export const createGranarySignerApi = (
  { granary }: AppConfig,
  sender: Sender
): GranarySignerApi => {
  const auctionAt = (address: string) =>
    ({ address: getAddress(address), abi: fixedPriceAuctionAbi }) as const;

  return {
    deposit: ({ auction, amount, decimals }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...auctionAt(auction),
          functionName: 'deposit',
          args: [toBaseUnits(amount, decimals)],
        },
        onSafeWait
      ),
    withdrawDeposit: ({ auction, amount, decimals }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...auctionAt(auction),
          functionName: 'withdrawDeposit',
          args: [toBaseUnits(amount, decimals)],
        },
        onSafeWait
      ),
    withdrawExcluded: ({ auction }, onSafeWait) =>
      sendCall(
        sender,
        { ...auctionAt(auction), functionName: 'withdrawExcluded' },
        onSafeWait
      ),
    claim: ({ auction }, onSafeWait) =>
      sendCall(
        sender,
        { ...auctionAt(auction), functionName: 'claim' },
        onSafeWait
      ),
    wish: ({ give, get, amount, decimals, expiresAt }, onSafeWait) =>
      sendCall(
        sender,
        {
          address: granary.wishingWell.address as Address,
          abi: wishingWellAbi,
          functionName: 'wish',
          args: [
            getAddress(give),
            getAddress(get),
            toBaseUnits(amount, decimals),
            BigInt(expiresAt),
          ],
        },
        onSafeWait
      ),
  };
};
