import { mainnet } from 'viem/chains';
import { AppConfig, Chain, ContractConfig, TokenConfig } from './types';
import {
  DaiGoldAuction,
  DaiGoldAuction__factory,
  IComplianceCheck,
  IComplianceCheck__factory,
  IFixedPriceAuctionFactory,
  IFixedPriceAuctionFactory__factory,
  IWishingWell,
  IWishingWell__factory,
  LockedOGTemple,
  LockedOGTemple__factory,
  SpiceAuction,
  SpiceAuction__factory,
  TempleCircuitBreakerAllUsersPerPeriod,
  TempleCircuitBreakerAllUsersPerPeriod__factory,
  TempleGold,
  TempleGold__factory,
  TempleGoldStaking,
  TempleGoldStaking__factory,
  TempleLineOfCredit,
  TempleLineOfCredit__factory,
  TempleStaking,
  TempleStaking__factory,
  TreasuryReservesVault,
  TreasuryReservesVault__factory,
  VaultEarlyWithdraw,
  VaultEarlyWithdraw__factory,
} from 'types/typechain';

const ETH_SPICE_BAZAAR_SUBGRAPH_URL =
  'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-mainnet/prod/gn';

// chain config
const ETH_MAINNET: Chain = {
  id: mainnet.id,
  viemChain: mainnet,
  rpcUrl: 'https://ethereum-rpc.publicnode.com',
  safeShortName: 'eth',
  explorer: {
    contractUrl: (address: string) => `https://etherscan.io/address/${address}`,
    transactionUrl: (hash: string) => `https://etherscan.io/tx/${hash}`,
  },
};

////////////////////////////////////////////////////////////
// TOKENS
////////////////////////////////////////////////////////////

const ENA_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'ENA',
  address: '0x57e114B691Db790C35207b2e685D4A43181e6061',
  decimals: 18,
  symbol: 'ENA',
};

const S_ENA_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'sENA',
  address: '0x8bE3460A480c80728a8C4D7a5D5303c85ba7B3b9',
  decimals: 18,
  symbol: 'sENA',
};

const TGLD_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'Temple Gold',
  address: '0x0E7B53dDe30754A94D4B10C9CdCaCA1C749ECd1b',
  decimals: 18,
  symbol: 'TGLD',
};

const OG_TEMPLE_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'OG Temple',
  address: '0x654590F810f01B51dc7B86915D4632977e49EA33',
  decimals: 18,
  symbol: 'OGTEMPLE',
};

const FRAX_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'FRAX',
  address: '0x853d955acef822db058eb8505911ed77f175b99e',
  decimals: 18,
  symbol: 'FRAX',
};

const TEMPLE_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'Temple',
  address: '0x470ebf5f030ed85fc1ed4c2d36b9dd02e77cf1b7',
  decimals: 18,
  symbol: 'TEMPLE',
};

const USDC_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'USDC',
  address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  decimals: 6,
  symbol: 'USDC',
};

const USDT_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'USDT',
  address: '0xdac17f958d2ee523a2206206994597c13d831ec7',
  decimals: 6,
  symbol: 'USDT',
};

const DAI_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'DAI',
  address: '0x6b175474e89094c44da98b954eedeac495271d0f',
  decimals: 18,
  symbol: 'DAI',
};

const USDS_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'USDS',
  address: '0xdC035D45d973E3EC169d2276DDab16f1e407384F',
  decimals: 18,
  symbol: 'USDS',
};

const WETH_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'WETH',
  address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  decimals: 18,
  symbol: 'WETH',
};

const OHM_TOKEN_ON_ETH_MAINNET: TokenConfig = {
  chainId: ETH_MAINNET.id,
  name: 'OHM',
  address: '0x64aa3364f17a4d01c6f1751fd97c2bd3d7e7f1d5',
  decimals: 18,
  symbol: 'OHM',
};

////////////////////////////////////////////////////////////
// CONTRACTS
////////////////////////////////////////////////////////////

const TEMPLE_GOLD_STAKING_ON_ETH_MAINNET: ContractConfig<TempleGoldStaking> = {
  address: '0x64866d080CfEf0e45A3a64A558dA6eEAD7542657',
  contractFactory: TempleGoldStaking__factory,
  chainId: ETH_MAINNET.id,
};

const DAIGOLD_AUCTION_ON_ETH_MAINNET: ContractConfig<DaiGoldAuction> = {
  chainId: ETH_MAINNET.id,
  address: '0x0bC14503c467CB675b6B30da05Dbed80C83d154e',
  contractFactory: DaiGoldAuction__factory,
};

const TEMPLE_GOLD_ON_ETH_MAINNET: ContractConfig<TempleGold> = {
  chainId: ETH_MAINNET.id,
  address: '0x0E7B53dDe30754A94D4B10C9CdCaCA1C749ECd1b',
  contractFactory: TempleGold__factory,
};

const TLC_ON_ETH_MAINNET: ContractConfig<TempleLineOfCredit> = {
  chainId: ETH_MAINNET.id,
  address: '0xcbc0A8d5C7352Fe3625614ea343019e6d6b89031',
  contractFactory: TempleLineOfCredit__factory,
};

const TRV_ON_ETH_MAINNET: ContractConfig<TreasuryReservesVault> = {
  chainId: ETH_MAINNET.id,
  address: '0xf359Bae7b6AD295724e798A3Ef6Fa5109919F399',
  contractFactory: TreasuryReservesVault__factory,
};

const DAICIRCUITBREAKER_ON_ETH_MAINNET: ContractConfig<TempleCircuitBreakerAllUsersPerPeriod> =
  {
    chainId: ETH_MAINNET.id,
    address: '0x02607d6bc3146bb3d3022e991ef54f545988fb7b',
    contractFactory: TempleCircuitBreakerAllUsersPerPeriod__factory,
  };

const TEMPLECIRCUITBREAKER_ON_ETH_MAINNET: ContractConfig<TempleCircuitBreakerAllUsersPerPeriod> =
  {
    chainId: ETH_MAINNET.id,
    address: '0x0745D453A19DfEAd0e5fd350a231D878F5c71b8D',
    contractFactory: TempleCircuitBreakerAllUsersPerPeriod__factory,
  };

const TGLD_S_ENA_AUCTION_ON_ETH_MAINNET: ContractConfig<SpiceAuction> = {
  chainId: ETH_MAINNET.id,
  address: '0x9c6badfda8854135d316344f196487583f0974c7',
  contractFactory: SpiceAuction__factory,
};

const TGLD_ENA_AUCTION_ON_ETH_MAINNET: ContractConfig<SpiceAuction> = {
  chainId: ETH_MAINNET.id,
  address: '0x644c3e00c3062EDCB2f92BF51e935C5ead17213d',
  contractFactory: SpiceAuction__factory,
};

// The first ENA auction, from December 2025. Bidders still have ENA to claim.
const TGLD_ENA_FIRST_AUCTION_ON_ETH_MAINNET: ContractConfig<SpiceAuction> = {
  chainId: ETH_MAINNET.id,
  address: '0xa68e1a9a93223f812191f35d102a4b2fb16b60f4',
  contractFactory: SpiceAuction__factory,
};

const LOCKED_OG_TEMPLE_ON_ETH_MAINNET: ContractConfig<LockedOGTemple> = {
  chainId: ETH_MAINNET.id,
  address: '0x879B843868dA248B1F2F53b4f8CC6e17e7E8b949',
  contractFactory: LockedOGTemple__factory,
};

const TEMPLE_STAKING_ON_ETH_MAINNET: ContractConfig<TempleStaking> = {
  chainId: ETH_MAINNET.id,
  address: '0x4D14b24EDb751221B3Ff08BBB8bd91D4b1c8bc77',
  contractFactory: TempleStaking__factory,
};

const VAULT_EARLY_EXIT_ON_ETH_MAINNET: ContractConfig<VaultEarlyWithdraw> = {
  chainId: ETH_MAINNET.id,
  address: '0x24719d3AF60e1B622a29317d29E5Ce283617DeEC',
  contractFactory: VaultEarlyWithdraw__factory,
};

// Temple Granary. The factory was deployed at block 26618253.
const FIXED_PRICE_AUCTION_FACTORY_ON_ETH_MAINNET: ContractConfig<IFixedPriceAuctionFactory> =
  {
    chainId: ETH_MAINNET.id,
    address: '0xe6327BEa2966CeE72b24C79Cd90FFBf01A61e8Cc',
    contractFactory: IFixedPriceAuctionFactory__factory,
  };

const WISHING_WELL_ON_ETH_MAINNET: ContractConfig<IWishingWell> = {
  chainId: ETH_MAINNET.id,
  address: '0x4b410e5Dc4823B24301038E1bAe9b7B1204F6608',
  contractFactory: IWishingWell__factory,
};

const COMPLIANCE_CHECK_ON_ETH_MAINNET: ContractConfig<IComplianceCheck> = {
  chainId: ETH_MAINNET.id,
  address: '0x61cbFb1ADEdb092abd26042f3762D664aba1490d',
  contractFactory: IComplianceCheck__factory,
};

// The Granary indexer: the Spice Bazaar subgraph.
const GRANARY_SUBGRAPH_URL_ON_ETH_MAINNET =
  'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-mainnet/prod06/gn';

const config: AppConfig = {
  chains: [ETH_MAINNET],
  defaultChain: ETH_MAINNET,
  tokens: {
    templeToken: TEMPLE_TOKEN_ON_ETH_MAINNET,
    fraxToken: FRAX_TOKEN_ON_ETH_MAINNET,
    templeGoldToken: TGLD_TOKEN_ON_ETH_MAINNET,
    ogTempleToken: OG_TEMPLE_TOKEN_ON_ETH_MAINNET,
    usdcToken: USDC_TOKEN_ON_ETH_MAINNET,
    usdtToken: USDT_TOKEN_ON_ETH_MAINNET,
    daiToken: DAI_TOKEN_ON_ETH_MAINNET,
    usdsToken: USDS_TOKEN_ON_ETH_MAINNET,
    wethToken: WETH_TOKEN_ON_ETH_MAINNET,
    ohmToken: OHM_TOKEN_ON_ETH_MAINNET,
  },
  contracts: {
    templeGoldStaking: TEMPLE_GOLD_STAKING_ON_ETH_MAINNET,
    daiGoldAuction: DAIGOLD_AUCTION_ON_ETH_MAINNET,
    templeGold: TEMPLE_GOLD_ON_ETH_MAINNET,
    tlc: TLC_ON_ETH_MAINNET,
    trv: TRV_ON_ETH_MAINNET,
    daiCircuitBreaker: DAICIRCUITBREAKER_ON_ETH_MAINNET,
    templeCircuitBreaker: TEMPLECIRCUITBREAKER_ON_ETH_MAINNET,
    lockedOgTemple: LOCKED_OG_TEMPLE_ON_ETH_MAINNET,
    templeStaking: TEMPLE_STAKING_ON_ETH_MAINNET,
    vaultEarlyExit: VAULT_EARLY_EXIT_ON_ETH_MAINNET,
  },
  strategies: {
    dsrBaseStrategy: '0x8b9e20D9970Af54fbaFe64049174e24d6DE0C412',
    ramosStrategy: '0xDA5CeF575eaEF14032C5006eb5cbEbE7eE0E347b',
    templeStrategy: '0xB8d09B0436adF927004Cea0B096E8c05f6dFdc3b',
    tlcStrategy: '0xcABDE42dd767361739bD7c09C6E574057080ef01',
    temploMayorGnosisStrategy: '0xb28FEC0EE90680EE25d42e8101159a72E359be7c',
    fohmoGnosisStrategy: '0xF179C63735690d2C08cfb231d15c0c7ac3A2Bc67',
    daiSkyFarmBaseStrategy: '0x5d8e464fca8d327fad016ea8cf3424cb113c07a8',
    cosechaSegundaStrategy: '0x0cB92fEfae1806ed3047E3EB8F36bC963AC48637',
  },
  // Append only: the team payments page selects an entry by its array index.
  teamPayments: [
    {
      name: 'Epoch 1',
      address: '0xF7b10A0C780a3906D9A9F3d706EcD2624B6ED84e',
    },
    {
      name: 'Epoch 2',
      address: '0xe0Aafcf26576a53Cbec99481607FB53384909C36',
    },
    {
      name: 'Epoch 3',
      address: '0xf86C2dbD16F05E86bFf72cE89B3C2915812E92D0',
    },
    {
      name: 'Epoch 4',
      address: '0x07888e0a8929eb922Aee5930f7B0894BaB5D8120',
    },
    {
      name: 'Epoch 5',
      address: '0xc52101f2e278a316c70cc233486bce1863606920',
    },
    {
      name: 'Epoch 6',
      address: '0x91ad65e053ae98b4fbab84fc38b7bddd17c32cda',
    },
    {
      name: 'Epoch 7',
      address: '0x8cded928006feb238617fa5f7b04abeefcde36bf',
    },
    {
      name: 'Epoch 8',
      address: '0x008eCB3E53024628a5A8BbE0b142329791ad6f51',
    },
    {
      name: 'Epoch 9',
      address: '0x5461d7Cd3eEB184a83c5a1678335D72ccaf04818',
    },
    {
      name: 'Epoch 10',
      address: '0xdace5aa4D8E1E2678a2F2F6E96F31eBD599503DB',
    },
    {
      name: 'Epoch 11',
      address: '0x49fb6dbe198f61d8962cb069ca1bc7f2daff4de6',
    },
    {
      name: 'Epoch 12',
      address: '0x465451535c4518d805cbead0b95e1a1a677ddeae',
    },
    {
      name: 'Epoch 13',
      address: '0x8C45f988fD3A2657d2B32Ff5340D858370D408Ef',
    },
    {
      name: 'Epoch 14',
      address: '0x476Cba8D051f8F375D7E0aEFb09F74D13c777f23',
    },
    {
      name: 'Epoch 15',
      address: '0xc3B8080cB0b9bAeEc1c2Ca8B50BF80edf4f94eA9',
    },
    {
      name: 'Epoch 16',
      address: '0xb1a91c8f0a54cb0a2970423f83ec11bf9e414038',
    },
    {
      name: 'Epoch 17',
      address: '0xbA81DDf3152234d8BB47Fba24b371B70B629C276',
    },
    {
      name: 'Epoch 18',
      address: '0x71cA8E6da254582cDF1fA105c26bfa806913CE70',
    },
    {
      name: 'Epoch 19',
      address: '0x1931c748E8824205FacEB2AC069badacEd0AF4fc',
    },
    {
      name: 'Epoch 20',
      address: '0x215B8c5225fb43864ECfc15B7ac97fc78AE8f621',
    },
    {
      name: 'Epoch 21',
      address: '0xD50e540F9D4Da820eecA7428b5b5cECd2227727a',
    },
    {
      name: 'Epoch 22a',
      address: '0xDDbea74f5c53063e6c489d3a424e95c3c2BfB2cb',
    },
    {
      name: 'Epoch 22b',
      address: '0x9516E1ad540573a6704f2b7fbA165bC05821e552',
    },
    {
      name: 'Epoch 22c',
      address: '0x57cE4E4dcA88A5E1f3788D8e47c46687F91B6AfE',
    },
    {
      name: 'Epoch 23a',
      address: '0xC05C4123a4870293521980640ddFE37eb5c32dB6',
    },
    {
      name: 'Epoch 23b',
      address: '0xBd64922E156175972356D4Ef362b22a6806D61Ff',
    },
    {
      name: 'Epoch 23c',
      address: '0x5e6E4E6Eb6D45e4bC7837e483F106AE25FA52472',
    },
    {
      name: 'Epoch 24a',
      address: '0x85dFEC13117e3f7594e4e391F300E781f5609881',
    },
    {
      name: 'Epoch 24b',
      address: '0xc6E01D796C39CBbA16278a8C29e7C1267DC48A8f',
    },
    {
      name: 'Epoch 24c',
      address: '0x96288cF99b16Bd857781d4B7d49b60887D30Bf4E',
    },
    {
      name: 'Epoch 25a',
      address: '0xd2F37721cdE50fe5210974d9073F2F24cb53e319',
    },
    {
      name: 'Epoch 25b',
      address: '0x0197B9F8d504e020C875fcafb3403e55Bef31c36',
    },
    {
      name: 'Epoch 25c',
      address: '0xb486C1D3F49D20b442ba77f169998a16550ddAd8',
    },
    {
      name: 'Epoch 26a',
      address: '0xf78d757da74d5f3a67599240eab918FC347f2BdE',
    },
    {
      name: 'Epoch 26b',
      address: '0xa493DaEeEb5BaDf74fdB872555090A7850ac49f0',
    },
    {
      name: 'Epoch 26c',
      address: '0xaDf1136E0Ba142280D628182A1800E5B73dfE9cD',
    },
    {
      name: 'Epoch 27a',
      address: '0xdE8964E4E0406eb3074491EE67Fc9dC45719215c',
    },
    {
      name: 'Epoch 27b',
      address: '0x504632fa6ee0Fab0971454de4c36c3795BA70e2c',
    },
    {
      name: 'Epoch 27c',
      address: '0x05aa69725890310AeA06475c2CD4D20C517f01B0',
    },
    {
      name: 'Epoch 28a',
      address: '0x4e0E44351A7D3eA0fE09ece3298D239509c86EDc',
    },
    {
      name: 'Epoch 28b',
      address: '0x54D9Db1c37956e35666dDa36BF46B79E490CFC39',
    },
    {
      name: 'Epoch 28c',
      address: '0x98DE4F694D1471a7eDFd979B990D787C1C39747d',
    },
    {
      name: 'Epoch 29a',
      address: '0xc5Db76bE904f73BA3094a43D7012d43e24768Ce0',
    },
    {
      name: 'Epoch 29b',
      address: '0x8E6FE89bD760EED6045aDEE742253369453B1956',
    },
    {
      name: 'Epoch 29c',
      address: '0xb1A0434c8d542E286d6941Bb17290272E4Ca47Bd',
    },
    {
      name: 'Epoch 30a',
      address: '0xD7c7e600dC8D55c274d04d337A3b3F0D54886C71',
    },
    {
      name: 'Epoch 30b',
      address: '0x492F6B720B40DC2c82Acaf8e884945986D6676aC',
    },
    {
      name: 'Epoch 30c',
      address: '0x7d3c5C9C0143c44399709B6Cee09d001E859Dd1C',
    },
    {
      name: 'Epoch 31a',
      address: '0xd7ede7adA00e37BA6038C5f8C10dc187d264a880',
    },
    {
      name: 'Epoch 31b',
      address: '0xB8BDe97160B8518848eFf0D454a51f61b69EF8e9',
    },
    {
      name: 'Epoch 31c',
      address: '0x512C330ced09ef2856cc9554F9A1E9C7efD40746',
    },
    {
      name: 'Epoch 32a',
      address: '0xddD35F79327133e6289dbecBCAD491EFbF663374',
    },
    {
      name: 'Epoch 32b',
      address: '0x0454c2c713A191B03c96f902C5c91FFF81311962',
    },
    {
      name: 'Epoch 32c',
      address: '0x9F5695c16e6d29E653e14DeE2AB94f4D0140ad3e',
    },
    {
      name: 'Epoch 33a',
      address: '0x5e4A42DaEd8D4986d23E22CFA18775a26A68d69F',
    },
    {
      name: 'Epoch 33b',
      address: '0x9dAd51245e4E7B9f2Ed4C8e288ca8dEDbc520c9e',
    },
    {
      name: 'Epoch 33c',
      address: '0xfd3347deD7EC706cDfA97dA3929be6127aC99084',
    },
    {
      name: 'Epoch 34a',
      address: '0x243E134CC72d695c5C9762A425dd367c36580D88',
    },
    {
      name: 'Epoch 34b',
      address: '0xE84cF57a8549Ebf3011B416CcEb0A45De81B05FC',
    },
  ],
  subgraphs: {
    protocolMetrics:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-metrics/prod/gn',
    templeV2:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-v2-mainnet/prod/gn',
    templeV2Balances:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-v2-balances/prod/gn',
    spiceBazaar: ETH_SPICE_BAZAAR_SUBGRAPH_URL,
  },
  tradeTokenListUrl:
    'https://sf294otxgnbicood.public.blob.vercel-storage.com/prod-tokens-ycNgmUSdpPt1kIoael5y4t81s2jtZc.json',
  spiceBazaar: {
    spiceAuctions: [
      {
        chainId: ETH_MAINNET.id,
        auctionTokenSymbol: ENA_TOKEN_ON_ETH_MAINNET.symbol,
        contractConfig: TGLD_ENA_AUCTION_ON_ETH_MAINNET,
        subgraphUrl: ETH_SPICE_BAZAAR_SUBGRAPH_URL,
      },
      {
        chainId: ETH_MAINNET.id,
        auctionTokenSymbol: S_ENA_TOKEN_ON_ETH_MAINNET.symbol,
        contractConfig: TGLD_S_ENA_AUCTION_ON_ETH_MAINNET,
        subgraphUrl: ETH_SPICE_BAZAAR_SUBGRAPH_URL,
      },
      {
        chainId: ETH_MAINNET.id,
        auctionTokenSymbol: ENA_TOKEN_ON_ETH_MAINNET.symbol,
        contractConfig: TGLD_ENA_FIRST_AUCTION_ON_ETH_MAINNET,
        subgraphUrl: ETH_SPICE_BAZAAR_SUBGRAPH_URL,
      },
    ],
  },
  granary: {
    chainId: ETH_MAINNET.id,
    factory: FIXED_PRICE_AUCTION_FACTORY_ON_ETH_MAINNET,
    wishingWell: WISHING_WELL_ON_ETH_MAINNET,
    complianceCheck: COMPLIANCE_CHECK_ON_ETH_MAINNET,
    wishTokens: [
      TEMPLE_TOKEN_ON_ETH_MAINNET,
      USDS_TOKEN_ON_ETH_MAINNET,
      TGLD_TOKEN_ON_ETH_MAINNET,
      USDC_TOKEN_ON_ETH_MAINNET,
    ],
    subgraphUrl: GRANARY_SUBGRAPH_URL_ON_ETH_MAINNET,
  },
  posthog: {
    token: 'phc_pa9tsK76qoRqgsvMh9rDLtBKbOaawlwvJTLkcNDtxab',
    api_host: 'https://app.posthog.com',
  },
};

export default config;
