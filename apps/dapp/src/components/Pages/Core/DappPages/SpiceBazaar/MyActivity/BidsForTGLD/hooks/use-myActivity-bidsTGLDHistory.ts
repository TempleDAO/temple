import { useCallback, useEffect, useState } from 'react';
import { user, subgraphQuery } from 'utils/subgraph';
import type { Transaction } from '../DataTables/BidDataTable';
import { useWallet } from 'providers/WalletProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/newenv';
import { fromAtto } from 'utils/bigNumber';
import env from 'constants/env';

export enum Auction {
  SpiceAuction = 'SpiceAuction',
  StableGoldAuction = 'StableGoldAuction',
}

type useMyActivityBidsTGLDHistoryReturn = {
  data: Transaction[] | null;
  loading: boolean;
  refetch: () => void;
};

export const useMyActivityBidsTGLDHistory =
  (): useMyActivityBidsTGLDHistoryReturn => {
    const [data, setData] = useState<Transaction[] | null>([]);
    const [loading, setLoading] = useState<boolean>(false);

    const { wallet } = useWallet();

    const { papi } = useApiManager();

    const fetchData = useCallback(async () => {
      setLoading(true);

      try {
        if (!wallet) {
          setData([]);
          setLoading(false);
          return;
        }

        const response = await subgraphQuery(
          env.subgraph.spiceBazaar.eth, // stable/gold auctions only on eth network
          user(wallet, Auction.StableGoldAuction)
        );

        const positions = await Promise.all(
          (response.user?.positions || []).map(async (p: any) => {
            const canClaim =
              Number(p.auctionInstance.endTime) * 1000 <= Date.now() &&
              parseFloat(p.totalBidAmount) > 0 &&
              !p.hasClaimed;

            let claimableTokens: number | undefined = undefined;
            if (canClaim) {
              try {
                const auction = await papi.getContract(
                  getAppConfig().contracts.daiGoldAuction
                );
                claimableTokens = fromAtto(
                  await auction.getClaimableAtEpoch(
                    wallet,
                    p.auctionInstance.epoch
                  )
                );
              } catch (err) {
                console.error(
                  `Failed to fetch claimable tokens for epoch ${p.auctionInstance.epoch}`,
                  err
                );
              }
            }

            return {
              epochId: p.auctionInstance.epoch,
              auctionEndDateTime: p.auctionInstance.endTime,
              bidAmount: parseFloat(p.totalBidAmount).toFixed(2),
              claimableTokens,
              unit: 'TGLD',
              unitPrice: parseFloat(p.auctionInstance.priceRatio).toFixed(5),
            };
          })
        );

        setData(positions as Transaction[]);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching data:', err);
        setLoading(false);
      }
    }, [papi, wallet]);

    // refresh when wallet changes
    useEffect(() => {
      fetchData();
    }, [wallet, fetchData]);

    return {
      data,
      loading,
      refetch: () => fetchData(),
    };
  };
