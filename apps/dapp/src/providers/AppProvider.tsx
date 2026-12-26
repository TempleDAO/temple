import { PropsWithChildren } from 'react';
import { ThemeProvider } from 'styled-components';
import {
  type DisclaimerComponent,
  RainbowKitProvider,
} from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import { WagmiProvider } from 'wagmi';
import { theme } from 'styles/theme';
import { NotificationProvider } from 'providers/NotificationProvider';
import { WalletProvider } from 'providers/WalletProvider';
import { StakingProvider } from 'providers/StakingProvider';
import { rainbowKitTheme } from 'utils/wallet/rainbowkit-theme';
import { wagmiConfig } from 'utils/wallet/wagmi-config';

import { WrongNetworkPopover } from 'components/Layouts/CoreLayout/WrongNetworkPopover';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();

const ConnectDisclaimer: DisclaimerComponent = ({ Text, Link }) => (
  <Text>
    By connecting, I agree to have read and comply with the terms laid out in
    the <Link href="/disclaimer">Temple Terms of Service</Link>
  </Text>
);

export const AppProvider = (props: PropsWithChildren<object>) => {
  return (
    <NotificationProvider>
      <QueryClientProvider client={queryClient}>
        <WagmiProvider config={wagmiConfig}>
          <RainbowKitProvider
            theme={rainbowKitTheme}
            // the rest of the dapp is English only
            locale="en-US"
            appInfo={{ appName: 'Temple DAO', disclaimer: ConnectDisclaimer }}
          >
            <WalletProvider>
              <StakingProvider>
                <ThemeProvider theme={theme}>
                  <WrongNetworkPopover />
                  {props.children}
                </ThemeProvider>
              </StakingProvider>
            </WalletProvider>
          </RainbowKitProvider>
        </WagmiProvider>
      </QueryClientProvider>
    </NotificationProvider>
  );
};
