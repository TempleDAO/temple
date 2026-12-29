import { ethers } from 'ethers';
import { createConfig, custom } from 'wagmi';
import { connect, disconnect, getAccount, switchChain } from 'wagmi/actions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EIP1193Provider } from 'viem';
import { mainnet, sepolia } from 'viem/chains';
import { viewAsAddress, viewAsConnector } from './view-as';

const ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const OTHER = '0x742d35Cc6634C0532925a3b844Bc454e4438f44e';

function stubPage(search: string, stored: Record<string, string> = {}) {
  const store = new Map(Object.entries(stored));
  const location = {
    search,
    href: `https://templedao.link/dapp/borrow${search}`,
    reload: vi.fn(),
  };
  const history = { state: null, replaceState: vi.fn() };
  vi.stubGlobal('window', { location, history });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  return { store, location, history };
}

afterEach(() => vi.unstubAllGlobals());

describe('viewAsAddress', () => {
  it('is off by default', () => {
    stubPage('');
    expect(viewAsAddress()).toBeUndefined();
  });

  it('reads the URL, and keeps the address for later pages', () => {
    const { store } = stubPage(`?view_as=${ADDRESS.toLowerCase()}`);
    expect(viewAsAddress()).toBe(ADDRESS);
    stubPage('', Object.fromEntries(store));
    expect(viewAsAddress()).toBe(ADDRESS);
  });

  it('is turned off by 0', () => {
    const { store } = stubPage('?view_as=0', { view_as: ADDRESS });
    expect(viewAsAddress()).toBeUndefined();
    expect(store.size).toBe(0);
  });

  it('ignores a typo', () => {
    stubPage('?view_as=0x123', { view_as: ADDRESS });
    expect(viewAsAddress()).toBe(ADDRESS);
  });

  it('is off without local storage', () => {
    stubPage(`?view_as=${OTHER}`);
    vi.stubGlobal('localStorage', undefined);
    expect(viewAsAddress()).toBeUndefined();
  });
});

describe('viewAsConnector', () => {
  async function setup() {
    const rpc = vi.fn(async (chainId: number, method: string) => {
      return `${chainId} ${method}`;
    });
    const transport = (chainId: number) =>
      custom({
        request: ({ method }: { method: string }) => rpc(chainId, method),
      });
    const config = createConfig({
      chains: [sepolia, mainnet],
      connectors: [viewAsConnector(ADDRESS)],
      transports: {
        [sepolia.id]: transport(sepolia.id),
        [mainnet.id]: transport(mainnet.id),
      },
      storage: null,
      multiInjectedProviderDiscovery: false,
    });
    const [connector] = config.connectors;
    await connect(config, { connector });
    const provider = (await connector.getProvider()) as EIP1193Provider;
    const request = (method: string) =>
      provider.request({ method, params: [] } as never) as Promise<unknown>;
    return { config, provider, request, rpc };
  }

  it('connects as the address', async () => {
    const { config, request } = await setup();
    expect(getAccount(config)).toMatchObject({
      status: 'connected',
      address: ADDRESS,
      chainId: sepolia.id,
    });
    expect(await request('eth_accounts')).toEqual([ADDRESS]);
  });

  it.each([
    'personal_sign',
    'eth_sign',
    'eth_signTypedData_v4',
    'eth_signTransaction',
    'eth_sendTransaction',
    'eth_sendRawTransaction',
    'wallet_sendCalls',
    'wallet_grantPermissions',
  ])('refuses %s', async (method) => {
    const { request, rpc } = await setup();
    await expect(request(method)).rejects.toThrow(/read-only|not supported/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('gives ethers code a signer that cannot send', async () => {
    const { provider } = await setup();
    const signer = new ethers.providers.Web3Provider(
      provider as ethers.providers.ExternalProvider,
      'any'
    ).getSigner(ADDRESS);
    expect(await signer.getChainId()).toBe(sepolia.id);
    await expect(signer.signMessage('hello')).rejects.toThrow();
    await expect(
      signer.sendTransaction({ to: OTHER, gasLimit: 21_000 })
    ).rejects.toThrow();
  });

  it('reads from the chain it is on', async () => {
    const { config, request } = await setup();
    expect(await request('eth_call')).toBe(`${sepolia.id} eth_call`);
    await switchChain(config, { chainId: mainnet.id });
    expect(getAccount(config).chainId).toBe(mainnet.id);
    expect(await request('eth_chainId')).toBe('0x1');
    expect(await request('eth_call')).toBe(`${mainnet.id} eth_call`);
  });

  it('turns itself off when disconnected', async () => {
    const { config } = await setup();
    const { store, location, history } = stubPage(`?view_as=${ADDRESS}&a=1`, {
      view_as: ADDRESS,
    });
    await disconnect(config);
    expect(store.size).toBe(0);
    expect(String(history.replaceState.mock.calls[0][2])).toBe(
      'https://templedao.link/dapp/borrow?a=1'
    );
    expect(location.reload).toHaveBeenCalled();
  });
});
