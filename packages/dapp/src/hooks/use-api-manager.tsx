import React, { useMemo } from 'react';

import { ProviderApi } from 'services/ProviderApi';
import type { ConnectSigner } from 'services/SignerApi';
import { getPublicClient } from 'utils/viem/clients';
import { createConnectSigner } from 'utils/wallet/connect-signer';
import { wagmiConfig } from 'utils/wallet/wagmi-config';

import { createProviderApi } from 'services/ProviderApi';

import { AppConfig } from 'constants/config/types';

interface ApiManager {
  papi: ProviderApi;
  connectSigner: ConnectSigner;
}

const connectSigner = createConnectSigner(wagmiConfig, getPublicClient);

export const ApiManagerContext = React.createContext<ApiManager | undefined>(
  undefined
);

export function ApiManagerProvider(props: {
  appConfig: AppConfig;
  children?: React.ReactNode;
}) {
  const papi = useMemo(() => {
    return createProviderApi(props.appConfig);
  }, [props.appConfig]);

  const apiManager: ApiManager = {
    papi,
    connectSigner,
  };
  return (
    <ApiManagerContext.Provider value={apiManager}>
      {props.children}
    </ApiManagerContext.Provider>
  );
}

export function useApiManager(): ApiManager {
  const chainSigner = React.useContext(ApiManagerContext);
  if (!chainSigner) {
    throw new Error('useChainSigner invalid outside an ChainSignerProvider');
  }
  return chainSigner;
}
