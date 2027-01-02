import { type Address, getAddress } from 'viem';
import { daiGoldAuctionAbi } from '@temple/contracts/abis/DaiGoldAuction';
import { spiceAuctionAbi } from '@temple/contracts/abis/SpiceAuction';
import type { AppConfig, ChainId } from 'constants/config/types';
import type { Amount } from 'utils/amount';
import type { Token } from 'utils/token';
import { type Send, sendCall, type Sender } from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface PastAuction {
  chainId: ChainId;
  address: string;
}

/** The Spice Bazaar auctions that came before the Granary. */
export interface PastAuctionsProviderApi {
  /** The last epoch of an auction to end, or 0 if none has. */
  fetchLastEndedEpoch: (auction: PastAuction) => Promise<number>;
  /** The TGLD an account can still claim from an epoch. */
  fetchClaimableTgld: (account: string, epoch: number) => Promise<Amount>;
  /** What an account can still claim from each epoch of a spice auction. */
  fetchClaimableSpice: (
    auction: PastAuction,
    token: Token,
    account: string,
    epochs: number[]
  ) => Promise<Amount[]>;
}

export const createPastAuctionsProviderApi = (
  { contracts, tokens }: AppConfig,
  getClient: (chainId: ChainId) => PublicClient
): PastAuctionsProviderApi => ({
  async fetchLastEndedEpoch({ chainId, address }) {
    const client = getClient(chainId);
    // both kinds of auction answer these the same way
    const auction = {
      address: address as Address,
      abi: spiceAuctionAbi,
    } as const;
    const current = await client.readContract({
      ...auction,
      functionName: 'currentEpoch',
    });
    if (current === 0n) return 0;
    // The epoch advances only when the next auction is started or funded, so
    // the current one can have ended already.
    const { endTime } = await client.readContract({
      ...auction,
      functionName: 'getEpochInfo',
      args: [current],
    });
    const hasEnded = Number(endTime) * 1000 <= Date.now();
    return hasEnded ? Number(current) : Number(current) - 1;
  },

  async fetchClaimableTgld(account, epoch) {
    const { chainId, address } = contracts.daiGoldAuction;
    return tokens.templeGoldToken.brFromBi(
      await getClient(chainId).readContract({
        address: address as Address,
        abi: daiGoldAuctionAbi,
        functionName: 'getClaimableAtEpoch',
        args: [account as Address, BigInt(epoch)],
      })
    );
  },

  async fetchClaimableSpice({ chainId, address }, token, account, epochs) {
    const claimable = await getClient(chainId).readContract({
      address: address as Address,
      abi: spiceAuctionAbi,
      functionName: 'getClaimableForEpochs',
      args: [account as Address, epochs.map(BigInt)],
    });
    return claimable.map((c) => token.brFromBi(c.amount));
  },
});

export interface PastAuctionsSignerApi {
  claim: Send<{ auction: string; epoch: number }>;
}

export const createPastAuctionsSignerApi = (
  sender: Sender
): PastAuctionsSignerApi => ({
  claim: ({ auction, epoch }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: getAddress(auction),
        // the TGLD auction's claim is the same
        abi: spiceAuctionAbi,
        functionName: 'claim',
        args: [BigInt(epoch)],
      },
      onSafeWait
    ),
});
