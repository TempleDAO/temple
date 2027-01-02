import {
  type Address,
  erc20Abi,
  getAddress,
  type TransactionReceipt,
  zeroAddress,
} from 'viem';
import { templeGoldAbi } from '@temple/contracts/abis/TempleGold';
import { templeGoldStakingAbi } from '@temple/contracts/abis/TempleGoldStaking';
import type { AppConfig, ChainId } from 'constants/config/types';
import type { Amount } from 'utils/amount';
import { baseUnits } from 'utils/token';
import {
  type OnSafeWait,
  type Send,
  sendCall,
  type Sender,
} from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface StakingProviderApi {
  /** The token that is staked, TEMPLE. */
  fetchToken: () => Promise<Address>;
  fetchPool: () => Promise<{
    totalStaked: Amount;
    circulatingTgld: Amount;
    rewardPerSecond: Amount;
    // when the rewards run out, and the lock on a stake, in seconds
    periodFinish: number;
    cooldown: number;
    paused: boolean;
  }>;
  fetchAccount: (account: string) => Promise<{
    staked: Amount;
    // unstaked TEMPLE
    available: Amount;
    rewards: Amount;
    // when the lock ends, in seconds; undefined without a stake
    unstakeAt: number | undefined;
    delegate: Address | undefined;
  }>;
}

export const createStakingProviderApi = (
  { contracts, tokens }: AppConfig,
  getClient: (chainId: ChainId) => PublicClient
): StakingProviderApi => {
  const { templeGoldStaking, templeGold } = contracts;
  const { templeToken, templeGoldToken } = tokens;
  const { chainId } = templeGoldStaking;
  const staking = {
    address: templeGoldStaking.address as Address,
    abi: templeGoldStakingAbi,
  } as const;

  let token: Promise<Address> | undefined;
  const fetchToken = () => {
    if (!token) {
      token = getClient(chainId).readContract({
        ...staking,
        functionName: 'stakingToken',
      });
      token.catch(() => (token = undefined));
    }
    return token;
  };

  return {
    fetchToken,

    async fetchPool() {
      const client = getClient(chainId);
      const [total, rewards, cooldown, paused, circulating] = await Promise.all(
        [
          client.readContract({ ...staking, functionName: 'totalSupply' }),
          client.readContract({ ...staking, functionName: 'getRewardData' }),
          client.readContract({ ...staking, functionName: 'unstakeCooldown' }),
          client.readContract({ ...staking, functionName: 'paused' }),
          templeGold.address && templeGold.chainId === chainId
            ? client.readContract({
                address: templeGold.address as Address,
                abi: templeGoldAbi,
                functionName: 'circulatingSupply',
              })
            : 0n,
        ]
      );
      return {
        totalStaked: templeToken.brFromBi(total),
        circulatingTgld: templeGoldToken.brFromBi(circulating),
        rewardPerSecond: templeGoldToken.brFromBi(rewards.rewardRate),
        periodFinish: rewards.periodFinish,
        cooldown: Number(cooldown),
        paused,
      };
    },

    async fetchAccount(account) {
      const client = getClient(chainId);
      const temple = await fetchToken();
      const args = [account as Address] as const;
      const [staked, earned, available, unstakeAt, delegate] =
        await Promise.all([
          client.readContract({ ...staking, functionName: 'balanceOf', args }),
          client.readContract({ ...staking, functionName: 'earned', args }),
          client.readContract({
            address: temple,
            abi: erc20Abi,
            functionName: 'balanceOf',
            args,
          }),
          client.readContract({
            ...staking,
            functionName: 'getAccountUnstakeTime',
            args,
          }),
          client.readContract({ ...staking, functionName: 'delegates', args }),
        ]);
      return {
        staked: templeToken.brFromBi(staked),
        available: templeToken.brFromBi(available),
        rewards: templeGoldToken.brFromBi(earned),
        unstakeAt: unstakeAt === 0n ? undefined : Number(unstakeAt),
        delegate: delegate === zeroAddress ? undefined : delegate,
      };
    },
  };
};

export interface StakingSignerApi {
  stake: Send<{ amount: Amount }>;
  unstake: Send<{ amount: Amount; claimRewards: boolean }>;
  claimRewards: (onSafeWait: OnSafeWait) => Promise<TransactionReceipt>;
  delegate: Send<{ to: string }>;
}

export const createStakingSignerApi = (
  { contracts, tokens }: AppConfig,
  sender: Sender
): StakingSignerApi => {
  const { account } = sender.walletClient;
  const staking = {
    address: contracts.templeGoldStaking.address as Address,
    abi: templeGoldStakingAbi,
  } as const;

  return {
    stake: ({ amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...staking,
          functionName: 'stake',
          args: [baseUnits(tokens.templeToken, amount)],
        },
        onSafeWait
      ),
    unstake: ({ amount, claimRewards }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...staking,
          functionName: 'withdraw',
          args: [baseUnits(tokens.templeToken, amount), claimRewards],
        },
        onSafeWait
      ),
    claimRewards: (onSafeWait) =>
      sendCall(
        sender,
        {
          ...staking,
          functionName: 'getReward',
          args: [account.address],
        },
        onSafeWait
      ),
    delegate: ({ to }, onSafeWait) =>
      sendCall(
        sender,
        { ...staking, functionName: 'delegate', args: [getAddress(to)] },
        onSafeWait
      ),
  };
};
