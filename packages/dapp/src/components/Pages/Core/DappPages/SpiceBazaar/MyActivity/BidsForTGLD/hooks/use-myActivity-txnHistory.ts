import { useQuery } from '@tanstack/react-query';
import {
  userTransactionsDAIGoldAuctions,
  cachedSubgraphQuery,
} from 'utils/subgraph';
import type { Transaction } from '../DataTables/TransactionsDataTable';
import { useWallet } from 'providers/WalletProvider';
import { pastAuctionKeys } from 'utils/react-query-helpers';
import { getAppConfig } from 'constants/config';

const { subgraphs } = getAppConfig();

const shortenTxnHash = (hash: string) => {
  if (!hash || hash.length < 16) return hash;
  return `${hash.slice(0, 16)}...${hash.slice(-8)}`;
};

export const useMyActivityTxnHistory = () => {
  const { wallet } = useWallet();

  // Keyed by wallet, so a slow read never shows another wallet's transactions.
  const { data, isFetching } = useQuery({
    queryKey: pastAuctionKeys.tgldTransactions(wallet),
    queryFn: async (): Promise<Transaction[]> => {
      if (!wallet) return [];

      const response = await cachedSubgraphQuery(
        subgraphs.spiceBazaar, // stable/gold auctions only on eth network
        userTransactionsDAIGoldAuctions(wallet)
      );

      return (response.user?.positions ?? [])
        .flatMap((position) => position.transactions)
        .map((transaction) => {
          const isBid = 'bidAmount' in transaction;
          const isClaim = 'auctionAmount' in transaction;

          return {
            id: transaction.id,
            epoch: transaction.timestamp,
            type: isBid ? 'Bid' : isClaim ? 'Claim' : 'Unknown',
            transactionLink: shortenTxnHash(transaction.hash),
            transactionHash: transaction.hash,
          };
        });
    },
    refetchOnWindowFocus: false,
  });

  return { data, loading: isFetching };
};
