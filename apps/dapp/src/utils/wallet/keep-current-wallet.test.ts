import {
  type CreateConnectorFn,
  createConfig,
  createStorage,
  custom,
  injected,
} from 'wagmi';
import { connect, getAccount, getConnections, reconnect } from 'wagmi/actions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Address } from 'viem';
import { mainnet } from 'viem/chains';
import { disconnectAll, keepCurrentWallet } from './keep-current-wallet';

const RABBY = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const METAMASK = '0x742d35Cc6634C0532925a3b844Bc454e4438f44e';
const OTHER_ACCOUNT = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
const SLOW = '0x1111111111111111111111111111111111111111';

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

type Listener = (value: unknown) => void;

// A browser wallet that has allowed the site before.
function scriptedWallet(id: string, address: Address) {
  const listeners = new Map<string, Set<Listener>>();
  let accounts: Address[] = [address];
  const wallet = {
    isOffline: false,
    // holds back its answers until it settles
    answers: Promise.resolve(),
    setAccounts(next: Address[]) {
      accounts = next;
      emit(next);
    },
  };
  const emit = (accounts: Address[]) =>
    [...(listeners.get('accountsChanged') ?? [])].forEach((f) => f(accounts));
  const provider = {
    on: (event: string, f: Listener) =>
      void listeners.set(event, (listeners.get(event) ?? new Set()).add(f)),
    removeListener: (event: string, f: Listener) =>
      void listeners.get(event)?.delete(f),
    request: async ({ method }: { method: string }) => {
      await wallet.answers;
      if (method === 'eth_chainId') return '0x1';
      // only some wallets say so
      if (method === 'wallet_revokePermissions' && id === 'metamask') emit([]);
      return /^eth_(requestA|a)ccounts$/.test(method) ? accounts : null;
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
  const slow = scriptedWallet('slow', SLOW);
  slow.setAccounts([]);
  const open = async () => {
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
      connectors: [rabby.connector(), metamask.connector(), slow.connector()],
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
  return { rabby, metamask, slow, open, load };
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
    const loading = async ({
      slowAccounts = [] as Address[],
      isFirstLoad = false,
      offline = undefined as 'metamask' | 'slow' | undefined,
    } = {}) => {
      const page = browser();
      if (offline) page[offline].isOffline = true;
      if (!isFirstLoad) await page.load();
      page.slow.setAccounts(slowAccounts);
      let answer = () => {};
      page.slow.answers = new Promise((resolve) => (answer = resolve));
      const { config, reconnected } = await page.open();
      await settle();
      expect(getAccount(config).status).toBe(
        isFirstLoad ? 'connecting' : 'reconnecting'
      );
      expect(getAccount(config).address).toBe(RABBY);
      expect(config.state.connections.size).toBe(2);
      const finish = async () => {
        answer();
        await reconnected;
        await settle();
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

    it('disconnects every wallet, and one that answers later', async () => {
      const { config, load, finish } = await loading({ slowAccounts: [SLOW] });
      await disconnectAll(config);
      await finish();
      expect(config.state.connections.size).toBe(0);
      expect(getAccount(config).status).toBe('disconnected');
      expect(getAccount(await load()).status).toBe('disconnected');
    });

    it('disconnects a late wallet when none was connected before', async () => {
      const { config, load, finish } = await loading({
        slowAccounts: [SLOW],
        isFirstLoad: true,
      });
      await disconnectAll(config);
      await finish();
      expect(config.state.connections.size).toBe(0);
      expect(getAccount(await load()).status).toBe('disconnected');
    });

    it('disconnects a wallet that answers during the disconnect', async () => {
      const { rabby, config, load, finish } = await loading({
        slowAccounts: [SLOW],
      });
      let revoke = () => {};
      rabby.answers = new Promise((resolve) => (revoke = resolve));
      const disconnected = disconnectAll(config);
      await finish();
      revoke();
      await disconnected;
      await settle();
      expect(config.state.connections.size).toBe(0);
      expect(getAccount(await load()).status).toBe('disconnected');
    });

    it('disconnects a late wallet when another fails to', async () => {
      const { config, finish } = await loading({
        slowAccounts: [SLOW],
        offline: 'metamask',
      });
      await expect(disconnectAll(config)).rejects.toThrow('offline');
      await finish();
      const slow = config.connectors.find(({ id }) => id === 'slow')!;
      expect(config.state.connections.has(slow.uid)).toBe(false);
      expect(await slow.isAuthorized()).toBe(false);

      // the one that failed doesn't take the place of the user's choice
      expect(getAccount(config).status).toBe('disconnected');
      await connect(config, {
        connector: config.connectors.find(({ id }) => id === 'rabby')!,
      });
      await settle();
      expect(getAccount(config).address).toBe(RABBY);
    });

    it('drops a late wallet that fails to disconnect', async () => {
      const { config, finish } = await loading({
        slowAccounts: [SLOW],
        offline: 'slow',
      });
      await disconnectAll(config);
      await finish();
      expect(config.state.connections.size).toBe(0);
      expect(getAccount(config).status).toBe('disconnected');
    });

    it('disconnects a late wallet while the user rejects another', async () => {
      const { metamask, config, load, finish } = await loading({
        slowAccounts: [SLOW],
      });
      await disconnectAll(config);
      let reject = () => {};
      metamask.answers = new Promise((_, no) => (reject = () => no('no')));
      const connected = connect(config, {
        connector: config.connectors.find(({ id }) => id === 'metamask')!,
      });
      await finish();
      reject();
      await expect(connected).rejects.toBe('no');
      metamask.answers = Promise.resolve();
      await settle();
      expect(config.state.connections.size).toBe(0);
      expect(getAccount(await load()).status).toBe('disconnected');
    });

    it('keeps a wallet the user connects after disconnecting', async () => {
      const { metamask, config, finish } = await loading({
        slowAccounts: [SLOW],
      });
      await disconnectAll(config);
      await connect(config, {
        connector: config.connectors.find(({ id }) => id === 'metamask')!,
      });
      await finish();
      expect(getAccount(config).address).toBe(METAMASK);
      metamask.setAccounts([OTHER_ACCOUNT]);
      await settle();
      expect(getAccount(config).address).toBe(OTHER_ACCOUNT);
    });
  });

  it('keeps a wallet the user connects during the disconnect', async () => {
    const { metamask, slow, load } = browser();
    const config = await load();
    let revoke = () => {};
    metamask.answers = new Promise((resolve) => (revoke = resolve));
    const disconnected = disconnectAll(config);
    await settle();
    slow.setAccounts([SLOW]);
    await connect(config, {
      connector: config.connectors.find(({ id }) => id === 'slow')!,
    });
    revoke();
    await disconnected;
    expect(getAccount(config).address).toBe(SLOW);
    expect(getAccount(await load()).address).toBe(SLOW);
  });

  describe('while one of three wallets is slow to disconnect', () => {
    const disconnecting = async () => {
      const { metamask, slow, load } = browser();
      slow.setAccounts([SLOW]);
      const config = await load();
      expect(getConnections(config)).toHaveLength(3);
      let revoke = () => {};
      metamask.answers = new Promise((resolve) => (revoke = resolve));
      const disconnected = disconnectAll(config);
      await settle();
      expect(getAccount(config).status).toBe('disconnected');
      const finish = async () => {
        revoke();
        await disconnected;
      };
      return { metamask, slow, config, load, finish };
    };

    it('keeps another if the user connects it again', async () => {
      const { config, load, finish } = await disconnecting();
      await connect(config, {
        connector: config.connectors.find(({ id }) => id === 'slow')!,
      });
      await finish();
      expect(getAccount(config).address).toBe(SLOW);
      expect(getAccount(await load()).address).toBe(SLOW);
    });

    it('keeps another if it locks and the user connects it again', async () => {
      const { slow, config, finish } = await disconnecting();
      slow.setAccounts([]);
      await settle();
      expect(getAccount(config).status).toBe('disconnected');
      slow.setAccounts([SLOW]);
      await connect(config, {
        connector: config.connectors.find(({ id }) => id === 'slow')!,
      });
      await finish();
      expect(getAccount(config).address).toBe(SLOW);
      slow.setAccounts([OTHER_ACCOUNT]);
      await settle();
      expect(getAccount(config).address).toBe(OTHER_ACCOUNT);
    });

    it('has disconnected the others if the page is loaded again', async () => {
      const { metamask, load } = await disconnecting();
      metamask.setAccounts([]);
      metamask.answers = Promise.resolve();
      expect(getAccount(await load()).status).toBe('disconnected');
    });
  });

  it('ignores a wallet that switches account as it disconnects', async () => {
    const { metamask, load } = browser();
    metamask.setAccounts([]);
    const config = await load();
    // wagmi listens to it in another way when it connects by itself
    metamask.setAccounts([METAMASK]);
    await settle();
    expect(getConnections(config)).toHaveLength(2);
    let revoke = () => {};
    metamask.answers = new Promise((resolve) => (revoke = resolve));
    const disconnected = disconnectAll(config);
    await settle();
    metamask.setAccounts([OTHER_ACCOUNT]);
    await settle();
    expect(getAccount(config).status).toBe('disconnected');
    revoke();
    await disconnected;
    expect(config.state.connections.size).toBe(0);
  });

  it('keeps the wallet the user connects after two disconnect', async () => {
    const { slow, load } = browser();
    slow.setAccounts([SLOW]);
    slow.isOffline = true;
    const config = await load();
    expect(getConnections(config)).toHaveLength(3);
    await expect(disconnectAll(config)).rejects.toThrow('offline');
    expect(getAccount(config).status).toBe('disconnected');
    await connect(config, {
      connector: config.connectors.find(({ id }) => id === 'rabby')!,
    });
    expect(getAccount(config).address).toBe(RABBY);
  });

  it('hears each wallet connect by itself after disconnectAll', async () => {
    for (const id of ['rabby', 'metamask'] as const) {
      const page = browser();
      const config = await page.load();
      await disconnectAll(config);
      const address = id === 'rabby' ? RABBY : METAMASK;
      page[id].setAccounts([address]);
      await settle();
      expect(getAccount(config).address).toBe(address);
      expect(getConnections(config)).toHaveLength(1);
    }
  });

  it('disconnects the others when one wallet fails to', async () => {
    const { rabby, load } = browser();
    rabby.isOffline = true;
    const config = await load();
    await expect(disconnectAll(config)).rejects.toThrow('offline');
    expect(config.state.connections.size).toBe(0);
    rabby.setAccounts([]);
    expect(getAccount(await load()).status).toBe('disconnected');
  });

  it('drops a wallet that fails to disconnect, until it connects', async () => {
    const { rabby, metamask, load } = browser();
    rabby.isOffline = true;
    const config = await load();
    let revoke = () => {};
    metamask.answers = new Promise((resolve) => (revoke = resolve));
    const disconnected = disconnectAll(config);
    disconnected.catch(() => {});
    await settle();
    // not metamask, which is still connected
    expect(getAccount(config).status).toBe('disconnected');
    revoke();
    await expect(disconnected).rejects.toThrow('offline');

    await connect(config, {
      connector: config.connectors.find(({ id }) => id === 'rabby')!,
    });
    rabby.setAccounts([OTHER_ACCOUNT]);
    await settle();
    expect(getAccount(config).address).toBe(OTHER_ACCOUNT);
  });

  it('keeps a wallet the user connects after a double click', async () => {
    const { rabby, metamask, load } = browser();
    const config = await load();
    let revoke = () => {};
    metamask.answers = new Promise((resolve) => (revoke = resolve));
    const both = [disconnectAll(config), disconnectAll(config)];
    await settle();
    await connect(config, {
      connector: config.connectors.find(({ id }) => id === 'rabby')!,
    });
    revoke();
    await Promise.all(both);
    expect(getAccount(config).address).toBe(RABBY);
    rabby.setAccounts([OTHER_ACCOUNT]);
    await settle();
    expect(getAccount(config).address).toBe(OTHER_ACCOUNT);
  });

  it('stays disconnected on the next load after disconnectAll', async () => {
    const { load } = browser();
    const config = await load();
    await disconnectAll(config);
    expect(getAccount(config).status).toBe('disconnected');
    expect(getAccount(await load()).status).toBe('disconnected');
  });
});
