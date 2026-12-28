import type { Config, Connector } from 'wagmi';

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
 * Throws if one fails to disconnect, once it has tried them all. The dapp
 * drops that one too, but the wallet may still allow this site.
 */
export async function disconnectAll(config: Config) {
  // 'reconnecting', or 'connecting' when no wallet was connected before it
  if (config.state.status !== 'connected') disconnectLate(config);

  let failure: unknown;
  // Not getConnections, which is empty while a page load reconnects.
  const connections = [...config.state.connections.values()];
  // Together, so a slow one doesn't hold up the others. A page load meanwhile
  // would connect them again.
  await Promise.all(
    connections.map(async ({ connector }) => {
      try {
        await disconnectOne(config, connector);
      } catch (error) {
        // WalletConnect throws when it is offline.
        console.error('Failed to disconnect a wallet:', error);
        failure ??= error;
      }
    })
  );
  if (failure) throw failure;
}

/**
 * Disconnects each wallet that the page load still connects, until the user
 * connects one.
 */
function disconnectLate(config: Config) {
  const onChange = (
    { connections, current }: Config['state'],
    previous: Config['state']
  ) => {
    // The page load leaves the current wallet as it is. The user doesn't.
    if (current && current !== previous.current) return stop();
    for (const { connector } of connections.values()) {
      if (previous.connections.has(connector.uid)) continue;
      disconnectOne(config, connector).catch((error) =>
        console.error('Failed to disconnect a late wallet:', error)
      );
    }
  };
  const stop = config.subscribe((state) => state, onChange);
}

// Not wagmi's disconnect: it puts back the connections from before it waited
// for the wallet, which loses any wallet connected in the meantime, and it
// makes another wallet the current one.
async function disconnectOne(config: Config, connector: Connector) {
  const { emitter } = connector;
  const { change, connect, disconnect } = config._internal.events;
  // Off first: a wallet may still report an account change as it disconnects,
  // and wagmi would then connect it again or make another one current.
  emitter.off('change', change);
  emitter.off('connect', connect);
  emitter.off('disconnect', disconnect);
  try {
    await connector.disconnect();
  } finally {
    // As wagmi's does, so the wallet can still connect from its own menu.
    emitter.on('connect', connect);
    // Also when it failed: WalletConnect no longer reports account and network
    // changes by then, so the dapp would go on showing the old ones.
    config.setState((x) => {
      const connections = new Map(x.connections);
      connections.delete(connector.uid);
      return x.current === connector.uid
        ? { ...x, connections, current: null, status: 'disconnected' }
        : { ...x, connections };
    });
  }
}
