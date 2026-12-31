import { useQuery } from '@tanstack/react-query';
import {
  userTransactionsSpiceAuctions,
  cachedSubgraphQuery,
} from 'utils/subgraph';
import type { Transaction } from '../DataTables/TransactionsDataTable';
import { useWallet } from 'providers/WalletProvider';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { getAllSpiceBazaarSubgraphEndpoints } from 'constants/config/getSpiceBazaarEndpoints';

const shortenTxnHash = (hash: string) => {
  if (!hash || hash.length < 16) return hash;
  return `${hash.slice(0, 16)}...${hash.slice(-8)}`;
};

export const useMyActivityTxnHistory = () => {
  const { wallet } = useWallet();

  // Keyed by wallet, so a slow read never shows another wallet's transactions.
  const { data, isFetching } = useQuery({
    queryKey: pastAuctionKeys.spiceTransactions(wallet),
    queryFn: async (): Promise<Transaction[]> => {
      if (!wallet) return [];

      const responses = await Promise.all(
        getAllSpiceBazaarSubgraphEndpoints().map((entry) =>
          cachedSubgraphQuery(entry.url, userTransactionsSpiceAuctions(wallet))
        )
      );

      const allPositions = responses.flatMap(
        (data) => data.user?.positions || []
      );

      return allPositions.flatMap((position) =>
        (position.transactions || []).map((transaction) => {
          const isBid = 'bidAmount' in transaction;
          const isClaim = 'auctionAmount' in transaction;

          return {
            epoch: transaction.timestamp,
            type: isBid ? 'Bid' : isClaim ? 'Claim' : 'Unknown',
            transactionLink: shortenTxnHash(transaction.hash),
            transactionHash: transaction.hash,
            name: position.auctionInstance?.spiceAuction?.name || '-',
          };
        })
      );
    },
    refetchOnWindowFocus: false,
  });

  return { data, loading: isFetching };
};
