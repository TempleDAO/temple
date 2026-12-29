import {
  type Abi,
  type Address,
  createPublicClient,
  custom,
  decodeFunctionData,
  encodeErrorResult,
  encodeFunctionResult,
  erc20Abi,
  type Hex,
  multicall3Abi,
  zeroAddress,
} from 'viem';
import { sepolia } from 'viem/chains';
import { describe, expect, it } from 'vitest';
import { complianceCheckAbi } from 'constants/abis/ComplianceCheck';
import { fixedPriceAuctionAbi } from 'constants/abis/FixedPriceAuction';
import { templeGoldStakingAbi } from 'constants/abis/TempleGoldStaking';
import { templeGoldAbi } from 'constants/abis/TempleGold';
import { getAppConfig } from 'constants/config';
import { newToken } from 'utils/token';
import { createProviderApi } from './ProviderApi';

const app = getAppConfig();
const ACCOUNT: Address = '0x00000000000000000000000000000000000000AA';
const CONTRACT: Address = '0x00000000000000000000000000000000000000bb';
const TOKEN: Address = '0x00000000000000000000000000000000000000cc';
const ONE = 10n ** 18n;

const usdc = newToken({
  ...app.tokens.usdcToken,
  address: TOKEN,
  decimals: 6,
});

// Reads answered by `results`, by function name: a value, or a function of the
// contract asked. Any other call fails the test.
// The client batches as the real one does.
function scriptedApi(abi: Abi, results: Record<string, unknown>) {
  const asked: { chainId: number; to: Address; args: unknown }[] = [];
  const papi = createProviderApi(app, (chainId) => {
    const call = (to: Address, data: Hex): Hex => {
      const { functionName, args } = decodeFunctionData({ abi, data });
      if (!(functionName in results)) throw new Error(`unset ${functionName}`);
      asked.push({ chainId, to, args });
      const scripted = results[functionName];
      const result = typeof scripted === 'function' ? scripted(to) : scripted;
      return encodeFunctionResult({ abi, functionName, result });
    };
    return createPublicClient({
      chain: sepolia,
      batch: { multicall: true },
      transport: custom({
        request: async ({ params: [{ to, data }] }) => {
          if (to !== sepolia.contracts.multicall3.address)
            return call(to, data);
          const multicall = decodeFunctionData({ abi: multicall3Abi, data });
          if (multicall.functionName !== 'aggregate3')
            throw new Error(`unscripted ${multicall.functionName}`);
          const [calls] = multicall.args;
          return encodeFunctionResult({
            abi: multicall3Abi,
            functionName: 'aggregate3',
            result: calls.map((c) => ({
              success: true,
              returnData: call(c.target, c.callData),
            })),
          });
        },
      }),
    });
  });
  return { papi, asked };
}

it("reads a balance with the token's decimals, on its own chain", async () => {
  const { papi, asked } = scriptedApi(erc20Abi, { balanceOf: 1_234_567n });
  const token = newToken({ ...usdc, chainId: 5 });
  const balance = await papi.tokens.fetchBalance(ACCOUNT, token);
  expect(balance.toDecimalString(6)).toBe('1.234567');
  expect(asked).toEqual([{ chainId: 5, to: TOKEN, args: [ACCOUNT] }]);
});

describe('what a deposit can claim', () => {
  const claimable = (fill: bigint, refund: bigint) =>
    scriptedApi(fixedPriceAuctionAbi, {
      claimable: [fill, refund],
      deposits: 10_000_000n,
    }).papi.granary.fetchClaimable(CONTRACT, ACCOUNT, {
      bid: usdc,
      fill: app.tokens.templeToken,
    });

  it("reads each amount at its token's decimals", async () => {
    const c = await claimable(3n * ONE, 4_000_000n);
    expect(c?.filledBid.toDecimalString(2)).toBe('6.00');
    expect(c?.fill.toDecimalString(2)).toBe('3.00');
    expect(c?.refund.toDecimalString(2)).toBe('4.00');
  });

  it("asks the auction on the Granary's chain", async () => {
    const { papi, asked } = scriptedApi(fixedPriceAuctionAbi, {
      claimable: [0n, 0n],
      deposits: 0n,
    });
    await papi.granary.fetchClaimable(CONTRACT, ACCOUNT, {
      bid: usdc,
      fill: app.tokens.templeToken,
    });
    expect(asked.length).toBeGreaterThan(0);
    for (const { chainId, to } of asked)
      expect([chainId, to.toLowerCase()]).toEqual([
        app.granary.chainId,
        CONTRACT,
      ]);
  });

  it('is nothing when neither token comes back', async () => {
    expect(await claimable(0n, 0n)).toBeNull();
    expect(await claimable(0n, 1n)).not.toBeNull();
  });
});

describe('a compliance list', () => {
  const isFlagged = (result: boolean) =>
    scriptedApi(complianceCheckAbi, {
      isFlagged: result,
    }).papi.granary.fetchIsFlagged(CONTRACT, ACCOUNT);
  // the node's answer to the call itself, or the multicall's to one inside it
  const isFlaggedWhen = (request: () => Promise<unknown>, multicall: boolean) =>
    createProviderApi(app, () =>
      createPublicClient({
        chain: sepolia,
        batch: { multicall },
        transport: custom({ request }, { retryCount: 0 }),
      })
    ).granary.fetchIsFlagged(CONTRACT, ACCOUNT);
  const inner = (success: boolean, returnData: Hex) => async () =>
    encodeFunctionResult({
      abi: multicall3Abi,
      functionName: 'aggregate3',
      result: [{ success, returnData }],
    });
  const reason = encodeErrorResult({
    abi: [
      { type: 'error', name: 'Error', inputs: [{ name: '', type: 'string' }] },
    ],
    args: ['no'],
  });
  const nodeError = (code: number, message: string) => async () => {
    throw Object.assign(new Error(message), { code });
  };

  it('answers for the account', async () => {
    expect(await isFlagged(true)).toBe(true);
    expect(await isFlagged(false)).toBe(false);
  });

  it.each<[string, () => Promise<unknown>, boolean]>([
    ['reverts', nodeError(3, 'execution reverted'), false],
    ['reverts, as some nodes say it', nodeError(-32603, 'VM reverted'), false],
    ['reverts in a batch', inner(false, reason), true],
    ['reverts in a batch without a reason', inner(false, '0x'), true],
    ['has no contract', async () => '0x', false],
    ['has no contract in a batch', inner(true, '0x'), true],
  ])('bars an account when the read %s', async (_, request, multicall) => {
    expect(await isFlaggedWhen(request, multicall)).toBe(true);
  });

  it.each([
    ['the node has an internal error', nodeError(-32603, 'upstream timeout')],
    ['the node limits requests', nodeError(429, 'Too many requests')],
    ['the network is down', nodeError(-1, 'fetch failed')],
  ])('throws, to be read again, when %s', async (_, request) => {
    await expect(isFlaggedWhen(request, false)).rejects.toThrow();
    await expect(isFlaggedWhen(request, true)).rejects.toThrow();
  });
});

describe('staking', () => {
  const abi = [...templeGoldStakingAbi, ...templeGoldAbi, ...erc20Abi];
  const pool = {
    getRewardData: {
      periodFinish: 1_800_000_000,
      lastUpdateTime: 0,
      rewardRate: ONE / 4n,
      rewardPerTokenStored: 0n,
    },
    unstakeCooldown: 86_400,
    paused: true,
    totalSupply: 8n * ONE,
    circulatingSupply: 9n * ONE,
  };

  it('reads the pool', async () => {
    const p = await scriptedApi(abi, pool).papi.staking.fetchPool();
    expect(p).toMatchObject({
      periodFinish: 1_800_000_000,
      cooldown: 86_400,
      paused: true,
    });
    expect(p.totalStaked.toDecimalString(2)).toBe('8.00');
    expect(p.circulatingTgld.toDecimalString(2)).toBe('9.00');
    expect(p.rewardPerSecond.toDecimalString(2)).toBe('0.25');
  });

  it('leaves out a lock and a delegate the account does not have', async () => {
    const mine = {
      stakingToken: TOKEN,
      balanceOf: (to: Address) => (to === TOKEN ? 5n : 2n) * ONE,
      earned: ONE,
      getAccountUnstakeTime: 0n,
      delegates: zeroAddress,
    };
    const { papi } = scriptedApi(abi, mine);
    const none = await papi.staking.fetchAccount(ACCOUNT);
    expect(none.staked.toDecimalString(2)).toBe('2.00');
    expect(none.available.toDecimalString(2)).toBe('5.00');
    expect(none.rewards.toDecimalString(2)).toBe('1.00');
    expect(none).toMatchObject({ unstakeAt: undefined, delegate: undefined });

    Object.assign(mine, {
      getAccountUnstakeTime: 1_800_000_000n,
      delegates: CONTRACT,
    });
    expect(await papi.staking.fetchAccount(ACCOUNT)).toMatchObject({
      unstakeAt: 1_800_000_000,
      delegate: expect.stringMatching(new RegExp(CONTRACT, 'i')),
    });
  });
});
