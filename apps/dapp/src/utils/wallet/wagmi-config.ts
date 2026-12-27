import { connectorsForWallets, type Wallet } from '@rainbow-me/rainbowkit';
import {
  coinbaseWallet,
  metaMaskWallet,
  rabbyWallet,
  safeWallet,
  walletConnectWallet,
} from '@rainbow-me/rainbowkit/wallets';
import { createConfig, createConnector, http } from 'wagmi';
import { safe } from 'wagmi/connectors';
import { getAppConfig } from 'constants/config';
import { keepCurrentWallet } from './keep-current-wallet';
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

const { chains } = getAppConfig();

// wagmi types chains as a non-empty tuple, so the head is split from the tail.
const [firstChain, ...otherChains] = chains.map((c) => c.viemChain);

export const wagmiConfig = createConfig({
  // A wallet authorized in an earlier session would otherwise reconnect
  // ahead of the view-as wallet.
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
              // First, so that inside the Safe app it reconnects ahead of the
              // owner's own wallet. The picker hides it everywhere else.
              safeAppWallet,
              rabbyWallet,
              metaMaskWallet,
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
      ),
  transports: Object.fromEntries(chains.map((c) => [c.id, http(c.rpcUrl)])),
});

keepCurrentWallet(wagmiConfig);
