interface Subgraphs {
  protocolMetrics: string;
  templeV2: string;
  // @dariox
  // the v2 contracts don't provide the means to query external balances
  // so when we have third party deposits we can't display them properly atm
  // and I don't want to add the "external balances" code to the current subgraph
  // because that data will be very volatile
  // basically this subgraph contains a subset of the above templeV2 with some
  // metric including the externally priced assets
  templeV2Balances: string;
  spiceBazaar: {
    eth: string;
  };
}

interface Contracts {
  dai: string;
  lockedOgTemple: string;
  ogTemple: string;
  teamPayments?: { name: string; address: string }[];
  templeStaking: string;
  tlc: string;
  treasuryReservesVault: string;
  vaultEarlyExit: string;
  strategies: {
    dsrBaseStrategy: string;
    ramosStrategy: string;
    templeStrategy: string;
    tlcStrategy: string;
    temploMayorGnosisStrategy: string;
    fohmoGnosisStrategy: string;
    daiSkyFarmBaseStrategy: string;
    cosechaSegundaStrategy: string;
  };
}

interface Gas {
  unstakeBase: number;
  claimOgTemple: number;
}

export interface Token {
  decimals: number;
}

export interface Tokens {
  tgld: Token;
  temple: Token;
  dai: Token;
}

interface Posthog {
  token: string;
  api_host: string;
}

export interface SafeWallet {
  name: string;
  address: string;
}

export interface Environment {
  rpcUrl: string;
  tradeTokenListUrl: string;
  contracts: Contracts;
  gas?: Gas;
  tokens: Tokens;
  posthog?: Posthog;
  subgraph: Subgraphs;
  etherscan: string;
  safes: SafeWallet[];
  enableSubgraphLogs: boolean;
}
