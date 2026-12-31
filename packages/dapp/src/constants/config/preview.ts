import { sepolia } from 'viem/chains';
import { CONTRACTS } from '@temple/contracts/addresses/sepolia';
import { AppConfig, Chain, ContractConfig } from './types';
import { newToken } from 'utils/token';

const ETH_SEPOLIA_SPICE_BAZAAR_SUBGRAPH_URL =
  'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-sepolia/test/gn';

const ETH_SEPOLIA: Chain = {
  id: sepolia.id,
  viemChain: sepolia,
  rpcs: [
    { url: 'https://ethereum-sepolia-rpc.publicnode.com' },
    { url: 'https://sepolia.drpc.org', maxBatch: 3 },
  ],
  safeShortName: 'sep',
  explorer: {
    contractUrl: (address: string) =>
      `https://sepolia.etherscan.io/address/${address}`,
    transactionUrl: (hash: string) => `https://sepolia.etherscan.io/tx/${hash}`,
  },
};

////////////////////////////////////////////////////////////
// TOKENS
////////////////////////////////////////////////////////////

const TGLD_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'Temple Gold',
  address: CONTRACTS.TEMPLE_GOLD.TEMPLE_GOLD,
  decimals: 18,
  symbol: 'TGLD',
});

const TEMPLE_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'Temple',
  address: '0x64a925B0fA211c44337148C0807f959Bd44b0B67',
  decimals: 18,
  symbol: 'TEMPLE',
});

const FRAX_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'FRAX',
  address: '0x73651AD693531F9937528009cC204a4d9b696a68',
  decimals: 18,
  symbol: 'FRAX',
});

const OG_TEMPLE_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'OG Temple',
  address: '', //"0x07d6c81fce4263ddeb0610c217c673b315e766f1",
  decimals: 18,
  symbol: 'OGTEMPLE',
});

const USDC_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'USDC',
  address: '0x07865c6e87b9f70255377e024ace6630c1eaa37f',
  decimals: 18,
  symbol: 'USDC',
});

const DAI_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'DAI',
  address: '0x33FA9618365F67c5345066d5Cfd7f3A2f183599A', //0x33FA9618365F67c5345066d5Cfd7f3A2f183599A addres
  decimals: 18,
  symbol: 'DAI',
});

const USDS_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'USDS',
  address: '0xBe9162230D9e637218D74C7f41f62ef2385fEe64',
  decimals: 18,
  symbol: 'USDS',
});

const WETH_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'WETH',
  address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  decimals: 18,
  symbol: 'WETH',
});

const USDT_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'USDT',
  address: '',
  decimals: 18,
  symbol: 'USDT',
});

const OHM_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'OHM',
  address: '',
  decimals: 9,
  symbol: 'OHM',
});

const SPICE_TOKEN_ON_ETH_SEPOLIA = newToken({
  chainId: ETH_SEPOLIA.id,
  name: 'Spice Token A',
  address: '0x34772e1683288fc2671bbfb4fd5b705ae04e5c29',
  decimals: 18,
  symbol: 'SPICE',
});

////////////////////////////////////////////////////////////
// CONTRACTS
////////////////////////////////////////////////////////////

const DAI_GOLD_AUCTION_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.TEMPLE_GOLD.AUCTIONS.BID_FOR_TGLD,
};

const TEMPLE_GOLD_STAKING_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.TEMPLE_GOLD.TEMPLE_GOLD_STAKING,
};

const TEMPLE_GOLD_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.TEMPLE_GOLD.TEMPLE_GOLD,
};

const TEMPLE_LINE_OF_CREDIT_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '0xAe0A4a7690F5f308C6615E3738243Ab629DaEAEA',
};

const TREASURY_RESERVES_VAULT_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.TREASURY_RESERVES_VAULT.ADDRESS,
};

const DAI_CIRCUIT_BREAKER_CONTRACT_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '0x30AC664062f58b6E4DF187713a2352385633B739',
};

const TEMPLE_CIRCUIT_BREAKER_CONTRACT_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '0x8f783c4A3d90712A794d5660b632AC67611852aF',
};

const SPICE_AUCTION_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '0x5354a7d29ee96fd32D0a4Efb459ee57193165b21',
};

const LOCKED_OG_TEMPLE_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '',
};

const TEMPLE_STAKING_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '',
};

const VAULT_EARLY_EXIT_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: '',
};

// Temple Granary. Only the factory is configured: auctions are clones it
// creates, found through the subgraph.
const FIXED_PRICE_AUCTION_FACTORY_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.GRANARY.FIXED_PRICE_AUCTION_FACTORY,
};

const WISHING_WELL_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.GRANARY.WISHING_WELL,
};

const COMPLIANCE_CHECK_ON_ETH_SEPOLIA: ContractConfig = {
  chainId: ETH_SEPOLIA.id,
  address: CONTRACTS.GRANARY.COMPLIANCE_CHECK,
};

// The Granary indexer: the Spice Bazaar subgraph from v0.6.1.
const GRANARY_SUBGRAPH_URL_ON_ETH_SEPOLIA =
  'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-sepolia/v0.6.1/gn';

const config: AppConfig = {
  chains: [ETH_SEPOLIA],
  defaultChain: ETH_SEPOLIA,
  tokens: {
    templeToken: TEMPLE_TOKEN_ON_ETH_SEPOLIA,
    fraxToken: FRAX_TOKEN_ON_ETH_SEPOLIA,
    ogTempleToken: OG_TEMPLE_TOKEN_ON_ETH_SEPOLIA,
    usdcToken: USDC_TOKEN_ON_ETH_SEPOLIA,
    usdtToken: USDT_TOKEN_ON_ETH_SEPOLIA,
    daiToken: DAI_TOKEN_ON_ETH_SEPOLIA,
    usdsToken: USDS_TOKEN_ON_ETH_SEPOLIA,
    wethToken: WETH_TOKEN_ON_ETH_SEPOLIA,
    ohmToken: OHM_TOKEN_ON_ETH_SEPOLIA,
    templeGoldToken: TGLD_TOKEN_ON_ETH_SEPOLIA,
  },
  contracts: {
    templeGoldStaking: TEMPLE_GOLD_STAKING_ON_ETH_SEPOLIA,
    daiGoldAuction: DAI_GOLD_AUCTION_ON_ETH_SEPOLIA,
    templeGold: TEMPLE_GOLD_ON_ETH_SEPOLIA,
    tlc: TEMPLE_LINE_OF_CREDIT_ON_ETH_SEPOLIA,
    trv: TREASURY_RESERVES_VAULT_ON_ETH_SEPOLIA,
    daiCircuitBreaker: DAI_CIRCUIT_BREAKER_CONTRACT_ON_ETH_SEPOLIA,
    templeCircuitBreaker: TEMPLE_CIRCUIT_BREAKER_CONTRACT_ON_ETH_SEPOLIA,
    lockedOgTemple: LOCKED_OG_TEMPLE_ON_ETH_SEPOLIA,
    templeStaking: TEMPLE_STAKING_ON_ETH_SEPOLIA,
    vaultEarlyExit: VAULT_EARLY_EXIT_ON_ETH_SEPOLIA,
  },
  strategies: {
    dsrBaseStrategy: '0x472C7cDb6E730ff499E118dE6260c6b44c61d7bf',
    ramosStrategy: '0xB9507b59f91FF320631d30f774142631b30C537A',
    templeStrategy: '0xECe4ff1bd589b488350557A5C36D823C7B47E82F',
    tlcStrategy: '0x415A9B41700AC645d9C22F2499a6E853b625F792',
    temploMayorGnosisStrategy: '',
    fohmoGnosisStrategy: '',
    daiSkyFarmBaseStrategy: '0x5d8e464fca8d327fad016ea8cf3424cb113c07a8',
    cosechaSegundaStrategy: '0x0cB92fEfae1806ed3047E3EB8F36bC963AC48637',
  },
  subgraphs: {
    protocolMetrics:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-metrics/prod/gn',
    templeV2:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-v2-mainnet/prod/gn',
    templeV2Balances:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-v2-balances/prod/gn',
    spiceBazaar: ETH_SEPOLIA_SPICE_BAZAAR_SUBGRAPH_URL,
  },
  tradeTokenListUrl:
    'https://sf294otxgnbicood.public.blob.vercel-storage.com/testnet-tokens-BCYU6hCLdzUdj1TvvTOcw5ux8Wxmhj.json',
  spiceBazaar: {
    spiceAuctions: [
      {
        chainId: ETH_SEPOLIA.id,
        auctionToken: SPICE_TOKEN_ON_ETH_SEPOLIA,
        contractConfig: SPICE_AUCTION_ON_ETH_SEPOLIA,
        subgraphUrl: ETH_SEPOLIA_SPICE_BAZAAR_SUBGRAPH_URL,
      },
    ],
  },
  granary: {
    chainId: ETH_SEPOLIA.id,
    factory: FIXED_PRICE_AUCTION_FACTORY_ON_ETH_SEPOLIA,
    wishingWell: WISHING_WELL_ON_ETH_SEPOLIA,
    complianceCheck: COMPLIANCE_CHECK_ON_ETH_SEPOLIA,
    wishTokens: [
      TEMPLE_TOKEN_ON_ETH_SEPOLIA,
      USDS_TOKEN_ON_ETH_SEPOLIA,
      TGLD_TOKEN_ON_ETH_SEPOLIA,
    ],
    subgraphUrl: GRANARY_SUBGRAPH_URL_ON_ETH_SEPOLIA,
  },
  posthog: undefined,
};

export default config;
