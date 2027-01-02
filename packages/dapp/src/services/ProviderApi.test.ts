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
import { iComplianceCheckAbi } from '@temple/contracts/abis/IComplianceCheck';
import { daiGoldAuctionAbi } from '@temple/contracts/abis/DaiGoldAuction';
import { fixedPriceAuctionAbi } from '@temple/contracts/abis/FixedPriceAuction';
import { templeGoldStakingAbi } from '@temple/contracts/abis/TempleGoldStaking';
import { templeGoldAbi } from '@temple/contracts/abis/TempleGold';
import { templeCircuitBreakerAllUsersPerPeriodAbi } from '@temple/contracts/abis/TempleCircuitBreakerAllUsersPerPeriod';
import { templeLineOfCreditAbi } from '@temple/contracts/abis/TempleLineOfCredit';
import { treasuryReservesVaultAbi } from '@temple/contracts/abis/TreasuryReservesVault';
import { lockedOGTempleAbi } from '@temple/contracts/abis/LockedOGTemple';
import { spiceAuctionAbi } from '@temple/contracts/abis/SpiceAuction';
import { templeTeamPaymentsAbi } from '@temple/contracts/abis/TempleTeamPayments';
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
// contract and arguments asked. Any other call fails the test.
// The client batches as the real one does.
function scriptedApi(abi: Abi, results: Record<string, unknown>, config = app) {
  const asked: { chainId: number; to: Address; args: unknown }[] = [];
  const papi = createProviderApi(config, (chainId) => {
    const call = (to: Address, data: Hex): Hex => {
      const { functionName, args } = decodeFunctionData({ abi, data });
      if (!(functionName in results)) throw new Error(`unset ${functionName}`);
      asked.push({ chainId, to, args });
      const scripted = results[functionName];
      const result =
        typeof scripted === 'function' ? scripted(to, args) : scripted;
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
    scriptedApi(iComplianceCheckAbi, {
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

describe('borrowing', () => {
  // DAI with 6 decimals, to tell its amounts from TEMPLE's and from ratios
  const DAI = 10n ** 6n;
  const config = {
    ...app,
    tokens: {
      ...app.tokens,
      daiToken: newToken({ ...app.tokens.daiToken, decimals: 6 }),
    },
  };
  const abi = [
    ...templeLineOfCreditAbi,
    ...treasuryReservesVaultAbi,
    ...templeCircuitBreakerAllUsersPerPeriodAbi,
  ];
  const terms = {
    totalDebtPosition: {
      utilizationRatio: 0n,
      borrowRate: 0n,
      totalDebt: 5n * DAI,
    },
    strategyDebtCeiling: 50n * DAI,
    totalAvailable: 40n * DAI,
    availableForStrategyToBorrow: 30n * DAI,
    debtTokenDetails: [
      {
        interestRateModel: CONTRACT,
        borrowsPaused: false,
        maxLtvRatio: (9n * ONE) / 10n,
      },
      {
        totalDebt: 0n,
        interestRate: ONE / 20n,
        interestAccumulator: 0n,
        interestAccumulatorUpdatedAt: 0,
      },
    ],
    cap: (to: string) =>
      to === app.contracts.templeCircuitBreaker.address ? 13n * ONE : 25n * DAI,
    currentUtilisation: (to: string) =>
      5n * (to === app.contracts.templeCircuitBreaker.address ? ONE : DAI),
  };
  const available = async (changed: object) => {
    const { papi } = scriptedApi(abi, { ...terms, ...changed }, config);
    const t = await papi.borrow.fetchTerms();
    return t.availableToBorrow.toDecimalString(0);
  };

  it('reads the terms', async () => {
    const t = await scriptedApi(abi, terms, config).papi.borrow.fetchTerms();
    expect(t.interestRate.toDecimalString(2)).toBe('0.05');
    expect(t.liquidationLtv.toDecimalString(2)).toBe('0.90');
    expect(t.debtCeiling.toDecimalString(0)).toBe('50');
    expect(t.totalDebt.toDecimalString(0)).toBe('5');
    expect(t.availableToWithdraw.toDecimalString(0)).toBe('8');
  });

  it("reads the account's position", async () => {
    const { papi, asked } = scriptedApi(
      abi,
      {
        accountPosition: {
          collateral: 4n * ONE,
          currentDebt: 3n * DAI,
          maxBorrow: 2n * DAI,
          healthFactor: 0n,
          loanToValueRatio: ONE,
        },
      },
      config
    );
    const p = await papi.borrow.fetchPosition(ACCOUNT);
    expect(p.collateral.toDecimalString(0)).toBe('4');
    expect(p.currentDebt.toDecimalString(0)).toBe('3');
    expect(p.maxBorrow.toDecimalString(0)).toBe('2');
    expect(p.loanToValueRatio.toDecimalString(0)).toBe('1');
    expect(asked.map(({ args }) => args)).toEqual([[ACCOUNT]]);
  });

  it("asks the treasury for the strategy's DAI", async () => {
    const { papi, asked } = scriptedApi(abi, terms);
    await papi.borrow.fetchTerms();
    const { trv } = app.contracts;
    const dai = expect.stringMatching(
      new RegExp(app.tokens.daiToken.address, 'i')
    );
    const strategy = expect.stringMatching(
      new RegExp(app.strategies.tlcStrategy, 'i')
    );
    expect(
      asked
        .filter(({ to }) => to.toLowerCase() === trv.address.toLowerCase())
        .map(({ args }) => args)
    ).toEqual([[strategy, dai], [dai], [strategy, dai]]);
  });

  it('can lend the least of the cash, the ceiling and the daily limit', async () => {
    expect(await available({})).toBe('20');
    expect(await available({ totalAvailable: 3n * DAI })).toBe('3');
    expect(await available({ availableForStrategyToBorrow: DAI })).toBe('1');
  });
});

describe('the legacy pages', () => {
  it('reads each OGTEMPLE lock with its place in the list', async () => {
    // Sepolia has no lock contract
    const lockedOgTemple = { ...app.contracts.lockedOgTemple, address: TOKEN };
    const contracts = { ...app.contracts, lockedOgTemple };
    const { papi } = scriptedApi(
      lockedOGTempleAbi,
      {
        numLocks: 2n,
        // the first holds 3, the second 4
        locked: (_: Address, [, index]: [Address, bigint]) => [
          (3n + index) * ONE,
          1_700_000_000n,
        ],
      },
      { ...app, contracts }
    );
    const locks = await papi.legacy.fetchOgTempleLocks(ACCOUNT);
    expect(locks.map((l) => l.index)).toEqual([0, 1]);
    expect(locks.map((l) => l.amount.toDecimalString(0))).toEqual(['3', '4']);
    expect(locks[1].unlocksAt).toBe(1_700_000_000_000);
  });

  it('reads a team payment, and asks nothing more for an account with none', async () => {
    const results = {
      allocation: 10n * ONE,
      claimed: 4n * ONE,
      calculateClaimable: ONE,
    };
    const { papi } = scriptedApi(templeTeamPaymentsAbi, results);
    const paid = await papi.legacy.fetchTeamPayment(CONTRACT, ACCOUNT);
    expect(paid.remaining.toDecimalString(0)).toBe('6');
    expect(paid.claimable.toDecimalString(0)).toBe('1');

    // calculateClaimable reverts for one
    const none = scriptedApi(templeTeamPaymentsAbi, {
      allocation: 0n,
      claimed: 0n,
    }).papi.legacy.fetchTeamPayment(CONTRACT, ACCOUNT);
    expect((await none).claimable.toDecimalString(0)).toBe('0');
  });
});

describe('a past auction', () => {
  const AUCTION = { chainId: 5, address: CONTRACT };
  const lastEnded = (currentEpoch: bigint, endTime = 0n) =>
    scriptedApi(spiceAuctionAbi, {
      currentEpoch,
      getEpochInfo: {
        startTime: 0n,
        endTime,
        totalBidTokenAmount: 0n,
        totalAuctionTokenAmount: 0n,
      },
    }).papi.pastAuctions.fetchLastEndedEpoch(AUCTION);

  it('counts the current epoch once it ended', async () => {
    const later = BigInt(Math.floor(Date.now() / 1000) + 3600);
    expect(await lastEnded(0n)).toBe(0);
    expect(await lastEnded(4n, 1n)).toBe(4);
    expect(await lastEnded(4n, later)).toBe(3);
  });

  it('reads the TGLD an epoch still owes', async () => {
    const { papi, asked } = scriptedApi(daiGoldAuctionAbi, {
      getClaimableAtEpoch: 3n * ONE,
    });
    const owed = await papi.pastAuctions.fetchClaimableTgld(ACCOUNT, 7);
    expect(owed.toDecimalString(0)).toBe('3');
    const { chainId, address } = app.contracts.daiGoldAuction;
    expect(asked).toEqual([
      {
        chainId,
        to: expect.stringMatching(new RegExp(address, 'i')),
        args: [ACCOUNT, 7n],
      },
    ]);
  });

  it('reads what each epoch still owes, on its own chain', async () => {
    const { papi, asked } = scriptedApi(spiceAuctionAbi, {
      getClaimableForEpochs: [
        { token: TOKEN, amount: 1_000_000n },
        { token: TOKEN, amount: 2_000_000n },
      ],
    });
    const owed = await papi.pastAuctions.fetchClaimableSpice(
      AUCTION,
      usdc,
      ACCOUNT,
      [1, 2]
    );
    expect(owed.map((a) => a.toDecimalString(0))).toEqual(['1', '2']);
    expect(asked[0]).toMatchObject({ chainId: 5, args: [ACCOUNT, [1n, 2n]] });
  });
});
