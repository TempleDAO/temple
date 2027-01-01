// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { BrowserRouter, useParams } from 'react-router';
import { ThemeProvider } from 'styled-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from 'styles/theme';
import { AppRoutes } from './AppRoutes';

// The routes, layouts, menu and dashboard tabs are real. Each page is a stub
// that shows its name and the parameters it got from the address, and nothing
// reads a wallet, a chain or the indexer.
const { page } = vi.hoisted(() => ({
  page: (name: string) => () => {
    const { '*': _, ...params } = useParams();
    return (
      <div data-testid="page">
        {[name, ...Object.values(params).filter(Boolean)].join(' ')}
      </div>
    );
  },
}));

vi.mock('components/Pages/Core/NewUI/Home', () => ({ default: page('Home') }));
vi.mock('components/Pages/Disclaimer', () => ({ default: page('Disclaimer') }));
vi.mock('components/Pages/TeamPayments', () => ({
  default: page('Team payments'),
}));
vi.mock(
  'components/Pages/Core/DappPages/SpiceBazaar/components/PrivacyPolicy',
  () => ({ default: page('Privacy policy') })
);
vi.mock(
  'components/Pages/Core/DappPages/SpiceBazaar/components/SpiceBazaarTOSContent',
  () => ({ SpiceBazaarTOSContent: page('Granary terms') })
);
vi.mock('components/Pages/Core/DappPages/TradePage', () => ({
  TradePage: page('Trade'),
}));
vi.mock('components/Pages/Core/DappPages/Borrow', () => ({
  BorrowPage: page('Borrow'),
}));
vi.mock('components/Pages/Core/DappPages/LegacyPage', () => ({
  LegacyPage: page('Legacy'),
}));
vi.mock('components/Pages/Core/DappPages/Dashboard/DashboardContent', () => ({
  default: ({ selectedDashboard }: { selectedDashboard: { path: string } }) => (
    <div data-testid="page">Dashboard {selectedDashboard.path}</div>
  ),
}));
vi.mock('components/Pages/Core/DappPages/Granary', async () => ({
  ...(await vi.importActual<object>(
    'components/Pages/Core/DappPages/Granary/GranaryLayout'
  )),
  Splash: page('Granary'),
  Earn: page('Earn'),
  Auctions: page('Auctions'),
  PairPage: page('Pair'),
  PairHistory: page('Pair history'),
  Wish: page('Wish'),
  Activity: page('Activity'),
  LegacyActivity: page('Legacy activity'),
}));
vi.mock('providers/GranaryProvider', () => {
  const loaded = { isLoading: false, failed: false };
  return {
    GranaryProvider: ({ children }: { children: ReactNode }) => children,
    useGranary: () => ({
      auctions: loaded,
      pairs: loaded,
      wishTokens: loaded,
      indexerStatus: loaded,
      positions: loaded,
      wishes: loaded,
      balances: loaded,
      staking: loaded,
    }),
  };
});
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => undefined }));
vi.mock('components/Layouts/V2Layout/Nav/WalletNav', () => ({
  WalletNav: () => null,
}));
vi.mock('components/Layouts/CoreLayout/Account', () => ({
  Account: () => null,
}));

const geoblock = vi.fn<() => Promise<Response>>();

beforeEach(() => {
  geoblock.mockReset();
  geoblock.mockImplementation(async () => Response.json({ blocked: false }));
  vi.stubGlobal('fetch', geoblock);
  // jsdom has no media queries. Matching them all gives the desktop layout.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addListener: () => {},
    removeListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const address = () => window.location.pathname + window.location.search;

// Opens the last address, with the others behind it in the browser's history.
const open = (...addresses: string[]) => {
  for (const a of addresses) window.history.pushState(null, '', a);
  return render(
    <BrowserRouter>
      <ThemeProvider theme={theme}>
        <AppRoutes />
      </ThemeProvider>
    </BrowserRouter>
  );
};

const expectPage = async (at: string, name: string) => {
  await waitFor(() => {
    expect(address()).toBe(at);
    expect(screen.getByTestId('page').textContent).toBe(name);
  });
};

const menu = () => within(screen.getByRole('navigation'));

// The menu shows its labels only while the pointer is over it.
const menuItem = (label: string) => {
  fireEvent.mouseOver(screen.getByRole('navigation'));
  return menu().getByRole('link', { name: label });
};

const highlighted = () => {
  fireEvent.mouseOver(screen.getByRole('navigation'));
  return menu()
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent);
};

describe('addresses', () => {
  it.each([
    ['/', 'Home'],
    ['/tlc', 'Home'],
    ['/disclaimer', 'Disclaimer'],
    ['/privacypolicy', 'Privacy policy'],
    ['/granary-disclaimer', 'Granary terms'],
    ['/team-payments', 'Team payments'],
  ])('%s shows %s', async (path, name) => {
    open(path);
    await expectPage(path, name);
  });

  it.each([
    ['/dapp/granary', 'Granary', 'Granary'],
    ['/dapp/granary/', 'Granary', 'Granary'],
    ['/dapp/granary/earn', 'Earn', 'Granary'],
    ['/dapp/granary/auctions', 'Auctions', 'Granary'],
    ['/dapp/granary/auctions?view=chart', 'Auctions', 'Granary'],
    ['/dapp/granary/pair/a-b', 'Pair a-b', 'Granary'],
    ['/dapp/granary/pair/a-b/auctions', 'Pair history a-b', 'Granary'],
    ['/dapp/granary/pair/a-b/auctions/3', 'Pair a-b 3', 'Granary'],
    ['/dapp/granary/wish', 'Wish', 'Granary'],
    ['/dapp/granary/wish/a-b?amount=10', 'Wish a-b', 'Granary'],
    ['/dapp/granary/activity', 'Activity', 'Granary'],
    ['/dapp/granary/activity/legacy', 'Legacy activity', 'Granary'],
    ['/dapp/trade', 'Trade', 'Trade'],
    ['/dapp/Trade', 'Trade', 'Trade'],
    ['/dapp/borrow', 'Borrow', 'Borrow'],
    ['/dapp/legacy', 'Legacy', 'Legacy'],
    [
      '/dapp/dashboard/treasuryreservesvault',
      'Dashboard treasuryreservesvault',
      'Dashboard',
    ],
    ['/dapp/dashboard/ramos?a=1', 'Dashboard ramos', 'Dashboard'],
  ])('%s shows %s and highlights %s', async (path, name, item) => {
    open(path);
    await expectPage(path, name);
    expect(highlighted()).toEqual([item]);
  });
});

describe('redirects', () => {
  // Back must leave the redirect rather than land on it and be sent on again.
  it.each([
    ['/dapp', '/dapp/granary', 'Granary'],
    ['/dapp/spice', '/dapp/granary', 'Granary'],
    ['/dapp/spice/bid', '/dapp/granary', 'Granary'],
    ['/dapp/spice/earn', '/dapp/granary/earn', 'Earn'],
    ['/dapp/spice/earn/old', '/dapp/granary/earn', 'Earn'],
    [
      '/dapp/spice/myactivity/old',
      '/dapp/granary/activity/legacy',
      'Legacy activity',
    ],
    [
      '/dapp/dashboard',
      '/dapp/dashboard/treasuryreservesvault',
      'Dashboard treasuryreservesvault',
    ],
    [
      '/dapp/dashboard/unknown',
      '/dapp/dashboard/treasuryreservesvault',
      'Dashboard treasuryreservesvault',
    ],
    ['/unknown', '/', 'Home'],
    ['/bad%', '/', 'Home'],
  ])('%s goes to %s, and Back skips it', async (from, to, name) => {
    open('/disclaimer', from);
    await expectPage(to, name);
    window.history.back();
    await expectPage('/disclaimer', 'Disclaimer');
  });
});

describe('moving between pages', () => {
  it('keeps the menu on the open page through clicks, Back and Forward', async () => {
    open('/dapp/granary/earn');
    await expectPage('/dapp/granary/earn', 'Earn');

    fireEvent.click(menuItem('Trade'));
    await expectPage('/dapp/trade', 'Trade');
    expect(highlighted()).toEqual(['Trade']);

    fireEvent.click(menuItem('Dashboard'));
    await expectPage(
      '/dapp/dashboard/treasuryreservesvault',
      'Dashboard treasuryreservesvault'
    );
    expect(highlighted()).toEqual(['Dashboard']);

    window.history.back();
    await expectPage('/dapp/trade', 'Trade');
    expect(highlighted()).toEqual(['Trade']);

    window.history.back();
    await expectPage('/dapp/granary/earn', 'Earn');
    expect(highlighted()).toEqual(['Granary']);

    window.history.forward();
    await expectPage('/dapp/trade', 'Trade');
    expect(highlighted()).toEqual(['Trade']);

    // The layout stayed loaded, so it checked the location only once.
    expect(geoblock).toHaveBeenCalledTimes(1);
  });

  it('switches Granary tabs, and Back returns to the last one', async () => {
    open('/dapp/granary');
    await expectPage('/dapp/granary', 'Granary');
    fireEvent.click(screen.getByText('Auctions'));
    await expectPage('/dapp/granary/auctions', 'Auctions');
    window.history.back();
    await expectPage('/dapp/granary', 'Granary');
  });

  it('switches dashboards and keeps the query, and Back returns', async () => {
    open('/dapp/dashboard/ramos?a=1');
    await expectPage('/dapp/dashboard/ramos?a=1', 'Dashboard ramos');
    fireEvent.click(screen.getByRole('link', { name: 'FOHMO' }));
    await expectPage('/dapp/dashboard/fohmo?a=1', 'Dashboard fohmo');
    expect(highlighted()).toEqual(['Dashboard']);
    window.history.back();
    await expectPage('/dapp/dashboard/ramos?a=1', 'Dashboard ramos');
  });
});

describe('in a blocked location', () => {
  beforeEach(() => {
    geoblock.mockImplementation(async () => Response.json({ blocked: true }));
  });

  it('allows only Legacy, and Back skips the blocked page', async () => {
    open('/disclaimer', '/dapp/granary/earn');
    await expectPage('/dapp/legacy', 'Legacy');
    expect(highlighted()).toEqual(['Legacy']);
    expect(menu().queryByRole('link', { name: 'Trade' })).toBeNull();

    window.history.back();
    await expectPage('/disclaimer', 'Disclaimer');
  });

  it('explains why once, until dismissed', async () => {
    open('/dapp/legacy');
    const dismiss = { name: 'I Understand' };
    fireEvent.click(await screen.findByRole('button', dismiss));
    expect(screen.queryByRole('button', dismiss)).toBeNull();
    await expectPage('/dapp/legacy', 'Legacy');
  });
});
