import {
  type Abi,
  type Address,
  decodeFunctionData,
  encodeErrorResult,
  erc20Abi,
  type Hex,
} from 'viem';
import { beforeEach, describe, expect, it } from 'vitest';
import { refusalText } from 'components/Pages/Core/DappPages/Borrow/errors';
import { templeCircuitBreakerAllUsersPerPeriodAbi } from '@temple/contracts/abis/TempleCircuitBreakerAllUsersPerPeriod';
import { templeLineOfCreditAbi } from '@temple/contracts/abis/TempleLineOfCredit';
import { treasuryReservesVaultAbi } from '@temple/contracts/abis/TreasuryReservesVault';
import { getAppConfig } from 'constants/config';
import { createProviderApi } from 'services/ProviderApi';
import type { ConnectSigner } from 'services/SignerApi';
import { fromDecimal } from 'utils/amount';
import { hashOf, OWNER, SAFE, ScriptedChain } from 'utils/viem/testChain';
import {
  runTransaction,
  type Spend,
  type Transaction,
} from './run-transaction';

const app = getAppConfig();
const { tlc } = app.contracts;
const ONE = 10n ** 18n;
const amount = fromDecimal('1');
const abi: Abi = [...erc20Abi, ...templeLineOfCreditAbi];

let chain: ScriptedChain;
let connectSigner: ConnectSigner;
let told: string[];
let controller: AbortController;
beforeEach(async () => {
  chain = new ScriptedChain();
  connectSigner = await chain.connectWallet();
  chain.accounts = [OWNER];
  told = [];
  controller = new AbortController();
  let n = 0;
  chain.onSend = () => {
    const hash = hashOf(`request ${++n}`);
    chain.mine(hash);
    return hash;
  };
});

const run = (
  account: Address,
  write: Transaction['write'],
  spend?: Partial<Spend>
) =>
  runTransaction(
    {
      fetchAllowance: createProviderApi(app, () => chain.client).tokens
        .fetchAllowance,
      connect: (signal) =>
        connectSigner({ account, chainId: tlc.chainId }, signal),
      onApproved: (symbol) => told.push(`approved ${symbol}`),
      onSafeWait: () => told.push('waiting for the Safe'),
    },
    {
      account,
      write,
      spend: spend && {
        token: app.tokens.daiToken,
        spender: tlc.address,
        amount,
        ...spend,
      },
    },
    controller.signal
  );
const repay: Transaction['write'] = (sapi, onSafeWait) =>
  sapi.borrow.repay({ amount }, onSafeWait);
const borrow: Transaction['write'] = (sapi, onSafeWait) =>
  sapi.borrow.borrow({ amount }, onSafeWait);

const sent = () =>
  chain.sent.map(({ data }) => {
    const call = decodeFunctionData({ abi, data: data as Hex });
    return [call.functionName, ...(call.args ?? [])];
  });

describe('a transaction that spends a token', () => {
  it('approves just the amount first', async () => {
    await run(OWNER, repay, {});
    expect(sent()).toEqual([
      ['approve', expect.stringMatching(new RegExp(tlc.address, 'i')), ONE],
      ['repay', ONE, OWNER],
    ]);
    expect(told).toEqual(['approved DAI']);
  });

  it('asks for nothing when the amount is finer than a base unit', async () => {
    const tooFine = fromDecimal('0.0000000000000000001');
    const write: Transaction['write'] = (sapi, onSafeWait) =>
      sapi.borrow.repay({ amount: tooFine }, onSafeWait);
    await expect(run(OWNER, write, { amount: tooFine })).rejects.toThrow(
      'at most 18 decimal places'
    );
    // nor when there is nothing to approve
    await expect(run(OWNER, write)).rejects.toThrow(
      'at most 18 decimal places'
    );
    expect(sent()).toEqual([]);
  });

  it('approves more when asked to', async () => {
    const write: Transaction['write'] = (sapi, onSafeWait) =>
      sapi.borrow.repayAll(onSafeWait);
    await run(OWNER, write, { approve: fromDecimal('5') });
    expect(sent()).toEqual([
      [
        'approve',
        expect.stringMatching(new RegExp(tlc.address, 'i')),
        5n * ONE,
      ],
      ['repayAll', OWNER],
    ]);
  });

  it('needs no approval when the allowance is enough', async () => {
    chain.allowance = ONE;
    await run(OWNER, repay, {});
    expect(sent().map(([name]) => name)).toEqual(['repay']);
    expect(told).toEqual([]);
  });

  it('waits for a Safe at each step', async () => {
    chain.accounts = [SAFE];
    const mine = chain.onSend;
    chain.onSend = () => {
      const hash = mine();
      chain.transactions.push({ hash, blockNumber: chain.block });
      return hash;
    };
    await run(SAFE, repay, {});
    expect(told).toEqual([
      'waiting for the Safe',
      'approved DAI',
      'waiting for the Safe',
    ]);
  });

  it('asks for nothing more once dropped, or the account changed', async () => {
    const mine = chain.onSend;
    chain.onSend = () => {
      controller.abort();
      return mine();
    };
    await expect(run(OWNER, repay, {})).rejects.toThrow(/abort/i);

    controller = new AbortController();
    chain.onSend = () => {
      chain.accounts = [SAFE];
      return mine();
    };
    await expect(run(OWNER, repay, {})).rejects.toThrow('account changed');
    expect(sent().map(([name]) => name)).toEqual(['approve', 'approve']);
  });
});

it('leaves the wallet alone when dropped while the allowance is read', async () => {
  const send = chain.send.bind(chain);
  chain.send = (method, params) => {
    if (method === 'eth_call') controller.abort();
    return send(method, params);
  };
  let connects = 0;
  const connect = connectSigner;
  connectSigner = (...as) => {
    connects++;
    return connect(...as);
  };
  await expect(run(OWNER, repay, {})).rejects.toThrow(/abort/i);
  expect(connects).toBe(0);
});

it('asks for nothing when dropped while the wallet connects', async () => {
  const connect = connectSigner;
  connectSigner = async (...as) => {
    const sapi = await connect(...as);
    controller.abort();
    return sapi;
  };
  await expect(run(OWNER, borrow)).rejects.toThrow(/abort/i);
  expect(chain.sent).toEqual([]);
});

it('asks for nothing when dropped while the gas is estimated', async () => {
  const send = chain.send.bind(chain);
  chain.send = (method, params) => {
    if (method === 'eth_estimateGas') controller.abort();
    return send(method, params);
  };
  await expect(run(OWNER, borrow)).rejects.toThrow(/abort/i);
  expect(chain.sent).toEqual([]);
});

it("still follows a Safe's write once dropped", async () => {
  chain.accounts = [SAFE];
  const hash = hashOf('proposed');
  chain.transactions = [{ hash, blockNumber: null }];
  chain.onSend = () => hash;
  await run(SAFE, (sapi, onSafeWait) =>
    sapi.borrow.borrow({ amount }, (proposed) => {
      onSafeWait(proposed);
      controller.abort();
      chain.mine(hash);
    })
  );
  expect(told).toEqual(['waiting for the Safe']);
});

it.each<[string, Transaction['write']]>([
  [
    'addCollateral',
    (sapi, onSafeWait) => sapi.borrow.supply({ amount }, onSafeWait),
  ],
  [
    'removeCollateral',
    (sapi, onSafeWait) => sapi.borrow.withdraw({ amount }, onSafeWait),
  ],
  ['borrow', borrow],
])('sends %s to the line of credit', async (name, write) => {
  await run(OWNER, write);
  expect(sent()).toEqual([[name, ONE, OWNER]]);
  expect(chain.sent[0].to.toLowerCase()).toBe(tlc.address.toLowerCase());
});

it.each([
  [
    'the treasury',
    encodeErrorResult({
      abi: treasuryReservesVaultAbi,
      errorName: 'DebtCeilingBreached',
      args: [1n, 2n],
    }),
    'The amount is above what is available to borrow',
  ],
  [
    'a daily limit',
    encodeErrorResult({
      abi: templeCircuitBreakerAllUsersPerPeriodAbi,
      errorName: 'CapBreached',
      args: [1n, 2n],
    }),
    "Today's limit across all users has been reached",
  ],
])('explains a refusal by %s, and asks for nothing', async (_, data, text) => {
  chain.refusal = data;
  const error = await run(OWNER, borrow).catch((e: unknown) => e);
  expect(refusalText(error)).toBe(text);
  expect(chain.sent).toEqual([]);
});
