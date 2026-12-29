import type { Config } from 'wagmi';
import { reconnect } from 'wagmi/actions';

/**
 * On a page load, reconnects the last wallet the user connected, or none if that
 * one is locked. By default wagmi goes on to any other that allows this site.
 */
export async function reconnectLastWallet(config: Config) {
  // In a frame, as in the Safe app, only the Safe is tried. If it is slow to
  // answer, another wallet must not take its place.
  const isFramed = window.parent !== window;
  const lastId = isFramed
    ? undefined
    : await config.storage?.getItem('recentConnectorId');
  // One of the first two is always there, and the Safe only answers in a frame.
  // Given no connectors at all, wagmi would try every one.
  const wantedIds = ['safe', 'viewAs', lastId];
  await reconnect(config, {
    connectors: config.connectors.filter(({ id }) => wantedIds.includes(id)),
  });
}
