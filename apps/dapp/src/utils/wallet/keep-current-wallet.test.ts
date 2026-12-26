import {
  type CreateConnectorFn,
  createConfig,
  createStorage,
  custom,
  injected,
} from 'wagmi';
import { getAccount, getConnections, reconnect } from 'wagmi/actions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Address } from 'viem';
import { mainnet } from 'viem/chains';
import { disconnectAll, keepCurrentWallet } from './keep-current-wallet';

const RABBY = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const METAMASK = '0x742d35Cc6634C0532925a3b844Bc454e4438f44e';
const OTHER_ACCOUNT = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

type Listener = (value: unknown) => void;

// A browser wallet that has allowed the site before.
function scriptedWallet(id: string, address: Address) {
  const listeners = new Map<string, Set<Listener>>();
  let accounts: Address[] = [address];
  const wallet = {
    isOffline: false,
    setAccounts(next: Address[]) {
      accounts = next;
      [...(listeners.get('accountsChanged') ?? [])].forEach((f) => f(next));
    },
  };
  const provider = {
    on: (event: string, f: Listener) =>
      void listeners.set(event, (listeners.get(event) ?? new Set()).add(f)),
    removeListener: (event: string, f: Listener) =>
      void listeners.get(event)?.delete(f),
    request: async ({ method }: { method: string }) => {
      if (method === 'eth_chainId') return '0x1';
      return method === 'eth_accounts' ? accounts : null;
    },
  };
  // A new one for each page load, since it keeps its listeners.
  const connector = (): CreateConnectorFn => (config) => {
    const real = injected({
      target: { id, name: id, provider: provider as never },
    })(config);
    if (!wallet.isOffline) return real;
    return { ...real, disconnect: () => Promise.reject(new Error('offline')) };
  };
  return Object.assign(wallet, { connector });
}

// The dapp's page, opened again with the same storage on each load().
function browser() {
  const stored = new Map<string, string>();
  const rabby = scriptedWallet('rabby', RABBY);
  const metamask = scriptedWallet('metamask', METAMASK);
  const open = async (slowWallet?: Promise<void>) => {
    const config = createConfig({
      chains: [mainnet],
      multiInjectedProviderDiscovery: false,
      storage: createStorage({
        storage: {
          getItem: (k) => stored.get(k) ?? null,
          setItem: (k, v) => void stored.set(k, v),
          removeItem: (k) => void stored.delete(k),
        },
      }),
      connectors: [
        rabby.connector(),
        metamask.connector(),
        injected({
          target: {
            id: 'slow',
            name: 'slow',
            provider: {
              request: async () => {
                await slowWallet;
                return [];
              },
            } as never,
          },
        }),
      ],
      transports: { [mainnet.id]: custom({ request: async () => null }) },
    });
    keepCurrentWallet(config);
    // wagmi reads its storage asynchronously
    await settle();
    return { config, reconnected: reconnect(config) };
  };
  const load = async () => {
    const { config, reconnected } = await open();
    await reconnected;
    return config;
  };
  return { rabby, metamask, open, load };
}

describe('keepCurrentWallet', () => {
  // wagmi's browser wallets need a window
  beforeEach(() => vi.stubGlobal('window', {}));
  afterEach(() => vi.unstubAllGlobals());

  it('does not move to a second wallet when the current one locks', async () => {
    const { rabby, load } = browser();
    const config = await load();
    expect(getConnections(config)).toHaveLength(2);
    rabby.setAccounts([]);
    await settle();
    expect(getAccount(config).status).toBe('disconnected');

    rabby.setAccounts([RABBY]);
    await settle();
    expect(getAccount(config).address).toBe(RABBY);
  });

  it('does not move to a second wallet that is unlocked', async () => {
    const { rabby, metamask, load } = browser();
    metamask.setAccounts([]);
    const config = await load();
    metamask.setAccounts([METAMASK]);
    await settle();
    expect(getAccount(config).address).toBe(RABBY);

    rabby.setAccounts([OTHER_ACCOUNT]);
    await settle();
    expect(getAccount(config).address).toBe(OTHER_ACCOUNT);
  });

  describe('while a page load is still reconnecting', () => {
    // rabby and metamask are back, and a third wallet hasn't answered yet
    const loading = async () => {
      const page = browser();
      await page.load();
      let answer = () => {};
      const waiting = new Promise<void>((resolve) => (answer = resolve));
      const { config, reconnected } = await page.open(waiting);
      await settle();
      expect(getAccount(config).status).toBe('reconnecting');
      expect(getAccount(config).address).toBe(RABBY);
      expect(config.state.connections.size).toBe(2);
      const finish = async () => {
        answer();
        await reconnected;
      };
      return { ...page, config, finish };
    };

    it('does not move to a second wallet when the current one locks', async () => {
      const { rabby, config, finish } = await loading();
      rabby.setAccounts([]);
      await settle();
      await finish();
      expect(getAccount(config).status).toBe('disconnected');
    });

    it('disconnects every wallet connected so far', async () => {
      const { config, load, finish } = await loading();
      await disconnectAll(config);
      await finish();
      expect(getAccount(config).status).toBe('disconnected');
      expect(getAccount(await load()).status).toBe('disconnected');
    });
  });

  it('disconnects the others when one wallet fails to', async () => {
    const { rabby, load } = browser();
    rabby.isOffline = true;
    const config = await load();
    await disconnectAll(config);
    rabby.setAccounts([]);
    expect(getAccount(await load()).status).toBe('disconnected');
  });

  it('stays disconnected on the next load after disconnectAll', async () => {
    const { load } = browser();
    const config = await load();
    await disconnectAll(config);
    expect(getAccount(config).status).toBe('disconnected');
    expect(getAccount(await load()).status).toBe('disconnected');
  });
});
