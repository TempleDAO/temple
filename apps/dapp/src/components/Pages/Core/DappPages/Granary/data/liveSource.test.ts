import { BigNumber, Signer, utils } from 'ethers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from 'constants/config/preview';
import { ProviderApiImpl } from 'services/ProviderApi';
import {
  ERC20__factory,
  IFixedPriceAuction__factory,
  TempleGoldStaking__factory,
} from 'types/typechain';
import { createLiveSource } from './liveSource';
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

const source = () => {
  const papi = new ProviderApiImpl(app);
  papi.providers.put(app.granary.chainId, chain);
  return createLiveSource({
    papi,
    config: { ...app.granary, subgraphUrl: '' },
    tokens: [],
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
  source().deposit(account, auction, '1', {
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
    await source().deposit(SAFE, auction, '0.000000000001', {
      signal: new AbortController().signal,
      onStep: (step) => steps.push(step),
    });
    expect(steps).toEqual(['confirm', 'deposit', 'updating']);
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
    await source().stake(SAFE, '1');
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
      const first = live.stake(SAFE, '1').catch((err) => err.name);
      await pass();
      const second = live.stake(SAFE, '1');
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
      const first = live.stake(SAFE, '2').catch((err) => err.name);
      await pass();
      const second = live.stake(SAFE, '1');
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
      const first = live.stake(SAFE, '0.000000000001');
      await pass();
      const second = live.stake(SAFE, '0.000000000001');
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

  it('sends both of two quick stakes', async () => {
    const live = source();
    await Promise.all([live.stake(OWNER, '1'), live.stake(OWNER, '1')]);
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
