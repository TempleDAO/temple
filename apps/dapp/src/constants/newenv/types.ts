import { Contract, providers, Signer } from 'ethers';
import { DaiGoldAuction, SpiceAuction } from 'types/typechain';

export type ChainId = number;
export type ContractAddress = string;

export type Chain = {
  id: number;
  rpcUrl: string;
  explorer: {
    contractUrl: (address: string) => string;
  };
};

export type TokenConfig = {
  chainId: ChainId;
  name: string;
  address: ContractAddress | undefined;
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
  contracts: {
    templeGoldStaking: ContractConfig<Contract>;
    daiGoldAuction: ContractConfig<DaiGoldAuction>;
    templeGold: ContractConfig<Contract>;
    tlc: ContractConfig<Contract>;
    trv: ContractConfig<Contract>;
    daiCircuitBreaker: ContractConfig<Contract>;
    templeCircuitBreaker: ContractConfig<Contract>;
  };
  spiceBazaar: {
    spiceAuctions: SpiceAuctionConfig[];
  };
  granary: GranaryConfig;
};

type contractFactory<T extends Contract> = {
  connect(address: string, signerOrProvider: Signer | providers.Provider): T;
};

export type ContractConfig<T extends Contract> = {
  address: string;
  contractFactory: contractFactory<T>;
  chainId: ChainId;
};
