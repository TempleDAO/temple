import React from 'react';
import { createRoot } from 'react-dom/client';
import { Buffer } from 'buffer';
import { BrowserRouter } from 'react-router';
import { GlobalStyle } from 'styles/GlobalStyle';
import { AppProvider } from 'providers/AppProvider';
import { AppRoutes } from 'components/AppRoutes';
import NotificationManager from 'components/Notification/NotificationManager';
import { AnalyticsService } from 'services/AnalyticsService';
import { ApiManagerProvider } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/config';

const APP_CONFIG = getAppConfig();

// WalletConnect reads Buffer as a global, which browsers don't have.
if (!('Buffer' in window)) Object.assign(window, { Buffer });

AnalyticsService.init();

const root = createRoot(document.getElementById('root')!);

root.render(
  // put ApiManagerProvider outside StrictMode, so that the api only gets
  // created once in dev.
  <ApiManagerProvider appConfig={APP_CONFIG}>
    <React.StrictMode>
      <BrowserRouter>
        <AppProvider>
          <GlobalStyle />
          <AppRoutes />
          <NotificationManager />
        </AppProvider>
      </BrowserRouter>
    </React.StrictMode>
  </ApiManagerProvider>
);
