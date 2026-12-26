export const ENV_CHAIN_MAPPING = new Map<string, ChainDefinition>();

export type ChainDefinition = {
  id: number;
  name: string;
};

export const MAINNET_CHAIN: ChainDefinition = {
  id: 1,
  name: 'Ethereum',
};

export const SEPOLIA_CHAIN: ChainDefinition = {
  id: 11155111,
  name: 'Sepolia',
};

export const ARBITRUM_CHAIN: ChainDefinition = {
  id: 42161,
  name: 'Arbitrum',
};

export const ARBITRUM_SEPOLIA_CHAIN: ChainDefinition = {
  id: 421614,
  name: 'Arbitrum Sepolia',
};

export const ARBITRUM_GOERLI_CHAIN: ChainDefinition = {
  id: 421611,
  name: 'Arbitrum Goerli',
};

export const BERACHAIN_BEPOLIA_CHAIN: ChainDefinition = {
  id: 80069,
  name: 'Berachain Bepolia',
};

export const BERACHAIN_MAINNET_CHAIN_CHAIN: ChainDefinition = {
  id: 80094,
  name: 'Berachain',
};

const APP_CHAINS = [
  MAINNET_CHAIN,
  SEPOLIA_CHAIN,
  ARBITRUM_CHAIN,
  ARBITRUM_GOERLI_CHAIN,
  BERACHAIN_BEPOLIA_CHAIN,
  BERACHAIN_MAINNET_CHAIN_CHAIN,
  ARBITRUM_SEPOLIA_CHAIN,
];

export const getChainById = (id: number | undefined) =>
  APP_CHAINS.find((chainDefinition) => chainDefinition.id === id);

export const getChainExplorerURL = (ensOrAddress: string, chainId?: number) => {
  switch (chainId) {
    case MAINNET_CHAIN.id:
      return `https://etherscan.io/address/${ensOrAddress}`;
    case SEPOLIA_CHAIN.id:
      return `https://sepolia.etherscan.io/address/${ensOrAddress}`;
    default:
      return '#';
  }
};

ENV_CHAIN_MAPPING.set('production', MAINNET_CHAIN);
ENV_CHAIN_MAPPING.set('preview', SEPOLIA_CHAIN);

export const isSupportedChain = (chainId: number) => {
  return Array.from(ENV_CHAIN_MAPPING).some(
    ([_, chainDefinition]) => chainDefinition.id === chainId
  );
};
