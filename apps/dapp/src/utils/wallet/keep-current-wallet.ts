import type { Config } from 'wagmi';
import { disconnect } from 'wagmi/actions';

/**
 * Stops wagmi changing to another wallet that the user didn't pick. It does so
 * when the current one locks or disconnects while a second is connected, and
 * when a second is unlocked.
 */
export function keepCurrentWallet(config: Config) {
  let isRestoring = false;
  config.subscribe(
    (state) => state,
    (state, previous) => {
      const { current } = previous;
      if (isRestoring || !current || !state.current) return;
      if (state.current === current) return;
      // A page load finds the last wallet again under a new uid.
      if (!config.connectors.some(({ uid }) => uid === current)) return;

      isRestoring = true;
      config.setState((x) =>
        x.connections.has(current)
          ? { ...x, current }
          : {
              ...x,
              connections: new Map(),
              current: null,
              status: 'disconnected',
            }
      );
      isRestoring = false;
    }
  );
}

/**
 * Disconnects every wallet. A page load connects each one that still allows
 * this site, so any left connected would become the current one on the next.
 */
export async function disconnectAll(config: Config) {
  // Not getConnections, which is empty while a page load reconnects.
  for (const { connector } of config.state.connections.values()) {
    try {
      await disconnect(config, { connector });
    } catch (error) {
      // WalletConnect throws when it is offline. The others still disconnect.
      console.error('Failed to disconnect a wallet:', error);
    }
  }
}
