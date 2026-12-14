import React, { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import styled from 'styled-components';
import { GlobalStyle } from 'styles/GlobalStyle';
import { AppProvider } from 'providers/AppProvider';
import NotificationManager from 'components/Notification/NotificationManager';
import PageLayout from 'components/Layouts/Page';
import Loader from 'components/Loader/Loader';
import Disclaimer from 'components/Pages/Disclaimer';
import PrivacyPolicy from 'components/Pages/Core/DappPages/SpiceBazaar/components/PrivacyPolicy';
import { SpiceBazaarTOSContent } from 'components/Pages/Core/DappPages/SpiceBazaar/components/SpiceBazaarTOSContent';
import Home from 'components/Pages/Core/NewUI/Home';
import { AnalyticsService } from 'services/AnalyticsService';
import { DashboardPage } from 'components/Pages/Core/DappPages/Dashboard';
import { TradePage } from './components/Pages/Core/DappPages/TradePage';
import { BorrowPage } from 'components/Pages/Core/DappPages/Borrow';
import { LegacyPage } from 'components/Pages/Core/DappPages/LegacyPage';
import V2Layout from 'components/Layouts/V2Layout';
import * as Granary from 'components/Pages/Core/DappPages/Granary';
import { Web3OnboardInitProvider } from 'components/Web3OnboardInitProvider';
import { ApiManagerProvider } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/newenv';

// new env configuration
// add to constants/newenv
const APP_CONFIG = getAppConfig();

// Separate Chunks
const TeamPayments = React.lazy(() => import('components/Pages/TeamPayments'));
const RamosAdmin = React.lazy(() => import('components/Pages/Ramos/admin'));
const SafeAdmin = React.lazy(() => import('components/Pages/Safe/admin'));

const LoaderWrapper = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  justify-self: center;
  min-height: 100vh;
`;

interface LazyPageProps {
  component: React.LazyExoticComponent<() => JSX.Element>;
}

const LazyPage = ({ component: Component }: LazyPageProps) => (
  <Suspense
    fallback={
      <LoaderWrapper>
        <Loader />
      </LoaderWrapper>
    }
  >
    <Component />
  </Suspense>
);

AnalyticsService.init();

const root = createRoot(document.getElementById('root')!);

root.render(
  // put ApiManagerProvider outside StrictMode, so that the api only gets
  // created once in dev.
  <Web3OnboardInitProvider>
    <ApiManagerProvider appConfig={APP_CONFIG}>
      <React.StrictMode>
        <BrowserRouter>
          <AppProvider>
            <GlobalStyle />
            <Routes>
              <>
                <Route path="/" element={<Home />} />
                <Route path="/tlc" element={<Home />} />
                <Route path="/" element={<PageLayout />}>
                  <Route path="disclaimer" element={<Disclaimer />} />
                  <Route path="privacypolicy" element={<PrivacyPolicy />} />
                  {/* the Granary terms, linked from the message a wallet signs */}
                  <Route
                    path="granary-disclaimer"
                    element={<SpiceBazaarTOSContent />}
                  />
                  <Route
                    path="team-payments"
                    element={<LazyPage component={TeamPayments} />}
                  />
                  <Route
                    path="ramos"
                    element={<LazyPage component={RamosAdmin} />}
                  />
                  <Route
                    path="safe"
                    element={<LazyPage component={SafeAdmin} />}
                  />
                </Route>
                <Route
                  path="/dapp"
                  element={<Navigate replace to="/dapp/granary" />}
                />
                <Route path="/dapp/*" element={<V2Layout />}>
                  <Route path="dashboard/*" element={<DashboardPage />} />
                  <Route path="trade" element={<TradePage />} />
                  <Route path="borrow" element={<BorrowPage />} />
                  <Route path="legacy" element={<LegacyPage />} />
                  {/* Spice Bazaar is replaced by the Granary: old links land on its pages */}
                  <Route
                    path="spice/earn/*"
                    element={<Navigate replace to="/dapp/granary/earn" />}
                  />
                  <Route
                    path="spice/myactivity/*"
                    element={
                      <Navigate replace to="/dapp/granary/activity/legacy" />
                    }
                  />
                  <Route
                    path="spice/*"
                    element={<Navigate replace to="/dapp/granary" />}
                  />
                  {/* Temple Granary: Temple Gold auctions and the wishing well. Replaces Spice Bazaar Bid/Spend at switch-over. */}
                  <Route path="granary" element={<Granary.GranaryLayout />}>
                    <Route index element={<Granary.Splash />} />
                    <Route path="earn" element={<Granary.Earn />} />
                    <Route path="auctions" element={<Granary.Auctions />} />
                    <Route path="pair/:pairId" element={<Granary.PairPage />} />
                    <Route
                      path="pair/:pairId/auctions"
                      element={<Granary.PairHistory />}
                    />
                    <Route
                      path="pair/:pairId/auctions/:number"
                      element={<Granary.PairPage />}
                    />
                    <Route path="wish" element={<Granary.Wish />} />
                    <Route path="wish/:pairId" element={<Granary.Wish />} />
                    <Route path="activity" element={<Granary.Activity />} />
                    <Route
                      path="activity/legacy"
                      element={<Granary.LegacyActivity />}
                    />
                  </Route>
                </Route>
                {/* Redirect everything else to the home page */}
                <Route path="*" element={<Navigate replace to="/" />} />
              </>
            </Routes>
            <NotificationManager />
          </AppProvider>
        </BrowserRouter>
      </React.StrictMode>
    </ApiManagerProvider>
  </Web3OnboardInitProvider>
);
