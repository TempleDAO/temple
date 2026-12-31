import { fallback, http } from 'viem';
import type { Chain } from 'constants/config/types';

const RANK_INTERVAL_MS = 60_000;

/**
 * Sends requests to a chain's RPCs. When one fails, the next is tried. Requests
 * made together go out as one JSON-RPC batch.
 *
 * Ranking pings every RPC once a minute, and prefers the reliable, fast ones.
 */
export const rpcTransport = (
  { rpcs }: Pick<Chain, 'rpcs'>,
  { rank = false }: { rank?: boolean } = {}
) =>
  fallback(
    rpcs.map(({ url, maxBatch }) =>
      http(url, { batch: maxBatch ? { batchSize: maxBatch } : true })
    ),
    {
      rank: rank && {
        interval: RANK_INTERVAL_MS,
        // PublicNode answers viem's own ping, a batched net_listening, with a 403.
        ping: ({ transport }) =>
          transport.request({ method: 'eth_blockNumber' }),
      },
    }
  );
