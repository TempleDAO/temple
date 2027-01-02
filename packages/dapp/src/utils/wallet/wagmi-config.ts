import { connectorsForWallets } from '@rainbow-me/rainbowkit';
import {
  coinbaseWallet,
  metaMaskWallet,
  rabbyWallet,
  walletConnectWallet,
} from '@rainbow-me/rainbowkit/wallets';
import { createConfig, type CreateConnectorFn } from 'wagmi';
import { getAppConfig } from 'constants/config';
import { rpcTransport } from 'utils/viem/transport';
import { VIEW_AS, viewAsConnector } from './view-as';

const WC_PROJECT_ID = 'b7ff3533ae86dc9fd727429a32572d08';

// Which extension loads first decides whether MetaMask's connects through this
// entry or the one it announces (EIP-6963), so both get the announced id. With a
// QR code this entry is WalletConnect, not the extension.
const metaMask: typeof metaMaskWallet = (options) => {
  const wallet = metaMaskWallet(options);
  return wallet.qrCode ? wallet : { ...wallet, id: 'io.metamask' };
};

// RainbowKit connects a copy of each connector under the wallet's own id, such as
// coinbase, which wagmi then saves as the last one used. The connector itself is
// coinbaseWalletSDK, so a page load wouldn't find it. This gives both the same id.
const withWalletId =
  (create: CreateConnectorFn): CreateConnectorFn =>
  (config) => {
    const connector: ReturnType<CreateConnectorFn> & {
      rkDetails?: { id: string };
    } = create(config);
    return { ...connector, id: connector.rkDetails?.id ?? connector.id };
  };

const { chains } = getAppConfig();

// wagmi types chains as a non-empty tuple, so the head is split from the tail.
const [firstChain, ...otherChains] = chains.map((c) => c.viemChain);

export const wagmiConfig = createConfig({
  // With view-as on, no browser wallet can be picked or connect by itself.
  multiInjectedProviderDiscovery: VIEW_AS === undefined,
  chains: [firstChain, ...otherChains],
  // Browser wallets announce themselves (EIP-6963). The named ones add what
  // that cannot: install prompts and mobile links. A Safe connects through
  // WalletConnect.
  connectors: VIEW_AS
    ? [viewAsConnector(VIEW_AS)]
    : connectorsForWallets(
        [
          {
            groupName: 'Wallets',
            wallets: [
              rabbyWallet,
              metaMask,
              coinbaseWallet,
              walletConnectWallet,
            ],
          },
        ],
        {
          appName: 'Temple DAO',
          appDescription:
            'A wrapped treasury token with steady price growth in all conditions.',
          appUrl: 'https://templedao.link',
          appIcon: 'https://templedao.link/temple.png',
          projectId: WC_PROJECT_ID,
        }
      ).map(withWalletId),
  // Not ranked: wagmi and its connectors build a transport more than once, and
  // each ranked one would ping for as long as the page is open.
  transports: Object.fromEntries(chains.map((c) => [c.id, rpcTransport(c)])),
});
