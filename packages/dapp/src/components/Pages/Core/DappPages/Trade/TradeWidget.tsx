import {
  CowSwapWidget,
  EthereumProvider,
  TradeType,
} from '@cowprotocol/widget-react';

import { CowSwapWidgetParams } from '@cowprotocol/widget-react';
import { getAppConfig } from 'constants/config';
import { useWallet } from 'providers/WalletProvider';
import styled from 'styled-components';
import { useEffect } from 'react';

const { defaultChain, tradeTokenListUrl } = getAppConfig();

export const TradeWidget = () => {
  const { wallet, chainId, switchNetwork, provider } = useWallet();

  const params: CowSwapWidgetParams = {
    appCode: 'Temple Dapp',
    rootStyle: {
      width: '100%',
      // follow the height of the widget's content once it has loaded
      height: 'var(--dynamicHeight, 640px)',
    },
    chainId: defaultChain.id,
    tokenLists: [tradeTokenListUrl],
    tradeType: TradeType.SWAP,
    sell: {
      asset: 'DAI',
      amount: '100',
    },
    buy: {
      asset: 'TEMPLE',
      amount: '100',
    },
    forcedOrderDeadline: {
      swap: 7,
    },
    enabledTradeTypes: [TradeType.SWAP],
    theme: {
      baseTheme: 'dark',
      primary: '#bd7b4f',
      paper: '#0c0b0b',
      info: '#4a90e2',
      success: '#28a745',
      background: '#0c0b0b',
      danger: '#ff4343',
      warning: '#ffa500',
      alert: '#ff8c00',
      text: '#ffdec9',
    },
    standaloneMode: false,
    disableToastMessages: false,
    disableProgressBar: false,
    hideBridgeInfo: false,
    hideOrdersTable: false,
    images: {
      emptyOrders: null,
    },
    sounds: {
      postOrder: null,
      orderError: null,
      orderExecuted: null,
    },
  };

  useEffect(() => {
    if (wallet && chainId !== defaultChain.id) {
      void switchNetwork(defaultChain.id);
    }
  }, [wallet, chainId, switchNetwork]);

  return (
    <>
      <WidgetContainer>
        <CowSwapWidget
          params={params}
          provider={provider as EthereumProvider | undefined}
        />
      </WidgetContainer>
    </>
  );
};

const WidgetContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 0.0625rem solid rgb(189, 123, 79);
  border-radius: 10px;
  width: 500px;
`;
