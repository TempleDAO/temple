import { Environment } from './types';

const ENV_VARS = import.meta.env;
const ENABLE_SUBGRAPH_LOGS = ENV_VARS.VITE_ENABLE_SUBGRAPH_LOGS === 'true';
const RPC_KEY = ENV_VARS.VITE_RPC_KEY;

const env: Environment = {
  rpcUrl: `https://ethereum-sepolia-rpc.publicnode.com/${RPC_KEY}`,
  tradeTokenListUrl:
    'https://sf294otxgnbicood.public.blob.vercel-storage.com/testnet-tokens-BCYU6hCLdzUdj1TvvTOcw5ux8Wxmhj.json',
  contracts: {
    dai: '0x33FA9618365F67c5345066d5Cfd7f3A2f183599A',
    lockedOgTemple: '',
    ogTemple: '',
    templeStaking: '',
    tlc: '0xAe0A4a7690F5f308C6615E3738243Ab629DaEAEA',
    treasuryReservesVault: '0x7f19419488274bcC363d93F70809cDd53C788aF7',
    vaultEarlyExit: '',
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
  },
  subgraph: {
    protocolMetrics:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-metrics/prod/gn',
    templeV2:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-v2-mainnet/prod/gn',
    templeV2Balances:
      'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/temple-v2-balances/prod/gn',
    // TODO: Move to new appconfig
    spiceBazaar: {
      eth: 'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-sepolia/test/gn',
    },
  },
  gas: {
    unstakeBase: 300000,
    claimOgTemple: 100000,
  },
  tokens: {
    tgld: { decimals: 18 },
    temple: { decimals: 18 },
    dai: { decimals: 18 },
  },
  etherscan: 'https://sepolia.etherscan.io',
  safes: [
    // {
    //   name: 'Multisig Temple V2',
    //   address: '0x7d1e9012aA41278349791f29C2cdaa3DF4ceDcEd',
    // },
    // {
    //   name: 'Multisig Test Fostrich',
    //   address: '0x5CE28cAE5aAb002DcBc076d5A551A473a7C9dF89',
    // },
  ],
  enableSubgraphLogs: ENABLE_SUBGRAPH_LOGS,
};

export default env;
