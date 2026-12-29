import {
  type Address,
  createPublicClient,
  custom,
  type EIP1193Parameters,
  type Hex,
  hexToString,
  numberToHex,
} from 'viem';
import { mainnet, sepolia } from 'viem/chains';
import { expect, it } from 'vitest';
import { createConfig, createConnector, mock } from 'wagmi';
import { connect } from 'wagmi/actions';
import { buildSpiceBazaarTosMessage } from 'utils/spiceBazaarTos';
import { WalletChangedError } from 'utils/viem/errors';
import { createConnectSigner } from './connect-signer';

const OWNER: Address = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
const OTHER: Address = '0x00000000000000000000000000000000000000bb';
const TIMESTAMP = '2026-01-01T00:00:00.000Z';
const as = { account: OWNER, chainId: mainnet.id };

// A connected wallet whose account and network the test moves, and what it was
// asked to sign.
async function scriptedWallet() {
  const wallet = {
    accounts: [OWNER],
    chainId: mainnet.id as number,
    // runs once the wallet has its answer, before it gives it
    beforeAnswer: () => {},
  };
  const signed: string[] = [];
  const request = async ({ method, params }: EIP1193Parameters) => {
    switch (method) {
      case 'eth_requestAccounts':
        return wallet.accounts;
      case 'eth_accounts': {
        const { accounts } = wallet;
        wallet.beforeAnswer();
        return accounts;
      }
      case 'eth_chainId':
        return numberToHex(wallet.chainId);
      case 'personal_sign':
        signed.push(hexToString((params as [Hex])[0]));
        return '0x1234';
      default:
        throw new Error(`unscripted ${method}`);
    }
  };
  const noChain = custom({
    request: () => Promise.reject(new Error('a signer reads no chain')),
  });
  const config = createConfig({
    multiInjectedProviderDiscovery: false,
    storage: null,
    chains: [mainnet, sepolia],
    connectors: [
      createConnector((c) => ({
        ...mock({ accounts: [OWNER] })(c),
        getProvider: async () => ({ request }),
      })),
    ],
    transports: { [mainnet.id]: noChain, [sepolia.id]: noChain },
  });
  const client = createPublicClient({ chain: mainnet, transport: noChain });
  const [connector] = config.connectors;
  await connect(config, { connector });
  const controller = new AbortController();
  return {
    wallet,
    connector,
    signed,
    controller,
    makeSigner: () =>
      createConnectSigner(config, () => client)(as, controller.signal),
  };
}

it('signs the terms for the account it was made for', async () => {
  const { makeSigner, signed } = await scriptedWallet();
  const sapi = await makeSigner();
  expect(await sapi.terms.sign(TIMESTAMP)).toBe('0x1234');
  expect(signed).toEqual([buildSpiceBazaarTosMessage(OWNER, TIMESTAMP)]);
});

it('refuses a wallet on another account or network', async () => {
  const { makeSigner, wallet } = await scriptedWallet();
  wallet.accounts = [OTHER];
  await expect(makeSigner()).rejects.toThrow(WalletChangedError);
  wallet.accounts = [OWNER];
  wallet.chainId = sepolia.id;
  await expect(makeSigner()).rejects.toThrow('Switch your wallet to Ethereum.');
});

it.each([
  ['account', { accounts: [OTHER] }],
  // it still shares the first account, but no longer uses it
  ['account', { accounts: [OTHER, OWNER] }],
  ['account', { accounts: [] }],
  ['network', { chainId: sepolia.id }],
])('asks for nothing once the %s changed to %j', async (what, moved) => {
  const { makeSigner, signed, wallet } = await scriptedWallet();
  const sapi = await makeSigner();
  Object.assign(wallet, moved);
  await expect(sapi.terms.sign(TIMESTAMP)).rejects.toThrow(`${what} changed`);
  expect(signed).toEqual([]);
});

it('asks for nothing when the wallet moves while it is read', async () => {
  const { makeSigner, signed, wallet, connector } = await scriptedWallet();
  const sapi = await makeSigner();
  const listeners = connector.emitter.listenerCount('change');
  wallet.beforeAnswer = () => connector.onAccountsChanged([OTHER]);
  await expect(sapi.terms.sign(TIMESTAMP)).rejects.toThrow('account changed');
  wallet.beforeAnswer = () => connector.onChainChanged(numberToHex(sepolia.id));
  await expect(sapi.terms.sign(TIMESTAMP)).rejects.toThrow('network changed');
  expect(signed).toEqual([]);
  expect(connector.emitter.listenerCount('change')).toBe(listeners);
});

it('asks for nothing once the user cancelled', async () => {
  const { makeSigner, signed, wallet, controller } = await scriptedWallet();
  const sapi = await makeSigner();
  wallet.beforeAnswer = () => controller.abort();
  await expect(sapi.terms.sign(TIMESTAMP)).rejects.toThrow('aborted');
  expect(signed).toEqual([]);
});
