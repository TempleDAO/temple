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
import { lockedOGTempleAbi } from 'constants/abis/LockedOGTemple';
import { spiceAuctionAbi } from 'constants/abis/SpiceAuction';
import { templeStakingAbi } from 'constants/abis/TempleStaking';
import { templeTeamPaymentsAbi } from 'constants/abis/TempleTeamPayments';
import { vaultEarlyWithdrawAbi } from 'constants/abis/VaultEarlyWithdraw';
import { getAppConfig } from 'constants/config';
import { fromDecimal } from 'utils/amount';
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
const config = {
  ...app,
  contracts: {
    ...app.contracts,
    lockedOgTemple: { ...lockedOgTemple, address: LOCKS },
    templeStaking: { ...templeStaking, address: STAKING },
    vaultEarlyExit: { ...vaultEarlyExit, address: EXIT },
  },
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
])('%s', async (_, abi, act, call) => {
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
  await act(
    createSignerApi(config, {
      walletClient,
      publicClient: chain.client,
      signal,
    })
  );
  const [{ to, data }] = chain.sent;
  const { functionName, args = [] } = decodeFunctionData({
    abi,
    data: data as Hex,
  });
  expect([to.toLowerCase(), functionName, ...args]).toEqual(call);
});
