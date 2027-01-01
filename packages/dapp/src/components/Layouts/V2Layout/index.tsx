import { FunctionComponent, SVGProps, useEffect, useState } from 'react';
import * as breakpoints from 'styles/breakpoints';
import { useMediaQuery } from 'react-responsive';
import { matchPath, Outlet, useLocation, useNavigate } from 'react-router';

import styled from 'styled-components';
import { queryMinTablet } from 'styles/breakpoints';
import Footer from './Footer';
import LeftNav from './Nav/LeftNav';
import MobileNav from './Nav/MobileNav';

import Dashboard from 'assets/icons/dashboard.svg?react';
import CurrencyExchange from 'assets/icons/currency_exchange.svg?react';
import Payments from 'assets/icons/payments.svg?react';
import Restore from 'assets/icons/restore.svg?react';
import StoreFront from 'assets/icons/storefront.svg?react';
import { useGeoBlocked } from 'hooks/use-geo-blocked';
import GeoblockModal from 'components/Popover/GeoblockModal';

export type MenuNavItem = {
  label: string;
  linkTo: string;
  Logo: FunctionComponent<SVGProps<SVGSVGElement>>;
  selected: boolean;
};

export type MenuNavItems = Array<MenuNavItem>;

// Each item is selected on its own section's pages, which all start with
// `section`.
const MENU = [
  {
    label: 'Granary',
    section: '/dapp/granary',
    linkTo: '/dapp/granary',
    Logo: StoreFront,
  },
  {
    label: 'Trade',
    section: '/dapp/trade',
    linkTo: '/dapp/trade',
    Logo: CurrencyExchange,
  },
  {
    label: 'Dashboard',
    section: '/dapp/dashboard',
    linkTo: '/dapp/dashboard/treasuryreservesvault',
    Logo: Dashboard,
  },
  {
    label: 'Borrow',
    section: '/dapp/borrow',
    linkTo: '/dapp/borrow',
    Logo: Payments,
  },
  {
    label: 'Legacy',
    section: '/dapp/legacy',
    linkTo: '/dapp/legacy',
    Logo: Restore,
  },
];

// The only pages a geoblocked user can open.
const PERMITTED_PATHS = ['/dapp/legacy'];

const V2Layout = () => {
  const isTabletOrAbove = useMediaQuery({
    query: queryMinTablet,
  });
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const geo = useGeoBlocked();
  const isBlocked = !geo.loading && geo.isBlocked;
  const [geoblockModalDismissed, setGeoblockModalDismissed] = useState(false);

  const menuNavItems: MenuNavItems = MENU.filter(
    ({ linkTo }) => !isBlocked || PERMITTED_PATHS.includes(linkTo)
  ).map(({ section, ...item }) => ({
    ...item,
    selected: matchPath({ path: section, end: false }, pathname) !== null,
  }));

  useEffect(() => {
    if (!isBlocked || PERMITTED_PATHS.includes(pathname)) return;
    // This can run twice before the location changes, so don't add an entry to
    // the browser's history each time.
    void navigate(PERMITTED_PATHS[0], { replace: true });
  }, [isBlocked, pathname, navigate]);

  return (
    <ParentContainer>
      <MainContainer>
        {isTabletOrAbove ? (
          <LeftNav menuNavItems={menuNavItems} />
        ) : (
          <MobileNav menuNavItems={menuNavItems} />
        )}
        <Content>
          <GeoblockModal
            isOpen={isBlocked && !geoblockModalDismissed}
            onClose={() => setGeoblockModalDismissed(true)}
          />
          <Outlet />
        </Content>
      </MainContainer>
      <Footer />
    </ParentContainer>
  );
};

export default V2Layout;

const ParentContainer = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100vh;
`;

const MainContainer = styled.div`
  display: flex;
  flex-direction: column;
  ${breakpoints.tabletAndAbove(`
    flex-direction: row;
  `)}
  flex-grow: 1;
`;

const Content = styled.div`
  width: 100%;
  height: 100%;
  flex-grow: 1;
  padding: 25px 20px;
  ${breakpoints.phoneAndAbove(`
    padding: 40px 120px 80px 120px;
  `)}
  background-color: ${(props) => props.theme.palette.dark};
`;
