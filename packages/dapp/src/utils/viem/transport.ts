import { fallback, http } from 'viem';
import type { Chain } from 'constants/config/types';

const RANK_INTERVAL_MS = 60_000;
// The most that xrpc.cl takes without a key. dRPC takes 3.
const MAX_BATCH = 2;

/**
 * Sends requests to a chain's RPCs. When one fails, the next is tried. Requests
 * made together go out in JSON-RPC batches.
 *
 * Ranking pings every RPC once a minute, and prefers the reliable, fast ones.
 */
export const rpcTransport = (
  { rpcUrls }: Pick<Chain, 'rpcUrls'>,
  { rank = false }: { rank?: boolean } = {}
) =>
  fallback(
    rpcUrls.map((url) => http(url, { batch: { batchSize: MAX_BATCH } })),
    {
      rank: rank && {
        interval: RANK_INTERVAL_MS,
        // PublicNode answers viem's own ping, a batched net_listening, with a 403.
        ping: ({ transport }) =>
          transport.request({ method: 'eth_blockNumber' }),
      },
    }
  );
