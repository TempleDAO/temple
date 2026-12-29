import { Contract, providers, Signer } from 'ethers';
import type { Chain as ViemChain } from 'viem';
import {
  DaiGoldAuction,
  LockedOGTemple,
  SpiceAuction,
  TempleCircuitBreakerAllUsersPerPeriod,
  TempleGold,
  TempleGoldStaking,
  TempleLineOfCredit,
  TempleStaking,
  TreasuryReservesVault,
  VaultEarlyWithdraw,
} from 'types/typechain';

export type ChainId = number;
export type ContractAddress = string;

export type Chain = {
  id: number;
  viemChain: ViemChain;
  rpcUrl: string;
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
  auctionTokenSymbol: string;
  contractConfig: ContractConfig<SpiceAuction>;
  subgraphUrl: string;
};

// Temple Granary: FixedPriceAuction (cloned by FixedPriceAuctionFactory) and
// WishingWell. A zero address means not deployed on this chain yet.
export type GranaryConfig = {
  chainId: ChainId;
  factory: ContractConfig<Contract>;
  wishingWell: ContractConfig<Contract>;
  complianceCheck: ContractConfig<Contract>;
  // Tokens the wish screen offers. Which give → get pairs it accepts is the
  // WISH_PAIRS list in Granary/screens/Wish.tsx.
  wishTokens: TokenConfig[];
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
    templeToken: TokenConfig;
    ogTempleToken: TokenConfig;
    fraxToken: TokenConfig;
    usdcToken: TokenConfig;
    usdtToken: TokenConfig;
    daiToken: TokenConfig;
    usdsToken: TokenConfig;
    wethToken: TokenConfig;
    ohmToken: TokenConfig;
    templeGoldToken: TokenConfig;
  };
  // An empty address means not deployed on this chain.
  contracts: {
    templeGoldStaking: ContractConfig<TempleGoldStaking>;
    daiGoldAuction: ContractConfig<DaiGoldAuction>;
    templeGold: ContractConfig<TempleGold>;
    tlc: ContractConfig<TempleLineOfCredit>;
    trv: ContractConfig<TreasuryReservesVault>;
    daiCircuitBreaker: ContractConfig<TempleCircuitBreakerAllUsersPerPeriod>;
    templeCircuitBreaker: ContractConfig<TempleCircuitBreakerAllUsersPerPeriod>;
    lockedOgTemple: ContractConfig<LockedOGTemple>;
    templeStaking: ContractConfig<TempleStaking>;
    vaultEarlyExit: ContractConfig<VaultEarlyWithdraw>;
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

type contractFactory<T extends Contract> = {
  connect(address: string, signerOrProvider: Signer | providers.Provider): T;
};

export type ContractConfig<T extends Contract> = {
  address: string;
  contractFactory: contractFactory<T>;
  chainId: ChainId;
};
