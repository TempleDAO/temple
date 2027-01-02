import { type Address, getAddress } from 'viem';
import { iComplianceCheckAbi } from '@temple/contracts/abis/IComplianceCheck';
import { fixedPriceAuctionAbi } from '@temple/contracts/abis/FixedPriceAuction';
import { wishingWellAbi } from '@temple/contracts/abis/WishingWell';
import type { AppConfig, ChainId } from 'constants/config/types';
import type { Amount } from 'utils/amount';
import { baseUnits, type Token } from 'utils/token';
import { isSafe } from 'utils/safe/execution';
import { isRevert } from 'utils/viem/errors';
import { type Send, sendCall, type Sender } from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface GranaryProviderApi {
  fetchIsSafe: (account: string) => Promise<boolean>;
  fetchDeposit: (
    auction: string,
    account: string,
    token: Token
  ) => Promise<Amount>;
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
  fetchIsSafe: (account) =>
    isSafe(getClient(granary.chainId), account as Address),

  async fetchDeposit(auction, account, token) {
    return token.brFromBi(
      await getClient(granary.chainId).readContract({
        address: auction as Address,
        abi: fixedPriceAuctionAbi,
        functionName: 'deposits',
        args: [account as Address],
      })
    );
  },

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
        abi: iComplianceCheckAbi,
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

type TokenAmount = { token: Token; amount: Amount };

export interface GranarySignerApi {
  deposit: Send<{ auction: string } & TokenAmount>;
  withdrawDeposit: Send<{ auction: string } & TokenAmount>;
  withdrawExcluded: Send<{ auction: string }>;
  claim: Send<{ auction: string }>;
  /** Sets the wish for a pair of tokens. */
  wish: Send<{ give: Token; get: Token; amount: Amount; expiresAt: number }>;
  revokeWish: Send<{ give: Token; get: Token }>;
}

export const createGranarySignerApi = (
  { granary }: AppConfig,
  sender: Sender
): GranarySignerApi => {
  const auctionAt = (address: string) =>
    ({ address: getAddress(address), abi: fixedPriceAuctionAbi }) as const;
  const well = {
    address: granary.wishingWell.address as Address,
    abi: wishingWellAbi,
  } as const;

  return {
    deposit: ({ auction, token, amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...auctionAt(auction),
          functionName: 'deposit',
          args: [baseUnits(token, amount)],
        },
        onSafeWait
      ),
    withdrawDeposit: ({ auction, token, amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...auctionAt(auction),
          functionName: 'withdrawDeposit',
          args: [baseUnits(token, amount)],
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
    wish: ({ give, get, amount, expiresAt }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...well,
          functionName: 'wish',
          args: [
            getAddress(give.address),
            getAddress(get.address),
            baseUnits(give, amount),
            BigInt(expiresAt),
          ],
        },
        onSafeWait
      ),
    // a wish for nothing removes the pair's wish
    revokeWish: ({ give, get }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...well,
          functionName: 'wish',
          args: [getAddress(give.address), getAddress(get.address), 0n, 0n],
        },
        onSafeWait
      ),
  };
};
