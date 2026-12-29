import type { connectorsForWallets } from '@rainbow-me/rainbowkit';
import type { Connector } from 'wagmi';
import { connect, getAccount, getConnections } from 'wagmi/actions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reconnectLastWallet } from './reconnect-last-wallet';

const ACCOUNT = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const PHONE = '0x1111111111111111111111111111111111111111';
const VIEWED = '0x742d35Cc6634C0532925a3b844Bc454e4438f44e';

type WalletGroup = Parameters<typeof connectorsForWallets>[0][number];
type CreateWallet = WalletGroup['wallets'][number];

type Listener = (event: unknown) => void;

type Extension = { name: string; rdns: string; flag: string };
// MetaMask's SDK looks for this name.
const METAMASK = { name: 'MetaMask', rdns: 'io.metamask', flag: 'isMetaMask' };
const RABBY = { name: 'Rabby', rdns: 'io.rabby', flag: 'isRabby' };
const OTHER = { name: 'Other', rdns: 'com.example.wallet', flag: 'isOther' };

const provider = (flag: string) => {
  const state = { isLocked: false };
  return Object.assign(state, {
    [flag]: true,
    on: () => {},
    removeListener: () => {},
    request: async ({ method }: { method: string }) => {
      if (method === 'eth_chainId') return '0x1';
      if (!/^eth_(requestA|a)ccounts$/.test(method)) return null;
      return state.isLocked ? [] : [ACCOUNT];
    },
  });
};

const walletConnectProvider = {
  chainId: 1,
  session: {},
  accounts: [PHONE],
  events: { setMaxListeners: () => {} },
  on: () => {},
  removeListener: () => {},
  connect: async () => {},
  disconnect: async () => {},
  enable: async () => [PHONE],
};

// The real wallets, but WalletConnect's own provider needs its servers.
vi.mock('@rainbow-me/rainbowkit/wallets', async (importOriginal) => {
  const wallets = await importOriginal<Record<string, CreateWallet>>();
  const offline =
    (createWallet: CreateWallet): CreateWallet =>
    (options) => {
      const wallet = createWallet(options);
      return {
        ...wallet,
        createConnector: (details) => (config) => {
          const connector = wallet.createConnector(details)(config);
          if (connector.type !== 'walletConnect') return connector;
          const getProvider = async () => walletConnectProvider as never;
          return { ...connector, getProvider };
        },
      };
    };
  return Object.fromEntries(
    Object.entries(wallets).map(([name, wallet]) => [name, offline(wallet)])
  );
});

// A browser with these extensions, which opens the dapp on each load().
// The first extension takes window.ethereum.
function browser(extensions: Extension[] = [], search = '') {
  const stored = new Map<string, string>();
  const storage = {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
    removeItem: (k: string) => void stored.delete(k),
  };
  const wallets = extensions.map(({ name, rdns, flag }) => ({
    info: { uuid: crypto.randomUUID(), name, icon: 'data:,', rdns },
    provider: provider(flag),
  }));
  const announce: Listener[] = [];
  const load = async (first = wallets[0], isLate = false) => {
    vi.stubGlobal('localStorage', storage);
    const page = {
      parent: {},
      localStorage: storage,
      ethereum: first?.provider,
      location: { search, origin: 'http://localhost', href: '' },
      addEventListener: (type: string, listener: Listener) => {
        if (type !== 'eip6963:announceProvider') return;
        announce.push(listener);
        if (isLate) return;
        for (const detail of wallets) listener({ detail });
      },
      removeEventListener: () => {},
      dispatchEvent: () => true,
    };
    page.parent = page;
    vi.stubGlobal('window', page);
    vi.resetModules();
    const { wagmiConfig } = await import('./wagmi-config');
    if (isLate) {
      for (const listener of announce)
        for (const detail of wallets) listener({ detail });
    }
    await reconnectLastWallet(wagmiConfig);
    return wagmiConfig;
  };
  return { load, storage, wallets };
}

// WalletConnect has a session with a phone throughout.
const account = (id: string) =>
  ['walletConnect', 'metaMask'].includes(id) ? PHONE : ACCOUNT;

// As RainbowKit's picker connects one.
async function pick(
  config: Awaited<ReturnType<ReturnType<typeof browser>['load']>>,
  id: string
) {
  const wallets = config.connectors.map(
    (connector: Connector & { rkDetails?: object }) => ({
      ...connector,
      ...connector.rkDetails,
    })
  );
  const connector = wallets.findLast((wallet) => wallet.id === id)!;
  await connector.getChainId();
  await connect(config, { connector });
  return connector;
}

describe('the wallets', () => {
  beforeEach(() => {
    // Coinbase's SDK fetches the page.
    vi.stubGlobal('fetch', async () => new Response());
    vi.stubGlobal('coinbaseWalletExtension', provider('isCoinbaseWallet'));
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['MetaMask', 'io.metamask', [METAMASK]],
    ['MetaMask by QR code', 'metaMask', []],
    ['Rabby', RABBY.rdns, [RABBY]],
    ['Coinbase', 'coinbase', []],
    ['WalletConnect', 'walletConnect', []],
    ['one that announces itself', OTHER.rdns, [OTHER]],
  ])('%s is back after a reload', async (_, id, extensions) => {
    const { load } = browser(extensions);
    await pick(await load(), id);
    const config = await load();
    expect(getAccount(config).address).toBe(account(id));
    expect(getAccount(config).connector?.id).toBe(id);
    expect(getConnections(config)).toHaveLength(1);
  });

  it.each([
    ['MetaMask', 'Rabby', 0, 1],
    ['Rabby', 'MetaMask', 1, 0],
  ])(
    'MetaMask is back when %s loads first, then %s',
    async (_first, _then, first, then) => {
      const { load, wallets } = browser([METAMASK, RABBY]);
      await pick(await load(wallets[first]), 'io.metamask');
      const config = await load(wallets[then]);
      expect(getAccount(config).address).toBe(ACCOUNT);
      expect(getAccount(config).connector?.id).toBe('io.metamask');
    }
  );

  it('include one that announces itself late', async () => {
    const { load, wallets } = browser([METAMASK, RABBY]);
    const config = await load(wallets[1], true);
    await pick(config, 'io.metamask');
    expect(getAccount(config).address).toBe(ACCOUNT);
  });

  it('stay disconnected if the last one is locked and another is not', async () => {
    const { load, wallets } = browser([RABBY, METAMASK]);
    await pick(await load(), RABBY.rdns);
    wallets[0].provider.isLocked = true;
    const config = await load();
    expect(getAccount(config).status).toBe('disconnected');
    expect(getConnections(config)).toHaveLength(0);
  });

  it('stay disconnected if none was ever connected', async () => {
    const config = await browser([RABBY, METAMASK]).load();
    expect(getAccount(config).status).toBe('disconnected');
  });

  it('can be picked after a rejected prompt when the last one is gone', async () => {
    const { load, wallets } = browser([OTHER, RABBY]);
    await pick(await load(), OTHER.rdns);
    wallets.shift();
    const config = await load(wallets[0]);
    const { provider: rabby } = wallets[0];
    const { request } = rabby;
    rabby.request = async ({ method }) => {
      if (
        method.startsWith('wallet_request') ||
        method.startsWith('eth_request')
      )
        throw new Error('rejected');
      return request({ method });
    };
    await expect(pick(config, RABBY.rdns)).rejects.toThrow('rejected');
    // RainbowKit opens the picker only while disconnected.
    expect(getAccount(config).status).toBe('disconnected');
  });

  it('are only the view-as one with view-as on', async () => {
    const page = browser([RABBY], `?view_as=${VIEWED}`);
    page.storage.setItem('wagmi.recentConnectorId', '"io.rabby"');
    const config = await page.load();
    expect(config.connectors).toHaveLength(1);
    expect(getAccount(config).address).toBe(VIEWED);
  });

  it('put the Safe ahead of the last one inside the Safe app', async () => {
    const { load } = browser([RABBY]);
    await pick(await load(), RABBY.rdns);
    const config = await load();
    const safe = config.connectors.find(({ id }) => id === 'safe')!;
    // Its own asks the Safe app that frames the page.
    safe.getProvider = async () => provider('isSafe');
    safe.getAccounts = async () => [VIEWED];
    Object.assign(window, { parent: {} });
    await reconnectLastWallet(config);
    expect(getAccount(config).address).toBe(VIEWED);
    expect(getConnections(config)).toHaveLength(1);
  });

  it('stay disconnected in the Safe app if the Safe does not answer', async () => {
    const { load } = browser([RABBY]);
    await pick(await load(), RABBY.rdns);
    const config = await load();
    Object.assign(window, { parent: { postMessage: () => {} } });
    await reconnectLastWallet(config);
    expect(getAccount(config).status).toBe('disconnected');
  });
});
