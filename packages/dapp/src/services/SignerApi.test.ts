import {
  type Abi,
  type Address,
  createWalletClient,
  custom,
  decodeFunctionData,
  type Hex,
} from 'viem';
import { sepolia } from 'viem/chains';
import { expect, it } from 'vitest';
import { lockedOGTempleAbi } from '@temple/contracts/abis/LockedOGTemple';
import { spiceAuctionAbi } from '@temple/contracts/abis/SpiceAuction';
import { templeLineOfCreditAbi } from '@temple/contracts/abis/TempleLineOfCredit';
import { templeStakingAbi } from '@temple/contracts/abis/TempleStaking';
import { templeTeamPaymentsAbi } from '@temple/contracts/abis/TempleTeamPayments';
import { vaultEarlyWithdrawAbi } from '@temple/contracts/abis/VaultEarlyWithdraw';
import { getAppConfig } from 'constants/config';
import { fromDecimal } from 'utils/amount';
import { newToken } from 'utils/token';
import { hashOf, OWNER, ScriptedChain } from 'utils/viem/testChain';
import { createSignerApi, type SignerApi } from './SignerApi';

const LOCKS: Address = '0x00000000000000000000000000000000000000aa';
const STAKING: Address = '0x00000000000000000000000000000000000000bb';
const EXIT: Address = '0x00000000000000000000000000000000000000cc';
const OTHER: Address = '0x3333333333333333333333333333333333333333';
const ONE = 10n ** 18n;
const amount = fromDecimal('1');

// Sepolia has none of the legacy contracts
const app = getAppConfig();
const { lockedOgTemple, templeStaking, vaultEarlyExit } = app.contracts;
const TLC = app.contracts.tlc.address.toLowerCase();
const config = {
  ...app,
  tokens: {
    ...app.tokens,
    // told apart from TEMPLE by its decimals
    daiToken: newToken({ ...app.tokens.daiToken, decimals: 6 }),
  },
  contracts: {
    ...app.contracts,
    lockedOgTemple: { ...lockedOgTemple, address: LOCKS },
    templeStaking: { ...templeStaking, address: STAKING },
    vaultEarlyExit: { ...vaultEarlyExit, address: EXIT },
  },
};

const connect = () => {
  const chain = new ScriptedChain();
  chain.onSend = () => {
    chain.mine(hashOf('sent'));
    return hashOf('sent');
  };
  const walletClient = createWalletClient({
    account: OWNER,
    chain: sepolia,
    transport: custom({
      request: ({ method, params }) => chain.send(method, params),
    }),
  });
  const { signal } = new AbortController();
  const sapi = createSignerApi(config, {
    walletClient,
    publicClient: chain.client,
    signal,
  });
  return { chain, sapi };
};

it.each<[string, Abi, (sapi: SignerApi) => Promise<unknown>, unknown[]]>([
  [
    'takes a lock out by its place',
    lockedOGTempleAbi,
    (sapi) => sapi.legacy.unlockOgTemple({ index: 2 }, () => {}),
    [LOCKS, 'withdraw', 2n],
  ],
  [
    'unstakes OGTEMPLE',
    templeStakingAbi,
    (sapi) => sapi.legacy.unstakeOgTemple({ amount }, () => {}),
    [STAKING, 'unstake', ONE],
  ],
  [
    'leaves a vault',
    vaultEarlyWithdrawAbi,
    (sapi) => sapi.legacy.exitVault({ vault: OTHER, amount }, () => {}),
    [EXIT, 'withdraw', OTHER, ONE],
  ],
  [
    'claims a team payment',
    templeTeamPaymentsAbi,
    (sapi) => sapi.legacy.claimTeamPayment({ payments: OTHER }, () => {}),
    [OTHER, 'claim'],
  ],
  [
    'claims an epoch of a past auction',
    spiceAuctionAbi,
    (sapi) => sapi.pastAuctions.claim({ auction: OTHER, epoch: 4 }, () => {}),
    [OTHER, 'claim', 4n],
  ],
  [
    'supplies TEMPLE',
    templeLineOfCreditAbi,
    (sapi) => sapi.borrow.supply({ amount }, () => {}),
    [TLC, 'addCollateral', ONE, OWNER],
  ],
  [
    'withdraws TEMPLE',
    templeLineOfCreditAbi,
    (sapi) => sapi.borrow.withdraw({ amount }, () => {}),
    [TLC, 'removeCollateral', ONE, OWNER],
  ],
  [
    'borrows DAI',
    templeLineOfCreditAbi,
    (sapi) => sapi.borrow.borrow({ amount }, () => {}),
    [TLC, 'borrow', 1_000_000n, OWNER],
  ],
  [
    'repays DAI',
    templeLineOfCreditAbi,
    (sapi) => sapi.borrow.repay({ amount }, () => {}),
    [TLC, 'repay', 1_000_000n, OWNER],
  ],
])('%s', async (_, abi, act, call) => {
  const { chain, sapi } = connect();
  await act(sapi);
  const [{ to, data }] = chain.sent;
  const { functionName, args = [] } = decodeFunctionData({
    abi,
    data: data as Hex,
  });
  expect([to.toLowerCase(), functionName, ...args]).toEqual(call);
});

it('sends no OGTEMPLE or TEMPLE amount finer than a base unit', () => {
  const { chain, sapi } = connect();
  const tooFine = { amount: fromDecimal('1.0000000000000000001') };
  expect(() => sapi.legacy.unstakeOgTemple(tooFine, () => {})).toThrow(
    'at most 18 decimal places'
  );
  expect(() =>
    sapi.legacy.exitVault({ vault: OTHER, ...tooFine }, () => {})
  ).toThrow('at most 18 decimal places');
  expect(chain.sent).toEqual([]);
});
