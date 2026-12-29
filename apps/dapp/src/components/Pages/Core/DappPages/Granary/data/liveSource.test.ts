import { BigNumber, Signer, utils } from 'ethers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from 'constants/config/preview';
import { createProviderApi } from 'services/ProviderApi';
import {
  ERC20__factory,
  IFixedPriceAuction__factory,
  TempleGoldStaking__factory,
} from 'types/typechain';
import { fromDecimal, plain } from 'utils/amount';
import { newToken } from 'utils/token';
import { fmt } from './derive';
import { createLiveSource } from './liveSource';
import type { RawAuction, RawPosition } from './indexer';
import { OWNER, SAFE, ScriptedChain, TX_HASH } from './testChain';
import type { Auction } from './types';

const AUCTION = '0x3333333333333333333333333333333333333333';
const STAKING = '0x4444444444444444444444444444444444444444';
const ONE = BigNumber.from(10).pow(18);
const erc20 = ERC20__factory.createInterface();
const auctionAbi = IFixedPriceAuction__factory.createInterface();
const APPROVE = erc20.encodeFunctionData('approve', [AUCTION, ONE]);
const APPROVE_STAKE = erc20.encodeFunctionData('approve', [STAKING, ONE]);
const STAKE = TempleGoldStaking__factory.createInterface().encodeFunctionData(
  'stake',
  [ONE]
);
const DEPOSIT = auctionAbi.encodeFunctionData('deposit', [ONE]);

const token = app.granary.wishTokens[0];
const auction = { id: AUCTION, bidToken: token.symbol } as Auction;
auction.fillToken = app.granary.wishTokens[1].symbol;

let chain: ScriptedChain;
let steps: string[];
let notified: string[];
// Safe prompts on show now, and at each request sent to the wallet
let prompts: number;
let promptsAtSend: number[];
let promptsAtWait: number[];
let ensureAllowance: (signer: Signer) => Promise<void>;

const source = (subgraphUrl = '', wishTokens = app.granary.wishTokens) => {
  const papi = createProviderApi(app, () => chain.publicClient());
  papi.providers.put(app.granary.chainId, chain);
  return createLiveSource({
    papi,
    config: { ...app.granary, subgraphUrl, wishTokens },
    tokens: app.tokens,
    staking: {
      ...app.contracts.templeGoldStaking,
      chainId: app.granary.chainId,
      address: STAKING,
    },
    getWallet: () => ({
      // tied to an address, as WalletProvider's are
      getSigner: async () => chain.getSigner(chain.accounts[0]),
      ensureAllowance: (_s, _t, _sp, _a, signer) => ensureAllowance(signer),
      showSafePrompt: () => {
        prompts++;
        return () => prompts--;
      },
      onSafeWait: (hash) => {
        promptsAtWait.push(prompts);
        notified.push(hash);
      },
    }),
  });
};
const deposit = (account: string, signal = new AbortController().signal) =>
  source().deposit(account, auction, fromDecimal('1'), {
    signal,
    onStep: (step) => steps.push(step),
  });

beforeEach(() => {
  chain = new ScriptedChain();
  // a Safe that needs one signature: each request executes at once
  chain.onSend = () => {
    promptsAtSend.push(prompts);
    chain.transactions = [{ hash: TX_HASH, blockNumber: null }];
    chain.mine(TX_HASH);
    return TX_HASH;
  };
  steps = [];
  notified = [];
  prompts = 0;
  promptsAtSend = [];
  promptsAtWait = [];
  ensureAllowance = async () => undefined;
  vi.stubGlobal('fetch', async () => Response.json({}, { status: 404 }));
});
afterEach(() => vi.unstubAllGlobals());

describe('a Safe', () => {
  it('approves, then deposits, sending no gas for Safe to turn into safeTxGas', async () => {
    await deposit(SAFE);
    expect(chain.sent.map(({ data, gas }) => ({ data, gas }))).toEqual([
      { data: APPROVE, gas: '0x0' },
      { data: DEPOSIT, gas: '0x0' },
    ]);
    expect(steps).toEqual(['approval', 'confirm', 'deposit', 'updating']);
    // the deposit card shows this wait itself
    expect(notified).toEqual([]);
  });

  it('skips the approval when the allowance is enough', async () => {
    chain.allowance = 2 ** 40;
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
    await expect(source().stake(SAFE, fromDecimal(text))).rejects.toThrow(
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

  it('approves, then stakes, with a notification for each', async () => {
    await source().stake(SAFE, fromDecimal('1'));
    expect(chain.sent.map((tx) => tx.data)).toEqual([APPROVE_STAKE, STAKE]);
    expect(notified).toEqual([TX_HASH, TX_HASH]);
    // each prompt goes before the wait for the owners
    expect(promptsAtWait).toEqual([0, 0]);
  });

  describe('staking again while an earlier stake waits', () => {
    const hash = (n: number) => utils.id(`request ${n}`);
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
      chain.removeAllListeners();
      vi.useRealTimers();
    });

    it('asks for one stake when the earlier waits for its approval', async () => {
      const live = source();
      const first = live.stake(SAFE, fromDecimal('1')).catch((err) => err.name);
      await pass();
      const second = live.stake(SAFE, fromDecimal('1'));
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
      const first = live.stake(SAFE, fromDecimal('2')).catch((err) => err.name);
      await pass();
      const second = live.stake(SAFE, fromDecimal('1'));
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

    it('still follows an earlier stake already proposed', async () => {
      chain.allowance = 2 ** 40;
      const live = source();
      const first = live.stake(SAFE, fromDecimal('0.000000000001'));
      await pass();
      const second = live.stake(SAFE, fromDecimal('0.000000000001'));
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

  it('deposits with its own gas and no Safe steps', async () => {
    await deposit(OWNER);
    expect(chain.sent.map((tx) => tx.data)).toEqual([DEPOSIT]);
    expect(chain.sent[0].gas).not.toBe('0x0');
    expect(steps).toEqual(['updating']);
    expect(promptsAtSend).toEqual([0]);
  });

  it("sends an amount in the bid token's own decimals, and none finer", async () => {
    const usdc = newToken({ ...token, decimals: 6 });
    const live = source('', [usdc, app.granary.wishTokens[1]]);
    const send = (amount: string) =>
      live.deposit(OWNER, auction, fromDecimal(amount), {
        signal: new AbortController().signal,
        onStep: () => undefined,
      });
    await expect(send('1.1234567')).rejects.toThrow('InvalidAmount');
    expect(chain.sent).toEqual([]);
    await send('1.5');
    expect(chain.sent.map((tx) => tx.data)).toEqual([
      auctionAbi.encodeFunctionData('deposit', [1_500_000]),
    ]);
  });

  it('sends both of two quick stakes', async () => {
    const live = source();
    await Promise.all([
      live.stake(OWNER, fromDecimal('1')),
      live.stake(OWNER, fromDecimal('1')),
    ]);
    expect(chain.sent.map((tx) => tx.data)).toEqual([STAKE, STAKE]);
  });

  it('is not asked to deposit after switching account, or leaving, mid-approval', async () => {
    ensureAllowance = async () => {
      chain.accounts = [AUCTION];
    };
    await expect(deposit(OWNER)).rejects.toThrow('Wallet changed');

    chain.accounts = [OWNER];
    const controller = new AbortController();
    ensureAllowance = async () => controller.abort();
    await expect(deposit(OWNER, controller.signal)).rejects.toThrow(/abort/i);
    expect(chain.sent).toEqual([]);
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
