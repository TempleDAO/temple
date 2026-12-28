import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useConnectWallet } from '@web3-onboard/react';
import { useWallet } from 'providers/WalletProvider';
import { useNotification } from 'providers/NotificationProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { getAppConfig } from 'constants/config';
import type {
  Auction,
  Balances,
  IndexerStatus,
  Pair,
  Position,
  SetWishRequest,
  StakingSummary,
  TxReceipt,
  Wish,
  WishToken,
} from 'components/Pages/Core/DappPages/Granary/data/types';
import {
  DepositFlow,
  GranaryDataSource,
  GranaryError,
  GranaryErrorCode,
} from 'components/Pages/Core/DappPages/Granary/data/source';
import {
  GranaryQuery,
  toQuery,
} from 'components/Pages/Core/DappPages/Granary/data/query';
import {
  createLiveSource,
  GranaryWallet,
} from 'components/Pages/Core/DappPages/Granary/data/liveSource';
import {
  auctionName,
  fmtTyped,
} from 'components/Pages/Core/DappPages/Granary/data/derive';

// State and actions for the Temple Granary: FixedPriceAuction deposits and
// claims, WishingWell wishes, and TempleGoldStaking. Screens read it through the hooks in
// Granary/data/hooks.ts.
//
// All data comes from a GranaryDataSource: liveSource.ts, reading the Granary
// indexer and the contracts in getAppConfig().granary (Sepolia on test,
// mainnet on prod).

export type GranaryActions = {
  // Each resolves true once the transaction is mined, false if it failed or
  // needed a wallet first. Failures are shown as a notification. A deposit
  // whose wait was stopped, or a stake that a newer one took over from,
  // resolves false without one.
  deposit: (
    auction: Auction,
    amount: string,
    flow: DepositFlow
  ) => Promise<boolean>;
  // 'all' withdraws the exact deposit
  withdrawDeposit: (auction: Auction, amount: string) => Promise<boolean>;
  claim: (auction: Auction) => Promise<boolean>;
  withdrawExcluded: (auction: Auction) => Promise<boolean>;
  setWish: (req: SetWishRequest) => Promise<boolean>;
  revokeWish: (wish: Wish) => Promise<boolean>;
  stake: (amount: string) => Promise<boolean>;
  unstake: (amount: string, claimRewards: boolean) => Promise<boolean>;
  claimStakingRewards: () => Promise<boolean>;
  delegate: (delegatee: string) => Promise<boolean>;
};

type GranaryContextValue = {
  source: GranaryDataSource;
  account: string | undefined;
  connect: () => void;
  auctions: GranaryQuery<Auction[]>;
  pairs: GranaryQuery<Pair[]>;
  wishTokens: GranaryQuery<WishToken[]>;
  indexerStatus: GranaryQuery<IndexerStatus | undefined>;
  positions: GranaryQuery<Position[]>;
  wishes: GranaryQuery<Wish[]>;
  balances: GranaryQuery<Balances>;
  staking: GranaryQuery<StakingSummary | undefined>;
  // compliance lists that flag the connected account (indexer docs: design A);
  // undefined until the first read succeeds
  flaggedLists: GranaryQuery<string[] | undefined>;
  actions: GranaryActions;
};

const GranaryContext = createContext<GranaryContextValue | null>(null);

export const granaryKeys = {
  all: ['granary'] as const,
  auctions: () => ['granary', 'auctions'] as const,
  pairs: () => ['granary', 'pairs'] as const,
  wishTokens: () => ['granary', 'wishTokens'] as const,
  indexerStatus: () => ['granary', 'indexerStatus'] as const,
  account: (account?: string) => ['granary', 'account', account] as const,
  positions: (account?: string) =>
    [...granaryKeys.account(account), 'positions'] as const,
  wishes: (account?: string) =>
    [...granaryKeys.account(account), 'wishes'] as const,
  balances: (account?: string) =>
    [...granaryKeys.account(account), 'balances'] as const,
  staking: (account?: string) =>
    [...granaryKeys.account(account), 'staking'] as const,
  flagged: (account: string | undefined, lists: string[]) =>
    [...granaryKeys.account(account), 'flagged', ...lists] as const,
  claimable: (account: string | undefined, auctionId: string) =>
    [...granaryKeys.account(account), 'claimable', auctionId] as const,
};

const INDEXER_POLL_MS = 60_000;

const ERROR_TEXT: Record<GranaryErrorCode, string> = {
  InvalidPhase: 'The auction has moved to another phase',
  IsPaused: 'The auction is paused',
  FlaggedAccount: 'This wallet cannot take part',
  DepositBelowMinimum: 'Below the minimum deposit',
  InsufficientBalance: 'Not enough balance',
  AlreadyClaimed: 'Already claimed',
  NothingToClaim: 'Nothing to claim',
  ExpectedNonZero: 'Enter an amount',
  InvalidAmount: 'Check the amount',
  InvalidAddress: 'Check the address',
  StakingPaused: 'Staking is paused',
  UnstakeLocked: 'Your stake is still locked',
  NotDeployed: 'Not deployed on this network yet',
  WrongNetwork: 'Switch your wallet to the Granary network',
  UserRejected: 'Transaction rejected',
  SafeLostContact:
    'Lost contact with your Safe. The transaction may still be there: check before you try again.',
};

const walletMessage = (err: unknown) => {
  const e = err as { message?: unknown; error?: { message?: unknown } };
  const m = e?.error?.message ?? e?.message;
  if (typeof m !== 'string' || !m) return undefined;
  return m.length > 120 ? `${m.slice(0, 117)}…` : m;
};

const EMPTY: never[] = [];

export const GranaryProvider = ({ children }: PropsWithChildren) => {
  const {
    wallet: account,
    switchNetwork,
    getConnectedSigner,
    ensureAllowanceWithSigner,
  } = useWallet();
  const { papi } = useApiManager();
  const { openNotification, closeNotification } = useNotification();

  // The source asks for the wallet when it sends; keep the latest callbacks.
  const config = getAppConfig();
  const wallet = useRef<GranaryWallet>();
  // written after commit, so a discarded render can't leave stale callbacks
  useLayoutEffect(() => {
    wallet.current = {
      getSigner: async () => {
        if (
          (await getConnectedSigner().getChainId()) !== config.granary.chainId
        )
          await switchNetwork(config.granary.chainId);
        const signer = getConnectedSigner();
        if ((await signer.getChainId()) !== config.granary.chainId)
          throw new GranaryError('WrongNetwork');
        return signer;
      },
      ensureAllowance: (symbol, token, spender, amount, signer) =>
        ensureAllowanceWithSigner(symbol, token, spender, amount, true, signer),
      showSafePrompt: () => {
        const hash = `safe-prompt-${crypto.randomUUID()}`;
        openNotification({
          title: 'Confirm in your Safe and keep its tab open.',
          hash,
          persistent: true,
        });
        return () => closeNotification(hash);
      },
      onSafeWait: (safeTxOrTxHash) =>
        openNotification({
          title: 'Sent to your Safe. Waiting for it to execute.',
          // not a bare hash: a proposal's has no page on the explorer, and an
          // executed one's is the key of the notification that follows
          hash: `safe-${safeTxOrTxHash}`,
        }),
    };
  });
  const source = useMemo(
    () =>
      createLiveSource({
        papi,
        config: config.granary,
        tokens: Object.values(config.tokens).filter(
          (t): t is NonNullable<typeof t> => !!t
        ),
        staking: config.contracts.templeGoldStaking,
        templeGold: config.contracts.templeGold,
        getWallet: () => {
          if (!wallet.current) throw new Error('No wallet');
          return wallet.current;
        },
      }),
    // the config is static per build
    // oxlint-disable-next-line react/exhaustive-deps
    [papi]
  );
  const [, connectWallet] = useConnectWallet();
  const queryClient = useQueryClient();
  const connect = useCallback(() => {
    void connectWallet();
  }, [connectWallet]);

  /* ---------- reads ---------- */

  // Polling pauses while the tab is hidden, so coming back refreshes the
  // indexer's clock and auctions instead of showing stale phases.
  const indexerOpts = {
    staleTime: 30_000,
    refetchInterval: INDEXER_POLL_MS,
    refetchOnWindowFocus: true,
  };
  const accountOpts = {
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    enabled: !!account,
  };
  // contract reads: balances, staking rewards and compliance flags change
  // between writes
  const chainOpts = { ...accountOpts, refetchInterval: INDEXER_POLL_MS };

  const auctions = useQuery({
    queryKey: granaryKeys.auctions(),
    queryFn: () => source.getAuctions(),
    ...indexerOpts,
  });
  const pairs = useQuery({
    queryKey: granaryKeys.pairs(),
    queryFn: () => source.getPairs(),
    ...indexerOpts,
  });
  const wishTokens = useQuery({
    queryKey: granaryKeys.wishTokens(),
    queryFn: () => source.getWishTokens(),
    ...indexerOpts,
  });
  const indexerStatus = useQuery({
    queryKey: granaryKeys.indexerStatus(),
    queryFn: () => source.getIndexerStatus(),
    ...indexerOpts,
  });
  // indexed too, so they poll: they catch up after a write the indexer was
  // slow to reach, and after settlements
  const positions = useQuery({
    queryKey: granaryKeys.positions(account),
    queryFn: () => source.getPositions(account as string),
    ...accountOpts,
    refetchInterval: INDEXER_POLL_MS,
  });
  const wishes = useQuery({
    queryKey: granaryKeys.wishes(account),
    queryFn: () => source.getWishes(account as string),
    ...accountOpts,
    refetchInterval: INDEXER_POLL_MS,
  });
  // getAuctions adds each auction's tokens to the balance reads, so wait for
  // it, and read again when the auctions bring a new token
  const auctionTokens = useMemo(
    () =>
      Array.from(
        new Set((auctions.data ?? []).flatMap((a) => [a.bidToken, a.fillToken]))
      ).sort(),
    [auctions.data]
  );
  const balances = useQuery({
    queryKey: [...granaryKeys.balances(account), ...auctionTokens],
    queryFn: () => source.getBalances(account as string, auctionTokens),
    ...chainOpts,
    enabled: !!account && !auctions.isPending,
  });
  // pool totals show without a wallet
  const staking = useQuery({
    queryKey: granaryKeys.staking(account),
    queryFn: () => source.getStaking(account),
    ...chainOpts,
    enabled: true,
  });

  // isFlagged(me) once per distinct compliance list the auctions use
  const lists = useMemo(
    () =>
      Array.from(
        new Set(
          (auctions.data ?? [])
            .map((a) => a.complianceCheck)
            .filter((l): l is string => !!l)
        )
      ).sort(),
    [auctions.data]
  );
  const flaggedLists = useQuery({
    queryKey: granaryKeys.flagged(account, lists),
    queryFn: () => source.getFlaggedLists(account as string, lists),
    ...chainOpts,
    enabled: !!account && lists.length > 0,
  });

  /* ---------- writes ---------- */

  // Runs one write: wallet check, the transaction, a notification, then a refetch.
  const run = useCallback(
    async (
      label: { ok: string; fail: string },
      send: (account: string) => Promise<TxReceipt>
    ) => {
      if (!account) {
        connect();
        return false;
      }
      try {
        const { hash } = await send(account);
        openNotification({ title: label.ok, hash });
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError')
          return false;
        console.error(label.fail, err);
        // a contract error we can explain, else the wallet's own message
        const reason =
          err instanceof GranaryError
            ? ERROR_TEXT[err.code]
            : walletMessage(err);
        openNotification({
          title: reason ? `${label.fail}: ${reason}` : label.fail,
          hash: `error-${Date.now()}`,
          isError: true,
          // the user may need to check their Safe before trying again
          persistent:
            err instanceof GranaryError && err.code === 'SafeLostContact',
        });
        return false;
      } finally {
        await queryClient.invalidateQueries({ queryKey: granaryKeys.all });
      }
    },
    [account, connect, openNotification, queryClient]
  );

  const actions = useMemo<GranaryActions>(
    () => ({
      deposit: (a, amount, flow) =>
        run(
          {
            ok: `Deposited ${fmtTyped(amount)} ${a.bidToken} into ${auctionName(
              a
            )}`,
            fail: `Error depositing into ${auctionName(a)}`,
          },
          (acc) => source.deposit(acc, a, amount, flow)
        ),
      withdrawDeposit: (a, amount) =>
        run(
          {
            ok:
              amount === 'all'
                ? `Withdrew your deposit from ${auctionName(a)}`
                : `Withdrew ${fmtTyped(amount)} ${
                    a.bidToken
                  } from ${auctionName(a)}`,
            fail: `Error withdrawing from ${auctionName(a)}`,
          },
          (acc) => source.withdrawDeposit(acc, a, amount)
        ),
      claim: (a) =>
        run(
          {
            ok: `Claimed from ${auctionName(a)}`,
            fail: `Error claiming from ${auctionName(a)}`,
          },
          (acc) => source.claim(acc, a)
        ),
      withdrawExcluded: (a) =>
        run(
          {
            ok: `Withdrew your excluded deposit from ${auctionName(a)}`,
            fail: `Error withdrawing from ${auctionName(a)}`,
          },
          (acc) => source.withdrawExcluded(acc, a)
        ),
      setWish: (req) =>
        run(
          {
            ok: `Wish made: ${fmtTyped(req.amount)} ${req.give} → ${req.get}`,
            fail: 'Error making wish',
          },
          (acc) => source.setWish(acc, req)
        ),
      revokeWish: (w) =>
        run(
          {
            ok: `Wish removed: ${w.give} → ${w.get}`,
            fail: 'Error removing wish',
          },
          (acc) => source.revokeWish(acc, w)
        ),
      stake: (amount) =>
        run(
          {
            ok: `Staked ${fmtTyped(amount)} TEMPLE`,
            fail: 'Error staking TEMPLE',
          },
          (acc) => source.stake(acc, amount)
        ),
      unstake: (amount, claimRewards) =>
        run(
          {
            ok: `Unstaked ${fmtTyped(amount)} TEMPLE`,
            fail: 'Error unstaking TEMPLE',
          },
          (acc) => source.unstake(acc, amount, claimRewards)
        ),
      claimStakingRewards: () =>
        run({ ok: 'Claimed your TGLD', fail: 'Error claiming TGLD' }, (acc) =>
          source.claimStakingRewards(acc)
        ),
      delegate: (delegatee) =>
        run(
          {
            ok: 'Delegated your voting rights',
            fail: 'Error delegating voting rights',
          },
          (acc) => source.delegate(acc, delegatee)
        ),
    }),
    [run, source]
  );

  const value: GranaryContextValue = {
    source,
    account,
    connect,
    auctions: toQuery(auctions, EMPTY),
    pairs: toQuery(pairs, EMPTY),
    wishTokens: toQuery(wishTokens, EMPTY),
    indexerStatus: toQuery(indexerStatus, undefined),
    positions: toQuery(positions, EMPTY),
    wishes: toQuery(wishes, EMPTY),
    balances: toQuery(balances, {}),
    staking: toQuery(staking, undefined),
    flaggedLists: toQuery(flaggedLists, undefined),
    actions,
  };

  return (
    <GranaryContext.Provider value={value}>{children}</GranaryContext.Provider>
  );
};

export const useGranary = () => {
  const ctx = useContext(GranaryContext);
  if (!ctx) throw new Error('useGranary must be used inside GranaryProvider');
  return ctx;
};
