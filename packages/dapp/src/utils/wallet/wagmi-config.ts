import { connectorsForWallets, type Wallet } from '@rainbow-me/rainbowkit';
import {
  coinbaseWallet,
  metaMaskWallet,
  rabbyWallet,
  safeWallet,
  walletConnectWallet,
} from '@rainbow-me/rainbowkit/wallets';
import {
  createConfig,
  createConnector,
  type CreateConnectorFn,
  http,
} from 'wagmi';
import { safe } from 'wagmi/connectors';
import { getAppConfig } from 'constants/config';
import { VIEW_AS, viewAsConnector } from './view-as';

const WC_PROJECT_ID = 'b7ff3533ae86dc9fd727429a32572d08';

// RainbowKit's own Safe entry gives the Safe app 10 ms to answer, and lets any
// site that frames the dapp answer as one.
const safeAppWallet = (): Wallet => ({
  ...safeWallet(),
  createConnector: (walletDetails) =>
    createConnector((config) => ({
      ...safe({
        allowedDomains: [
          /^https:\/\/app\.safe\.global$/,
          /^https:\/\/safe\.global$/,
          /^https:\/\/.*\.blockscout\.com$/,
          /^https:\/\/pilot\.gnosisguild\.org$/,
        ],
        unstable_getInfoTimeout: 200,
      })(config),
      ...walletDetails,
    })),
});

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
  // that cannot: install prompts, mobile links, and Safe, which has no
  // window.ethereum when it opens the dapp inside its own app.
  connectors: VIEW_AS
    ? [viewAsConnector(VIEW_AS)]
    : connectorsForWallets(
        [
          {
            groupName: 'Wallets',
            wallets: [
              // The picker hides it outside the Safe app.
              safeAppWallet,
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
  transports: Object.fromEntries(chains.map((c) => [c.id, http(c.rpcUrl)])),
});
