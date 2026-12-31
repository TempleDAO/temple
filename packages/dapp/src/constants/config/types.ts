import type { Chain as ViemChain } from 'viem';
import type { Token } from 'utils/token';

export type ChainId = number;
export type ContractAddress = string;

export type Rpc = {
  url: string;
  // the most requests it takes in one JSON-RPC batch, if it has a low limit
  maxBatch?: number;
};

export type Chain = {
  id: number;
  viemChain: ViemChain;
  // Public endpoints, so none may carry a key. The first is preferred until they
  // are ranked, and is the one a WalletConnect wallet reads from.
  rpcs: [Rpc, ...Rpc[]];
  // the chain's name in Safe's service and app links: eth:0x1234…
  safeShortName: string;
  explorer: {
    contractUrl: (address: string) => string;
    transactionUrl: (hash: string) => string;
  };
};

export type TokenConfig = {
  chainId: ChainId;
  name: string;
  address: ContractAddress;
  decimals: number;
  symbol: string;
};

export type SpiceAuctionConfig = {
  chainId: ChainId;
  auctionToken: Token;
  contractConfig: ContractConfig;
  subgraphUrl: string;
};

// Temple Granary: FixedPriceAuction (cloned by FixedPriceAuctionFactory) and
// WishingWell. A zero address means not deployed on this chain yet.
export type GranaryConfig = {
  chainId: ChainId;
  factory: ContractConfig;
  wishingWell: ContractConfig;
  complianceCheck: ContractConfig;
  // Tokens the wish screen offers. Which give → get pairs it accepts is the
  // WISH_PAIRS list in Granary/screens/Wish.tsx.
  wishTokens: Token[];
  // the Granary indexer (the Spice Bazaar subgraph, v0.6.1+); empty = none yet
  subgraphUrl: string;
};

export type AppConfig = {
  chains: Chain[];
  // The chain for explorer links and the trade widget.
  // Contracts and auctions name their own.
  defaultChain: Chain;
  // The Granary shows only auctions whose tokens are in here or in granary.wishTokens.
  tokens: {
    templeToken: Token;
    ogTempleToken: Token;
    fraxToken: Token;
    usdcToken: Token;
    usdtToken: Token;
    daiToken: Token;
    usdsToken: Token;
    wethToken: Token;
    ohmToken: Token;
    templeGoldToken: Token;
  };
  // An empty address means not deployed on this chain.
  contracts: {
    templeGoldStaking: ContractConfig;
    daiGoldAuction: ContractConfig;
    templeGold: ContractConfig;
    tlc: ContractConfig;
    trv: ContractConfig;
    daiCircuitBreaker: ContractConfig;
    templeCircuitBreaker: ContractConfig;
    lockedOgTemple: ContractConfig;
    templeStaking: ContractConfig;
    vaultEarlyExit: ContractConfig;
  };
  // Treasury strategies, by address only: the dapp never calls them.
  strategies: {
    dsrBaseStrategy: ContractAddress;
    ramosStrategy: ContractAddress;
    templeStrategy: ContractAddress;
    tlcStrategy: ContractAddress;
    temploMayorGnosisStrategy: ContractAddress;
    fohmoGnosisStrategy: ContractAddress;
    daiSkyFarmBaseStrategy: ContractAddress;
    cosechaSegundaStrategy: ContractAddress;
  };
  teamPayments?: { name: string; address: ContractAddress }[];
  subgraphs: {
    protocolMetrics: string;
    templeV2: string;
    // A subset of templeV2, plus balances held outside the v2 contracts. Those
    // are volatile, so they have their own subgraph.
    templeV2Balances: string;
    // For gold auction history. Each spice auction, and the Granary, names its
    // own.
    spiceBazaar: string;
  };
  tradeTokenListUrl: string;
  spiceBazaar: {
    spiceAuctions: SpiceAuctionConfig[];
  };
  granary: GranaryConfig;
  // Undefined turns analytics off.
  posthog: { token: string; api_host: string } | undefined;
};

export type ContractConfig = {
  address: ContractAddress;
  chainId: ChainId;
};
