import {
  type Abi,
  type Address,
  encodeErrorResult,
  encodeFunctionData,
  erc20Abi,
  type Hex,
} from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from 'constants/config/preview';
import { createProviderApi } from 'services/ProviderApi';
import { fixedPriceAuctionAbi } from '@temple/contracts/abis/FixedPriceAuction';
import { templeGoldStakingAbi } from '@temple/contracts/abis/TempleGoldStaking';
import { wishingWellAbi } from '@temple/contracts/abis/WishingWell';
import type { ConnectSigner } from 'services/SignerApi';
import { fromDecimal, plain } from 'utils/amount';
import { newToken } from 'utils/token';
import { fmt } from './derive';
import { createLiveSource } from './liveSource';
import type { RawAuction, RawPosition } from './indexer';
import {
  hashOf,
  OWNER,
  SAFE,
  ScriptedChain,
  TOKEN,
  TX_HASH,
} from 'utils/viem/testChain';
import type { Auction, Wish } from './types';

const AUCTION = '0x3333333333333333333333333333333333333333';
const STAKING = app.contracts.templeGoldStaking.address as Address;
const ONE = 10n ** 18n;
const approve = (spender: Address) =>
  encodeFunctionData({
    abi: erc20Abi,
    functionName: 'approve',
    args: [spender, ONE],
  });
const APPROVE = approve(AUCTION);
const APPROVE_STAKE = approve(STAKING);
const STAKE = encodeFunctionData({
  abi: templeGoldStakingAbi,
  functionName: 'stake',
  args: [ONE],
});
const DEPOSIT = encodeFunctionData({
  abi: fixedPriceAuctionAbi,
  functionName: 'deposit',
  args: [ONE],
});

const token = app.granary.wishTokens[0];
const auction = { id: AUCTION, bidToken: token.symbol } as Auction;
auction.fillToken = app.granary.wishTokens[1].symbol;

let chain: ScriptedChain;
let steps: string[];
let notified: string[];
let approved: string[];
let connectSigner: ConnectSigner;
// Safe prompts on show now, and at each request sent to the wallet
let prompts: number;
let promptsAtSend: number[];
let promptsAtWait: number[];

const source = (subgraphUrl = '', wishTokens = app.granary.wishTokens) => {
  const papi = createProviderApi(app, () => chain.client);
  return createLiveSource({
    papi,
    config: { ...app.granary, subgraphUrl, wishTokens },
    tokens: app.tokens,
    staking: app.contracts.templeGoldStaking,
    getWallet: () => ({
      connectSigner: (account, signal) =>
        connectSigner({ account, chainId: app.granary.chainId }, signal, () => {
          prompts++;
          return () => prompts--;
        }),
      onApproved: (symbol) => approved.push(symbol),
      onSafeWait: (hash, isDropped) => {
        promptsAtWait.push(prompts);
        notified.push(isDropped ? `dropped ${hash}` : hash);
      },
    }),
  });
};
const deposit = (account: string, signal = new AbortController().signal) =>
  source().deposit(account, auction, fromDecimal('1'), {
    signal,
    onStep: (step) => steps.push(step),
  });

const stay = new AbortController().signal;

const lower = (address: string) => address.toLowerCase();
// each transaction the wallet was asked for: the contract, and the call
const calls = () => chain.sent.map(({ to, data }) => [lower(to), data]);

beforeEach(async () => {
  chain = new ScriptedChain();
  connectSigner = await chain.connectWallet();
  // a Safe that needs one signature: each request executes at once
  chain.onSend = () => {
    promptsAtSend.push(prompts);
    chain.transactions = [{ hash: TX_HASH, blockNumber: null }];
    chain.mine(TX_HASH);
    return TX_HASH;
  };
  steps = [];
  notified = [];
  approved = [];
  prompts = 0;
  promptsAtSend = [];
  promptsAtWait = [];
  vi.stubGlobal('fetch', async () => Response.json({}, { status: 404 }));
});
afterEach(() => vi.unstubAllGlobals());

describe('a Safe', () => {
  it('approves, then deposits, sending no gas for Safe to turn into safeTxGas', async () => {
    await deposit(SAFE);
    expect(calls()).toEqual([
      [lower(token.address), APPROVE],
      [AUCTION, DEPOSIT],
    ]);
    expect(chain.sent.map((tx) => tx.gas)).toEqual(['0x0', '0x0']);
    expect(steps).toEqual(['approval', 'confirm', 'deposit', 'updating']);
    // the deposit card shows this wait itself
    expect(notified).toEqual([]);
  });

  it('says to check the Safe when a deposit is left before it answers', async () => {
    chain.allowance = ONE;
    const card = new AbortController();
    const answer = chain.onSend;
    chain.onSend = () => {
      card.abort();
      return answer();
    };
    await expect(deposit(SAFE, card.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(notified).toEqual([`dropped ${TX_HASH}`]);
    expect(steps).toEqual(['confirm']);
  });

  it('skips the approval when the allowance is enough', async () => {
    chain.allowance = ONE;
    await source().deposit(SAFE, auction, fromDecimal('0.000000000001'), {
      signal: new AbortController().signal,
      onStep: (step) => steps.push(step),
    });
    expect(steps).toEqual(['confirm', 'deposit', 'updating']);
  });

  it.each([
    ['0', 'ExpectedNonZero'],
    ['0.0000000000000000001', 'InvalidAmount'],
  ])('sends nothing for an amount of %s', async (text, error) => {
    await expect(source().stake(SAFE, fromDecimal(text), stay)).rejects.toThrow(
      error
    );
    expect(chain.sent).toEqual([]);
  });

  it('proposes nothing that would revert', async () => {
    chain.callReverts = true;
    await expect(deposit(SAFE)).rejects.toThrow();
    expect(chain.sent).toEqual([]);
  });

  it('shows each request until the Safe answers or refuses it', async () => {
    await deposit(SAFE);
    expect(promptsAtSend).toEqual([1, 1]);
    expect(prompts).toBe(0);

    chain.onSend = () => {
      throw new Error('refused');
    };
    await expect(deposit(SAFE)).rejects.toThrow('refused');
    expect(prompts).toBe(0);
  });

  it.each([
    'Request expired. Please try again.',
    'Failed to publish payload, please try again. id:1 tag:1108',
    'User disconnected.',
  ])('reports lost contact on "%s"', async (message) => {
    chain.onSend = () => {
      throw new Error(message);
    };
    await expect(deposit(SAFE)).rejects.toMatchObject({
      code: 'SafeLostContact',
    });
    expect(prompts).toBe(0);
  });

  it('reports lost contact after the page is left', async () => {
    const controller = new AbortController();
    chain.onSend = () => {
      controller.abort();
      throw new Error('Request expired. Please try again.');
    };
    await expect(deposit(SAFE, controller.signal)).rejects.toMatchObject({
      code: 'SafeLostContact',
    });
    expect(prompts).toBe(0);
  });

  it('approves, then stakes, with a notification for each', async () => {
    await source().stake(SAFE, fromDecimal('1'), stay);
    expect(calls()).toEqual([
      [TOKEN, APPROVE_STAKE],
      [lower(STAKING), STAKE],
    ]);
    expect(notified).toEqual([TX_HASH, TX_HASH]);
    // each prompt goes before the wait for the owners
    expect(promptsAtWait).toEqual([0, 0]);
  });

  describe('staking again while an earlier stake waits', () => {
    const hash = (n: number) => hashOf(`request ${n}`);
    // the owners execute the nth request sent to the wallet
    const execute = (n: number) => {
      chain.transactions.push({ hash: hash(n), blockNumber: null });
      chain.mine(hash(n));
    };
    const pass = () => vi.advanceTimersByTimeAsync(90_000);
    const sent = () => chain.sent.map((tx) => tx.data);
    beforeEach(() => {
      vi.useFakeTimers();
      chain.onSend = () => hash(chain.sent.length);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('asks for one stake when the earlier waits for its approval', async () => {
      const live = source();
      const first = live
        .stake(SAFE, fromDecimal('1'), stay)
        .catch((err) => err.name);
      await pass();
      const second = live.stake(SAFE, fromDecimal('1'), stay);
      await pass();
      expect(sent()).toEqual([APPROVE_STAKE, APPROVE_STAKE]);
      execute(1);
      execute(2);
      await pass();
      expect(sent()).toEqual([APPROVE_STAKE, APPROVE_STAKE, STAKE]);
      execute(3);
      await pass();
      expect(await first).toBe('AbortError');
      expect((await second).hash).toBe(hash(3));
      expect(notified).toEqual([hash(1), hash(2), hash(3)]);
    });

    it("keeps the later stake when the earlier one's Safe check ends last", async () => {
      const send = chain.send.bind(chain);
      let endCheck: (() => void) | undefined;
      chain.send = async (method, params) => {
        if (method === 'eth_getCode' && !endCheck)
          await new Promise<void>((resolve) => (endCheck = resolve));
        return send(method, params);
      };
      const live = source();
      const first = live
        .stake(SAFE, fromDecimal('2'), stay)
        .catch((err) => err.name);
      await pass();
      const second = live.stake(SAFE, fromDecimal('1'), stay);
      await pass();
      endCheck?.();
      await pass();
      execute(1);
      await pass();
      execute(2);
      await pass();
      expect(sent()).toEqual([APPROVE_STAKE, STAKE]);
      expect(await first).toBe('AbortError');
      expect((await second).hash).toBe(hash(2));
    });

    it('asks for no stake when left while its approval waits', async () => {
      const page = new AbortController();
      const stake = source()
        .stake(SAFE, fromDecimal('1'), page.signal)
        .catch((err) => err.name);
      await pass();
      page.abort();
      execute(1);
      await pass();
      expect(await stake).toBe('AbortError');
      expect(sent()).toEqual([APPROVE_STAKE]);
    });

    it('says to check the Safe when left before it answers', async () => {
      const page = new AbortController();
      chain.onSend = () => {
        page.abort();
        return hash(chain.sent.length);
      };
      await expect(
        source().stake(SAFE, fromDecimal('1'), page.signal)
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(notified).toEqual([`dropped ${hash(1)}`]);
    });

    it('still follows a proposed stake after leaving', async () => {
      chain.allowance = ONE;
      const page = new AbortController();
      const stake = source().stake(SAFE, fromDecimal('1'), page.signal);
      await pass();
      page.abort();
      execute(1);
      await pass();
      expect((await stake).hash).toBe(hash(1));
    });

    it('still follows an earlier stake already proposed', async () => {
      chain.allowance = ONE;
      const live = source();
      const first = live.stake(SAFE, fromDecimal('0.000000000001'), stay);
      await pass();
      const second = live.stake(SAFE, fromDecimal('0.000000000001'), stay);
      await pass();
      execute(1);
      execute(2);
      await pass();
      expect((await first).hash).toBe(hash(1));
      expect((await second).hash).toBe(hash(2));
    });
  });
});

describe('an ordinary wallet', () => {
  beforeEach(() => {
    chain.accounts = [OWNER];
  });

  it('approves, then deposits, with gas to spare and no Safe steps', async () => {
    await deposit(OWNER);
    expect(chain.sent.map((tx) => tx.data)).toEqual([APPROVE, DEPOSIT]);
    // a quarter over the 21,000 estimated
    expect(chain.sent.map((tx) => Number(tx.gas))).toEqual([26_250, 26_250]);
    expect(steps).toEqual(['updating']);
    expect(approved).toEqual([token.symbol]);
    expect(notified).toEqual([]);
    expect(promptsAtSend).toEqual([0, 0]);
  });

  it('sends both of two quick stakes', async () => {
    chain.allowance = ONE;
    const live = source();
    await Promise.all([
      live.stake(OWNER, fromDecimal('1'), stay),
      live.stake(OWNER, fromDecimal('1'), stay),
    ]);
    expect(chain.sent.map((tx) => tx.data)).toEqual([STAKE, STAKE]);
  });

  it('is not asked to deposit after switching account, or leaving, mid-approval', async () => {
    const mineApproval = chain.onSend;
    chain.onSend = () => {
      chain.accounts = [AUCTION];
      return mineApproval();
    };
    await expect(deposit(OWNER)).rejects.toThrow('account changed');
    expect(chain.sent.map((tx) => tx.data)).toEqual([APPROVE]);

    chain.accounts = [OWNER];
    const controller = new AbortController();
    chain.onSend = () => {
      controller.abort();
      return mineApproval();
    };
    await expect(deposit(OWNER, controller.signal)).rejects.toThrow(/abort/i);
    expect(chain.sent.map((tx) => tx.data)).toEqual([APPROVE, APPROVE]);
  });

  it('is not asked to stake after leaving mid-approval', async () => {
    const mineApproval = chain.onSend;
    const page = new AbortController();
    chain.onSend = () => {
      page.abort();
      return mineApproval();
    };
    await expect(
      source().stake(OWNER, fromDecimal('1'), page.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(chain.sent.map((tx) => tx.data)).toEqual([APPROVE_STAKE]);
  });

  it('still follows a stake that was sent before leaving', async () => {
    chain.allowance = ONE;
    const mine = chain.onSend;
    const page = new AbortController();
    chain.onSend = () => {
      page.abort();
      return mine();
    };
    const { hash } = await source().stake(OWNER, fromDecimal('1'), page.signal);
    expect(hash).toBe(TX_HASH);
  });

  it('ends quietly when it is left and the account changed, mid-approval', async () => {
    const mineApproval = chain.onSend;
    const controller = new AbortController();
    chain.onSend = () => {
      controller.abort();
      chain.accounts = [AUCTION];
      return mineApproval();
    };
    await expect(deposit(OWNER, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it.each([
    [fixedPriceAuctionAbi, 'IsPaused', 'IsPaused'],
    [templeGoldStakingAbi, 'EnforcedPause', 'StakingPaused'],
  ] as const)('names the refusal in %#', async (abi, errorName, code) => {
    chain.refusal = encodeErrorResult({ abi: abi as Abi, errorName });
    await expect(source().claim(OWNER, auction)).rejects.toThrow(code);
    expect(chain.sent).toEqual([]);
  });

  describe('a call to a contract', () => {
    // a bid token whose decimals aren't the usual 18
    const bid = newToken({ ...token, decimals: 6 });
    const fill = app.granary.wishTokens[1];
    const live = () => source('', [bid, fill]);
    const granaryCall = (functionName: string, args: unknown[] = []) => [
      AUCTION,
      encodeFunctionData({
        abi: fixedPriceAuctionAbi as Abi,
        functionName,
        args,
      }),
    ];
    const stakingCall = (functionName: string, args: unknown[]) => [
      lower(STAKING),
      encodeFunctionData({
        abi: templeGoldStakingAbi as Abi,
        functionName,
        args,
      }),
    ];
    const wishCall = (amount: bigint, expiresAt: bigint) => [
      lower(app.granary.wishingWell.address),
      encodeFunctionData({
        abi: wishingWellAbi,
        functionName: 'wish',
        args: [
          bid.address as Address,
          fill.address as Address,
          amount,
          expiresAt,
        ],
      }),
    ];
    beforeEach(() => {
      vi.useFakeTimers({ now: 1_000_000, toFake: ['Date'] });
      chain.deposit = 7_000_000n;
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it.each<[string, () => Promise<unknown>, unknown[]]>([
      [
        'withdraws part of a deposit',
        () => live().withdrawDeposit(OWNER, auction, fromDecimal('2.5')),
        granaryCall('withdrawDeposit', [2_500_000n]),
      ],
      [
        'withdraws a whole deposit',
        () => live().withdrawDeposit(OWNER, auction, 'all'),
        granaryCall('withdrawDeposit', [7_000_000n]),
      ],
      [
        'withdraws an excluded deposit',
        () => live().withdrawExcluded(OWNER, auction),
        granaryCall('withdrawExcluded'),
      ],
      ['claims', () => live().claim(OWNER, auction), granaryCall('claim')],
      [
        'makes a wish',
        () =>
          live().setWish(OWNER, {
            give: bid.symbol,
            get: fill.symbol,
            amount: fromDecimal('3'),
            durationDays: 1,
          }),
        wishCall(3_000_000n, 87_400n),
      ],
      [
        'removes a wish',
        () =>
          live().revokeWish(OWNER, {
            give: bid.symbol,
            get: fill.symbol,
          } as Wish),
        wishCall(0n, 0n),
      ],
      [
        'unstakes, and claims the rewards',
        () => live().unstake(OWNER, fromDecimal('1'), true),
        stakingCall('withdraw', [ONE, true]),
      ],
      [
        'unstakes, and leaves the rewards',
        () => live().unstake(OWNER, fromDecimal('1'), false),
        stakingCall('withdraw', [ONE, false]),
      ],
      [
        'claims the staking rewards',
        () => live().claimStakingRewards(OWNER),
        stakingCall('getReward', [OWNER]),
      ],
      [
        'delegates',
        () => live().delegate(OWNER, SAFE),
        stakingCall('delegate', [SAFE]),
      ],
    ])('%s', async (_, act, call) => {
      await act();
      expect(calls()).toEqual([call]);
    });

    it("refuses an amount finer than the token's decimals", async () => {
      const tooFine = fromDecimal('1.1234567');
      const flow = {
        signal: new AbortController().signal,
        onStep: () => undefined,
      };
      await expect(
        live().deposit(OWNER, auction, tooFine, flow)
      ).rejects.toThrow('InvalidAmount');
      await expect(
        live().withdrawDeposit(OWNER, auction, tooFine)
      ).rejects.toThrow('InvalidAmount');
      // with nothing to approve, the sends check it themselves
      chain.allowance = 10n * ONE;
      await expect(
        live().deposit(OWNER, auction, tooFine, flow)
      ).rejects.toThrow('InvalidAmount');
      const tooFineTemple = fromDecimal('1.0000000000000000001');
      await expect(live().stake(OWNER, tooFineTemple, stay)).rejects.toThrow(
        'InvalidAmount'
      );
      await expect(live().unstake(OWNER, tooFineTemple, false)).rejects.toThrow(
        'InvalidAmount'
      );
      expect(chain.sent).toEqual([]);
    });

    it.each([
      // the contract takes a wish for nothing as removing it
      ['0', 'ExpectedNonZero'],
      ['1.1234567', 'InvalidAmount'],
    ])('makes no wish for %s', async (text, error) => {
      await expect(
        live().setWish(OWNER, {
          give: bid.symbol,
          get: fill.symbol,
          amount: fromDecimal(text),
          durationDays: 1,
        })
      ).rejects.toThrow(error);
      expect(chain.sent).toEqual([]);
    });

    it("approves and deposits at the token's own decimals", async () => {
      chain.allowance = 999_999n;
      await live().deposit(OWNER, auction, fromDecimal('1'), {
        signal: new AbortController().signal,
        onStep: () => undefined,
      });
      expect(calls()).toEqual([
        [
          lower(bid.address),
          encodeFunctionData({
            abi: erc20Abi,
            functionName: 'approve',
            args: [AUCTION, 1_000_000n],
          }),
        ],
        granaryCall('deposit', [1_000_000n]),
      ]);
    });
  });

  describe('a transaction replaced in the wallet', () => {
    const NEW_HASH = hashOf('replacement');
    // the dapp's RPC never holds the first one: only the wallet's node does
    const claimThenReplaceWith = async (
      data: (sent: Hex) => Hex,
      { downUntilBlock }: { downUntilBlock?: number } = {}
    ) => {
      chain.onSend = () => {
        chain.down = downUntilBlock !== undefined;
        const sent = chain.sent[0].data as Hex;
        chain.unseen = [
          { hash: TX_HASH, blockNumber: null, data: sent, to: AUCTION },
        ];
        return TX_HASH;
      };
      const claim = source()
        .claim(OWNER, auction)
        .then(
          ({ hash }) => hash,
          (e: Error) => e.message
        );
      await vi.advanceTimersByTimeAsync(10_000);
      chain.down = false;
      chain.block = downUntilBlock ?? 102;
      chain.ownerNonce = 4;
      const sent = chain.sent[0].data as Hex;
      chain.transactions = [
        { hash: NEW_HASH, blockNumber: 101, data: data(sent), to: AUCTION },
      ];
      chain.mine(NEW_HASH);
      await vi.advanceTimersByTimeAsync(10_000);
      return claim;
    };
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('is a success when it is the same call sped up', async () => {
      expect(await claimThenReplaceWith((sent) => sent)).toBe(NEW_HASH);
    });

    it('is found when it was mined long before the RPC was back', async () => {
      expect(
        await claimThenReplaceWith((sent) => sent, { downUntilBlock: 221 })
      ).toBe(NEW_HASH);
    });

    it('is a failure when it is anything else', async () => {
      expect(await claimThenReplaceWith(() => '0x')).toBe(
        'The transaction was replaced in the wallet.'
      );
    });
  });

  it('reports a transaction that failed', async () => {
    chain.onSend = () => {
      chain.mine(TX_HASH, 0);
      return TX_HASH;
    };
    await expect(source().claim(OWNER, auction)).rejects.toThrow(
      'The transaction failed.'
    );
  });
});

describe('amounts from the indexer', () => {
  const [bid, fill] = app.granary.wishTokens;
  const NOW = 1_000_000;
  const rawToken = (t: typeof bid) => ({
    id: t.address as string,
    symbol: t.symbol,
    decimals: t.decimals,
  });
  const rawAuction = (over: Partial<RawAuction> = {}) =>
    ({
      id: '1',
      fixedPriceAuction: { id: AUCTION },
      number: 1,
      bidToken: rawToken(bid),
      auctionToken: rawToken(fill),
      fixedPrice: '1500000000000000001',
      minDeposit: '10',
      fulfillmentEnd: String(NOW - 10),
      outcome: 'None',
      settlementEmitted: false,
      settledAt: '0',
      complianceDisabled: true,
      totalDeposits: '3000000000000000000',
      funding: '1000000000000000000',
      filledBids: '0',
      ...over,
    }) as RawAuction;
  const rawPosition = (
    over: Partial<RawPosition> = {},
    a: Partial<RawAuction> = {}
  ) => ({
    id: 'p',
    totalBidAmount: '2',
    excludedAmount: '0',
    hasClaimed: false,
    claimedAmount: '0',
    claimedRefundAmount: '0',
    user: { id: OWNER },
    auctionInstance: rawAuction(a),
    ...over,
  });

  // answers each indexer query by its name
  const indexed = (
    rows: Record<string, unknown[]>,
    wishTokens = app.granary.wishTokens
  ) => {
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const { query } = JSON.parse(init.body as string);
      const label = /query (\w+)/.exec(query)?.[1] ?? '';
      return Response.json({
        data:
          label === 'Meta'
            ? {
                _meta: {
                  block: { number: 1, timestamp: NOW },
                  hasIndexingErrors: false,
                },
              }
            : { rows: rows[label] ?? [] },
      });
    });
    return source('http://indexer.invalid', wishTokens);
  };
  const rawWish = {
    id: 'w',
    account: OWNER,
    fromToken: bid.address,
    toToken: fill.address,
    fromAmount: '10000000000000000000',
    expiresAt: String(NOW + 1000),
    setAt: '1',
  };
  // what counts of a wish for 10, given the wisher's positions
  const counted = async (...positions: RawPosition[]) => {
    const [wish] = await indexed({
      MyWishes: [rawWish],
      MyPositions: positions,
    }).getWishes(OWNER);
    return wish.counted && plain(wish.counted);
  };

  it('reads base units at their token decimals', async () => {
    const [a] = await indexed({
      GranaryAuctions: [rawAuction()],
    }).getAuctions();
    expect(plain(a.price)).toBe('1.500000000000000001');
    expect(plain(a.minDeposit)).toBe('0.00000000000000001');
    expect(plain(a.totalDeposits)).toBe('3');
  });

  it('keeps a 6-decimal bid token apart from its 18-decimal fill', async () => {
    const usdc = newToken({ ...bid, decimals: 6 });
    const a = rawAuction({
      bidToken: rawToken(usdc),
      fixedPrice: '1000000000000000000',
      totalDeposits: '3000000',
    });
    const live = indexed(
      {
        GranaryAuctions: [a],
        MyWishes: [{ ...rawWish, fromAmount: '10000000' }],
        MyPositions: [rawPosition({}, a)],
      },
      [usdc, fill]
    );
    const [shown] = await live.getAuctions();
    expect(shown.bidDecimals).toBe(6);
    expect(plain(shown.totalDeposits)).toBe('3');
    expect(plain(shown.funding)).toBe('1');
    const [wish] = await live.getWishes(OWNER);
    expect(wish.counted && plain(wish.counted)).toBe('9.333333');
  });

  it.each([
    ['12.5', '12.5'],
    ['1.5E-7', '0.00000015'],
    ['1.5e+3', '1500'],
    ['0.1234567890123456789', '0.123456789012345678'],
  ])('reads a position of %s as %s', async (text, shown) => {
    const [p] = await indexed({
      MyPositions: [rawPosition({ totalBidAmount: text })],
    }).getPositions(OWNER);
    expect(plain(p.deposit)).toBe(shown);
  });

  it('counts a whole wish that nothing has filled', async () => {
    expect(await counted()).toBe('10');
  });

  it('takes off what a claimed deposit bought', async () => {
    expect(
      await counted(
        rawPosition({ hasClaimed: true, claimedRefundAmount: '0.5' })
      )
    ).toBe('8.5');
  });

  it("takes off a settled auction's filled share", async () => {
    // 2 of the 3 deposited, of which the funding fills 2
    expect(
      await counted(
        rawPosition(
          {},
          {
            settlementEmitted: true,
            settledAt: '5',
            filledBids: '2000000000000000000',
          }
        )
      )
    ).toBe('8.666666666666666666');
  });

  it("works out an unsettled auction's filled share from its funding", async () => {
    expect(
      await counted(rawPosition({}, { fixedPrice: '1000000000000000000' }))
    ).toBe('9.333333333333333333');
    // funded in full, and then some
    expect(
      await counted(rawPosition({}, { funding: '9000000000000000000' }))
    ).toBe('8');
  });

  it.each([18, 6])(
    'still shows a wish after many part-filled auctions, with %i decimals',
    async (decimals) => {
      const from = newToken({ ...bid, decimals });
      const unit = 10n ** BigInt(decimals);
      // 1 of about 3 deposited in each, of which the funding fills about 1
      const positions = Array.from({ length: 100 }, (_, i) =>
        rawPosition(
          { totalBidAmount: '1' },
          {
            bidToken: rawToken(from),
            fixedPrice: '1000000000000000000',
            totalDeposits: String(3n * unit + BigInt(i)),
          }
        )
      );
      const [wish] = await indexed(
        {
          MyWishes: [{ ...rawWish, fromAmount: String(100n * unit) }],
          MyPositions: positions,
        },
        [from, fill]
      ).getWishes(OWNER);
      expect(wish.counted && fmt(wish.counted)).toBe('66.67');
    }
  );
});
