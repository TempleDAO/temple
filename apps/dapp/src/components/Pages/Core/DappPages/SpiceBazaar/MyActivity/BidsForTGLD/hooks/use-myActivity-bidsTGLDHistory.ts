import { useCallback, useEffect, useState } from 'react';
import { user, subgraphQuery } from 'utils/subgraph';
import type { Transaction } from '../DataTables/BidDataTable';
import { useWallet } from 'providers/WalletProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/config';
import { type Amount, fromDecimal, isPositive } from 'utils/amount';

const { contracts, subgraphs, tokens } = getAppConfig();
const { daiGoldAuction } = contracts;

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
          subgraphs.spiceBazaar, // stable/gold auctions only on eth network
          user(wallet, Auction.StableGoldAuction)
        );

        const positions = await Promise.all(
          (response.user?.positions || []).map(async (p) => {
            const canClaim =
              Number(p.auctionInstance.endTime) * 1000 <= Date.now() &&
              isPositive(fromDecimal(p.totalBidAmount)) &&
              !p.hasClaimed;

            let claimableTokens: Amount | undefined = undefined;
            if (canClaim) {
              try {
                const auction = await papi.getContract(daiGoldAuction);
                claimableTokens = tokens.templeGoldToken.brFromBi(
                  (
                    await auction.getClaimableAtEpoch(
                      wallet,
                      p.auctionInstance.epoch
                    )
                  ).toBigInt()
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
              bidAmount: fromDecimal(p.totalBidAmount).toDecimalString(2),
              claimableTokens,
              unit: 'TGLD',
              unitPrice: fromDecimal(
                p.auctionInstance.priceRatio
              ).toDecimalString(5),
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
      void fetchData();
    }, [wallet, fetchData]);

    return {
      data,
      loading,
      refetch: () => fetchData(),
    };
  };
