import {
  type Address,
  type Chain,
  type EIP1193RequestFn,
  getAddress,
  isAddress,
  MethodNotSupportedRpcError,
  numberToHex,
  SwitchChainError,
} from 'viem';
import {
  ChainNotConfiguredError,
  createConnector,
  type CreateConnectorFn,
  mock,
} from 'wagmi';

// `?view_as=0x…` connects a read-only wallet with that address, so anyone can
// check what an account sees without its keys. `?view_as=0` turns it off.
const VIEW_AS_KEY = 'view_as';

// Kept in local storage so it survives page loads and navigation. Read once
// at boot, because the wagmi config is built at module load.
export function viewAsAddress(): Address | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const param = new URLSearchParams(window.location.search).get(VIEW_AS_KEY);
    // Only an address or 0 writes to storage; any other value is a typo and
    // leaves the stored address alone.
    if (param !== null && isAddress(param)) {
      localStorage.setItem(VIEW_AS_KEY, getAddress(param));
    }
    if (param === '0') localStorage.removeItem(VIEW_AS_KEY);
    const stored = localStorage.getItem(VIEW_AS_KEY);
    return stored !== null && isAddress(stored)
      ? getAddress(stored)
      : undefined;
  } catch {
    // Without local storage, view-as stays off.
    return undefined;
  }
}

export function viewAsConnector(address: Address): CreateConnectorFn {
  const base = mock({ accounts: [address] });
  return createConnector((config) => {
    let chain: Chain = config.chains[0];
    const requestFns = new Map<number, EIP1193RequestFn>();

    // One transport per chain, built on first use.
    function requestFn(): EIP1193RequestFn {
      let fn = requestFns.get(chain.id);
      if (!fn) {
        const transport = config.transports?.[chain.id];
        if (!transport) throw new ChainNotConfiguredError();
        fn = transport({ chain }).request as EIP1193RequestFn;
        requestFns.set(chain.id, fn);
      }
      return fn;
    }

    async function request({
      method,
      params,
    }: {
      method: string;
      params?: unknown;
    }): Promise<unknown> {
      if (method === 'eth_chainId') return numberToHex(chain.id);
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') {
        return [address];
      }
      // A pattern, not a list of methods: viem's EIP-1193 schema keeps adding
      // signs and sends. On a viem upgrade, look for a method that signs or
      // sends without "sign", "send" or "wallet_" in its name.
      if (/sign|send|^wallet_/i.test(method)) {
        throw new MethodNotSupportedRpcError(
          new Error(`View-as wallet ${address} is read-only.`),
          { method }
        );
      }
      return requestFn()({ method, params } as never);
    }

    // The CoW widget subscribes to provider events. This wallet sends none.
    const provider = { request, on() {}, removeListener() {} };

    return {
      ...base(config),
      id: 'viewAs',
      name: `View as ${address}`,
      // mock's own provider posts each method it does not answer, unsigned
      // sends included, to the chain's public RPC (rpcUrls.default).
      async getProvider() {
        return provider;
      },
      async isAuthorized() {
        return true;
      },
      // The wagmi config is built once at load, so leaving view-as reloads,
      // without the URL param that would set it again.
      async disconnect() {
        try {
          localStorage.removeItem(VIEW_AS_KEY);
        } catch {
          // Without local storage, view-as is already off.
        }
        const url = new URL(window.location.href);
        url.searchParams.delete(VIEW_AS_KEY);
        window.history.replaceState(window.history.state, '', url);
        window.location.reload();
      },
      async switchChain({ chainId }) {
        const found = config.chains.find((c) => c.id === chainId);
        if (!found) throw new SwitchChainError(new ChainNotConfiguredError());
        chain = found;
        config.emitter.emit('change', { chainId });
        return found;
      },
    };
  });
}

export const VIEW_AS = viewAsAddress();
