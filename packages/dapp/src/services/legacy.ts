import { type Address, getAddress } from 'viem';
import { lockedOGTempleAbi } from '@temple/contracts/abis/LockedOGTemple';
import { templeStakingAbi } from '@temple/contracts/abis/TempleStaking';
import { templeTeamPaymentsAbi } from '@temple/contracts/abis/TempleTeamPayments';
import { vaultAbi } from '@temple/contracts/abis/Vault';
import { vaultEarlyWithdrawAbi } from '@temple/contracts/abis/VaultEarlyWithdraw';
import type { AppConfig, ChainId } from 'constants/config/types';
import { type Amount, ZERO } from 'utils/amount';
import { baseUnits } from 'utils/token';
import { type Send, sendCall, type Sender } from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

/** OGTEMPLE locked in the Opening Ceremony. */
interface OgTempleLock {
  // where the lock is in the account's list
  index: number;
  amount: Amount;
  // in milliseconds
  unlocksAt: number;
}

export interface LegacyProviderApi {
  fetchOgTempleLocks: (account: string) => Promise<OgTempleLock[]>;
  /** An account's TEMPLE in one of the old vaults. */
  fetchVaultBalance: (vault: string, account: string) => Promise<Amount>;
  fetchTeamPayment: (
    payments: string,
    account: string
  ) => Promise<{
    allocation: Amount;
    // not claimed yet, vested or not
    remaining: Amount;
    claimable: Amount;
  }>;
}

export const createLegacyProviderApi = (
  { contracts, defaultChain, tokens }: AppConfig,
  getClient: (chainId: ChainId) => PublicClient
): LegacyProviderApi => ({
  async fetchOgTempleLocks(account) {
    const { address, chainId } = contracts.lockedOgTemple;
    if (!address) return [];
    const client = getClient(chainId);
    const contract = {
      address: address as Address,
      abi: lockedOGTempleAbi,
    } as const;
    const count = await client.readContract({
      ...contract,
      functionName: 'numLocks',
      args: [account as Address],
    });
    return Promise.all(
      Array.from({ length: Number(count) }, async (_, index) => {
        const [amount, unlocksAt] = await client.readContract({
          ...contract,
          functionName: 'locked',
          args: [account as Address, BigInt(index)],
        });
        return {
          index,
          amount: tokens.ogTempleToken.brFromBi(amount),
          unlocksAt: Number(unlocksAt) * 1000,
        };
      })
    );
  },

  async fetchVaultBalance(vault, account) {
    const { address, chainId } = contracts.vaultEarlyExit;
    // the old vaults are only where their exit is
    if (!address) return ZERO;
    const client = getClient(chainId);
    const contract = { address: vault as Address, abi: vaultAbi } as const;
    const shares = await client.readContract({
      ...contract,
      functionName: 'shareBalanceOf',
      args: [account as Address],
    });
    return tokens.templeToken.brFromBi(
      await client.readContract({
        ...contract,
        functionName: 'toTokenAmount',
        args: [shares],
      })
    );
  },

  async fetchTeamPayment(payments, account) {
    const client = getClient(defaultChain.id);
    const contract = {
      address: payments as Address,
      abi: templeTeamPaymentsAbi,
      args: [account as Address],
    } as const;
    const [allocated, claimed] = await Promise.all([
      client.readContract({ ...contract, functionName: 'allocation' }),
      client.readContract({ ...contract, functionName: 'claimed' }),
    ]);
    // the contract refuses to answer for an account it doesn't pay
    const claimable =
      allocated === 0n
        ? 0n
        : await client.readContract({
            ...contract,
            functionName: 'calculateClaimable',
          });
    const { daiToken } = tokens;
    return {
      allocation: daiToken.brFromBi(allocated),
      remaining: daiToken.brFromBi(allocated - claimed),
      claimable: daiToken.brFromBi(claimable),
    };
  },
});

export interface LegacySignerApi {
  /** Takes OGTEMPLE out of the lock at index in the account's list. */
  unlockOgTemple: Send<{ index: number }>;
  /** Turns OGTEMPLE into TEMPLE. */
  unstakeOgTemple: Send<{ amount: Amount }>;
  /** Swaps a balance in an old vault for TEMPLE. */
  exitVault: Send<{ vault: string; amount: Amount }>;
  claimTeamPayment: Send<{ payments: string }>;
}

export const createLegacySignerApi = (
  { contracts, tokens }: AppConfig,
  sender: Sender
): LegacySignerApi => ({
  unlockOgTemple: ({ index }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: contracts.lockedOgTemple.address as Address,
        abi: lockedOGTempleAbi,
        functionName: 'withdraw',
        args: [BigInt(index)],
      },
      onSafeWait
    ),
  unstakeOgTemple: ({ amount }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: contracts.templeStaking.address as Address,
        abi: templeStakingAbi,
        functionName: 'unstake',
        args: [baseUnits(tokens.ogTempleToken, amount)],
      },
      onSafeWait
    ),
  exitVault: ({ vault, amount }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: contracts.vaultEarlyExit.address as Address,
        abi: vaultEarlyWithdrawAbi,
        functionName: 'withdraw',
        args: [getAddress(vault), baseUnits(tokens.templeToken, amount)],
      },
      onSafeWait
    ),
  claimTeamPayment: ({ payments }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: getAddress(payments),
        abi: templeTeamPaymentsAbi,
        functionName: 'claim',
      },
      onSafeWait
    ),
});
