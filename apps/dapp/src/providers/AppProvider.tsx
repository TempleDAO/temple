import { PropsWithChildren } from 'react';
import { ThemeProvider } from 'styled-components';
import { theme } from 'styles/theme';
import { NotificationProvider } from 'providers/NotificationProvider';
import { WalletProvider } from 'providers/WalletProvider';
import { StakingProvider } from 'providers/StakingProvider';

import { WrongNetworkPopover } from 'components/Layouts/CoreLayout/WrongNetworkPopover';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SpiceBazaarProvider } from './SpiceBazaarProvider';
import { SpiceAuctionProvider } from './SpiceAuctionProvider';

const queryClient = new QueryClient();

export const AppProvider = (props: PropsWithChildren<object>) => {
  return (
    <NotificationProvider>
      <QueryClientProvider client={queryClient}>
        <WalletProvider>
          <StakingProvider>
            <ThemeProvider theme={theme}>
              <WrongNetworkPopover />
              <SpiceAuctionProvider>
                <SpiceBazaarProvider>{props.children}</SpiceBazaarProvider>
              </SpiceAuctionProvider>
            </ThemeProvider>
          </StakingProvider>
        </WalletProvider>
      </QueryClientProvider>
    </NotificationProvider>
  );
};
