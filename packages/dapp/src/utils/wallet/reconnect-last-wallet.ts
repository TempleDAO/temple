import type { Config } from 'wagmi';
import { reconnect } from 'wagmi/actions';

/**
 * On a page load, reconnects the last wallet the user connected, or none if that
 * one is locked. By default wagmi goes on to any other that allows this site.
 */
export async function reconnectLastWallet(config: Config) {
  const lastId = await config.storage?.getItem('recentConnectorId');
  const wanted = config.connectors.filter(
    ({ id }) => id === 'viewAs' || id === lastId
  );
  // Given no connectors, wagmi would try every one. So clear the wallet it saved
  // from the last visit here, as it does when a reconnect fails.
  if (wanted.length === 0) {
    config.setState((state) => ({
      ...state,
      connections: new Map(),
      current: null,
      status: 'disconnected',
    }));
    return;
  }
  await reconnect(config, { connectors: wanted });
}
