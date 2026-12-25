import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import type { DepositStep } from '../data/source';
import type { Amount, Auction, Phase } from '../data/types';
import {
  fillPct,
  fmt,
  fmtTyped,
  fmtDay,
  fmtDayTime,
  fmtM,
  fmtPrice,
  isPositive,
  isRunning,
  pairName,
  parseTyped,
  phaseOf,
  plain,
  settlementFor,
  ZERO,
} from '../data/derive';
import {
  useAuctionActions,
  useClaimable,
  useComplianceWait,
  useGranaryWallet,
  useIsFlagged,
  useMyPositions,
  useNow,
  usePair,
  usePairAuctions,
  useWalletBalance,
} from '../data/hooks';
import {
  Bar,
  C,
  Card,
  Chips,
  Field,
  Grid2,
  H4 as BaseH4,
  InputBox,
  K,
  Moon,
  Note,
  PausedChip,
  PhaseChip,
  Price,
  Row,
  Seg,
  Spine,
  Stack,
  TextButton,
  TextLink,
  Tok,
  V,
} from '../ui';
import { paths } from '../paths';
import { PageHead, PastAuctions, TxBtn, WishLine } from './common';
import { isSupported } from './Wish';
import { Popover } from 'components/Pages/Core/DappPages/SpiceBazaar/components/Popover';
import { SpiceBazaarTOS } from 'components/Pages/Core/DappPages/SpiceBazaar/components/SpiceBazaarTOS';
import { useTOSVerification } from 'hooks/spicebazaar/use-tos-verification';

const useDeposit = (a?: Auction) =>
  useMyPositions().data.find((p) => p.auction === a?.id);

const claimsPaused = (a: Auction, now: Date) =>
  a.paused && now <= a.claimPauseEndsAt;

// TempleGold only moves for authorised contracts: until this auction is,
// TGLD can't go in or come out of it.
const tgldBlocked = (a: Auction) =>
  a.tgldAuthorized === false &&
  (a.bidToken === 'TGLD' || a.fillToken === 'TGLD');

const FLAGGED_NOTE =
  "This wallet is on the auction's compliance list, so it can't deposit, withdraw or claim.";
const TGLD_NOTE =
  "Temple Gold hasn't authorised this auction yet, so TGLD can't move in or out of it.";

export const PairPage = () => {
  const { number, ...params } = useParams();
  // pair IDs are lowercase; links may not be
  const pairId = (params.pairId ?? '').toLowerCase();
  const navigate = useNavigate();
  const now = useNow();
  const pair = usePair(pairId).data;
  const auctions = usePairAuctions(pairId).data;
  const balance = useWalletBalance(pair?.bidToken ?? 'TGLD').data;
  const positions = useMyPositions().data;
  const { account } = useGranaryWallet();

  const running = auctions
    .filter((a) => isRunning(phaseOf(a, now)))
    .sort((a, b) => +a.fulfillmentEnd - +b.fulfillmentEnd);
  const selected = number
    ? auctions.find((a) => String(a.number) === number)
    : running[0];

  if (!pair) return <Navigate replace to={paths.auctions()} />;
  if (number && !selected) return <Navigate replace to={paths.pair(pairId)} />;
  // nothing running: the wish form, or for a pair it doesn't take, the
  // latest auction, where its claims are
  if (!selected)
    return (
      <Navigate
        replace
        to={
          !isSupported(pair.bidToken, pair.fillToken) && auctions.length
            ? paths.auction(auctions[0])
            : paths.wish(pair.bidToken, pair.fillToken)
        }
      />
    );

  const phase = phaseOf(selected, now);
  const past = !isRunning(phase);
  const name = pairName(pair.bidToken, pair.fillToken);
  const mine = (a: Auction) =>
    positions.find((p) => p.auction === a.id && isPositive(p.deposit));
  const others = past ? [] : running.filter((a) => a !== selected);
  const show = (a: Auction) => navigate(paths.auction(a));
  const explorer = {
    address: selected.id,
    label: `Auction #${selected.number} contract on the block explorer`,
  };

  return (
    <Stack>
      {past ? (
        <PageHead
          // with nothing running, an unwishable pair's route redirects back
          // here, so go to its history instead
          back={[
            !running.length && !isSupported(pair.bidToken, pair.fillToken)
              ? paths.history(pair.id)
              : paths.pair(pair.id),
            name,
          ]}
          title={`${name} #${selected.number}`}
          explorer={explorer}
        />
      ) : (
        <PageHead
          back={[paths.auctions(), 'All auctions']}
          title={name}
          explorer={explorer}
          right={
            <Note>
              {fmt(balance)} {pair.bidToken} in your wallet
              {pair.bidToken === 'TGLD' && (
                <>
                  {' · '}
                  <TextLink to={paths.earn}>Earn more</TextLink>
                </>
              )}
            </Note>
          }
        />
      )}

      {others.length > 0 && (
        <Row>
          <Note>
            {running.length === 2 ? 'Two' : running.length} auctions are running
            on this pair.
          </Note>
          <Seg>
            {running.map((a) => {
              const p = phaseOf(a, now);
              return (
                <button
                  key={a.id}
                  aria-pressed={a === selected}
                  onClick={() => show(a)}
                >
                  <Moon phase={p} size={16} paused={a.paused} />#{a.number} ·{' '}
                  {mine(a) ? 'yours, ' : ''}
                  {a.paused ? 'paused' : p}
                </button>
              );
            })}
          </Seg>
        </Row>
      )}

      <Spine auction={selected} now={now} />

      {phase === 'Deposit' && !selected.paused && !tgldBlocked(selected) ? (
        <Grid2>
          <DepositCard
            key={`${account}-${selected.id}`}
            a={selected}
            balance={balance}
          />
          <PositionCard a={selected} />
        </Grid2>
      ) : phase === 'Deposit' || phase === 'Fulfillment' ? (
        <RunningCard a={selected} phase={phase} />
      ) : phase === 'Scheduled' ? (
        <ScheduledCard a={selected} />
      ) : (
        <ClaimCard a={selected} phase={phase} />
      )}

      <ExcludedCard a={selected} />

      {others.map((a) => (
        <Card $quiet key={a.id}>
          <Row>
            <Note>
              {mine(a)
                ? `You're also in #${a.number}: ${fmt(
                    mine(a)?.deposit ?? ZERO
                  )} ${a.bidToken}${a.paused ? ', paused' : ''}.`
                : `#${a.number} is also running: ${otherState(
                    a,
                    phaseOf(a, now)
                  )}.`}
            </Note>
            <TextButton onClick={() => show(a)}>Show #{a.number}</TextButton>
          </Row>
        </Card>
      ))}

      {!past && <WishLine pair={pair} />}
      <PastAuctions pair={pair} auctions={auctions} current={selected} />
    </Stack>
  );
};

const otherState = (a: Auction, p: Phase) =>
  a.paused
    ? `${p}, paused`
    : p === 'Fulfillment'
    ? `Fulfillment, ${fillPct(a)}% funded`
    : p === 'Deposit'
    ? 'taking deposits'
    : `opens ${fmtDayTime(a.depositStart)}`;

const PriceRow = ({ a }: { a: Auction }) => (
  <Spaced>
    <Label>Fixed price offered per {a.bidToken}</Label>
    <BigPrice>
      1 {a.bidToken} = {fmtPrice(a.price)} {a.fillToken}
    </BigPrice>
  </Spaced>
);

// The auction cards' titles, a step up from the shared H4.
const H4 = styled(BaseH4)`
  font-size: 18px;
`;
// Room above and below the price, under the card's title.
const Spaced = styled(Row)`
  padding: 6px 0 4px;
`;
// Upper-case, like the DEPOSIT field label.
const Label = styled.span`
  font-size: 11px;
  color: ${C.muted};
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;
const BigPrice = styled(Price)`
  font-size: 14px;
`;
// The DEPOSIT label, with the wallet balance on the same line.
const FieldHead = styled.span`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
`;
const Balance = styled(TextButton)`
  font-size: 12px;
  letter-spacing: normal;
  text-transform: none;
  &:disabled {
    color: ${C.muted};
    font-weight: 400;
    cursor: default;
    text-decoration: none;
  }
`;

const DepositCard = ({ a, balance }: { a: Auction; balance: Amount }) => {
  const { deposit } = useAuctionActions();
  const { account } = useGranaryWallet();
  const { isTOSSigned } = useTOSVerification();
  const [text, setText] = useState('');
  const [done, setDone] = useState('');
  // the terms modal, shown before a wallet's first deposit
  const [terms, setTerms] = useState(false);
  // ends the Deposit click once the terms flow is over, so the button spins
  // through signing and the deposit that follows
  const finish = useRef<() => void>();
  const release = () => {
    finish.current?.();
    finish.current = undefined;
  };
  const current = useDeposit(a)?.deposit ?? ZERO;
  // withdrawn: the last deposit's message no longer holds
  const none = !isPositive(current);
  useEffect(() => {
    if (none) setDone('');
  }, [none]);
  const clean = text.replace(/,/g, '').trim();
  // the bid token's decimals: more decimal places can't be sent
  const decimals = a.minDeposit.getDecimals();
  const typed = parseTyped(text, decimals) ?? ZERO;
  const valid = parseTyped(text, decimals) !== null;
  const over = !!account && typed.gt(balance);
  const below = isPositive(typed) && current.add(typed).lt(a.minDeposit);
  const flagged = useIsFlagged(a);
  const wait = useComplianceWait(a);
  const ok = valid && isPositive(typed) && !over && !below && !flagged && !wait;
  const controller = useRef<AbortController>();
  const [step, setStep] = useState<'checking' | DepositStep>();
  // stopped waiting for a Safe to execute a deposit: the position at the time.
  // The position grows once that deposit executes.
  const [stoppedAt, setStoppedAt] = useState<Amount>();
  // the position when the deposit in flight started
  const startedAt = useRef<Amount>(ZERO);
  useEffect(() => {
    if (current.lt(startedAt.current)) startedAt.current = current;
    setStoppedAt((at) =>
      !at || current.gt(at) ? undefined : current.lt(at) ? current : at
    );
  }, [current]);
  const stop = () => {
    controller.current?.abort();
    setStep('checking');
    if (step !== 'deposit') return;
    // the proposal is still live: a second click mustn't add another
    setText('');
    // unless it has executed already: the position won't grow again
    if (!current.gt(startedAt.current)) setStoppedAt(current);
  };
  // DepositCard is keyed by account and auction, and leaves on phase change.
  useLayoutEffect(() => () => controller.current?.abort(), []);
  // the deposit in flight: a click while it runs waits on it instead of
  // sending another, even after the terms modal was closed mid-signing
  const inflight = useRef<Promise<void>>();
  const send = () => {
    if (!inflight.current)
      inflight.current = (async () => {
        const abort = new AbortController();
        controller.current = abort;
        startedAt.current = current;
        setStep('checking');
        if (
          await deposit(a, clean, { signal: abort.signal, onStep: setStep })
        ) {
          setText('');
          setStoppedAt(undefined);
          setDone(`Deposited ${fmtTyped(clean)} ${a.bidToken}.`);
        }
      })().finally(() => {
        controller.current = undefined;
        setStep(undefined);
        inflight.current = undefined;
      });
    return inflight.current;
  };
  return (
    <Card $hot>
      <Row>
        <H4>Auction #{a.number} · taking deposits</H4>
        <PhaseChip phase="Deposit" />
      </Row>
      <PriceRow a={a} />
      <Field as="div">
        <FieldHead>
          <Label as="label" htmlFor={`deposit-${a.id}`}>
            Deposit
          </Label>
          {/* click to deposit the whole balance */}
          <Balance
            type="button"
            disabled={!!step || terms || !account || !isPositive(balance)}
            onClick={() => {
              setText(plain(balance));
              setDone('');
            }}
          >
            {fmt(balance)} {a.bidToken} in your wallet
          </Balance>
        </FieldHead>
        <InputBox>
          <input
            disabled={!!step || terms}
            id={`deposit-${a.id}`}
            inputMode="decimal"
            placeholder="0"
            value={text}
            aria-label={`${a.bidToken} to deposit`}
            onChange={(e) => {
              setText(e.target.value);
              setDone('');
            }}
          />
          <Tok>{a.bidToken}</Tok>
        </InputBox>
        {(over || below || !valid) && (
          <Note $bad>
            {!valid
              ? `Enter a number with at most ${decimals} decimal places`
              : below
              ? `Your deposit must total at least ${fmt(a.minDeposit)} ${
                  a.bidToken
                }`
              : `More than the ${fmt(balance)} ${a.bidToken} in your wallet`}
          </Note>
        )}
      </Field>
      <Row>
        <K>At full funding, you will receive</K>
        <V>{ok ? `${fmt(typed.mul(a.price))} ${a.fillToken}` : '–'}</V>
      </Row>
      <Note>
        If the Treasury funds &lt;100%, you will get a pro‑rata share of{' '}
        {a.fillToken} plus a refund of any unfilled {a.bidToken}.
      </Note>
      <Note>
        You may make deposits or withdraw your deposit until{' '}
        {fmtDayTime(a.depositEnd)}.
      </Note>
      <TxBtn
        disabled={!ok}
        onClick={() =>
          isTOSSigned(account)
            ? send()
            : new Promise<void>((resolve) => {
                finish.current = resolve;
                setTerms(true);
              })
        }
      >
        Deposit
      </TxBtn>
      {step && step !== 'checking' && (
        <Note role="status">
          {step === 'approval'
            ? `Waiting for your Safe to execute the ${a.bidToken} approval. Keep this page open, then confirm the deposit in your wallet.`
            : step === 'confirm'
            ? 'Confirm the deposit in your wallet.'
            : step === 'deposit'
            ? 'Waiting for your Safe to execute the deposit.'
            : 'Deposited. Updating your deposit…'}
          {(step === 'approval' || step === 'deposit') && (
            <>
              {' '}
              If you stop or leave, the Safe proposal stays in place.{' '}
              <TextButton type="button" onClick={stop}>
                Stop waiting
              </TextButton>
            </>
          )}
        </Note>
      )}
      {stoppedAt && (
        <Note role="status">
          When you stopped waiting, your deposit was still in your Safe. Check
          it there before you deposit again.
        </Note>
      )}
      {/* the Granary terms: signed once per wallet */}
      <Popover
        isOpen={terms}
        onClose={() => {
          setTerms(false);
          release();
        }}
        closeOnClickOutside={false}
        showCloseButton={false}
      >
        {/* mounted only while open: hidden, it measures no height and
            enables I AGREE before the terms are scrolled */}
        {terms && (
          <SpiceBazaarTOS
            onSuccess={() => {
              setTerms(false);
              void send().finally(release);
            }}
            onCancel={() => {
              setTerms(false);
              release();
            }}
          />
        )}
      </Popover>
      {flagged && <Note $bad>{FLAGGED_NOTE}</Note>}
      {wait === 'checking' && <Note>Checking the compliance list…</Note>}
      {wait === 'failed' && (
        <Note $bad>
          Couldn&apos;t check the compliance list, so deposits are off for now.
          Try again shortly.
        </Note>
      )}
      {done && <Note>{done}</Note>}
    </Card>
  );
};

const PositionCard = ({ a }: { a: Auction }) => {
  const { withdrawDeposit } = useAuctionActions();
  const pos = useDeposit(a);
  const flagged = useIsFlagged(a);
  if (!pos || !isPositive(pos.deposit)) return null;
  return (
    <Card>
      <Row>
        <H4>Your Deposit in Auction #{a.number}</H4>
        <V>
          {fmt(pos.deposit)} {a.bidToken}
        </V>
      </Row>
      <Row>
        <K>At full funding, you will receive</K>
        <V>
          {fmt(pos.deposit.mul(a.price))} {a.fillToken}
        </V>
      </Row>
      <Row>
        <K>Deposited by everyone</K>
        <V>
          {fmtM(a.totalDeposits)} {a.bidToken}
        </V>
      </Row>
      <Row $start>
        <TxBtn
          $ghost
          disabled={flagged}
          onClick={async () => {
            await withdrawDeposit(a, 'all');
          }}
        >
          Withdraw all
        </TxBtn>
      </Row>
    </Card>
  );
};

// Fulfillment, or any running phase while paused: no actions, only state.
const RunningCard = ({ a, phase }: { a: Auction; phase: Phase }) => {
  const pos = useDeposit(a);
  const required = a.totalDeposits.mul(a.price);
  return (
    <Card>
      <Row>
        <H4>
          Auction #{a.number} ·{' '}
          {phase === 'Deposit' ? 'taking deposits' : 'Treasury funding'}
        </H4>
        <Chips>
          <PhaseChip phase={phase} />
          {a.paused && <PausedChip />}
        </Chips>
      </Row>
      <PriceRow a={a} />
      {phase === 'Fulfillment' && (
        <>
          <Row>
            <K>Funded so far</K>
            <V>
              {fmt(a.funding)} of {fmt(required)} {a.fillToken} · {fillPct(a)}%
            </V>
          </Row>
          <Bar pct={fillPct(a)} />
        </>
      )}
      {phase === 'Deposit' ? (
        <Row>
          <K>Your deposit</K>
          <V>
            {pos && isPositive(pos.deposit)
              ? `${fmt(pos.deposit)} ${a.bidToken} → ${fmt(
                  pos.deposit.mul(a.price)
                )} ${a.fillToken} at full funding`
              : 'none'}
          </V>
        </Row>
      ) : null}
      {tgldBlocked(a) && <Note $bad>{TGLD_NOTE}</Note>}
      <Note>
        {a.paused
          ? `Paused by the Temple. ${
              phase === 'Deposit'
                ? 'Deposits and withdrawals are'
                : 'Treasury funding is'
            } stopped until it unpauses; the clock keeps running and ${
              phase === 'Deposit'
                ? 'deposits still close'
                : 'funding still closes'
            } ${fmtDayTime(
              phase === 'Deposit' ? a.depositEnd : a.fulfillmentEnd
            )}.`
          : `Deposits are locked. If funding ends below 100%, every depositor gets the same pro‑rata fill and the rest back. The Temple may settle early on the funding held, or cancel, after which everyone claims their full deposit back, before ${fmtDayTime(
              a.fulfillmentEnd
            )}.`}
      </Note>
      {phase === 'Fulfillment' && (
        <Row>
          <K>Your Deposit in Auction #{a.number}</K>
          <V>
            {pos && isPositive(pos.deposit)
              ? `${fmt(pos.deposit)} ${a.bidToken}`
              : 'none'}
          </V>
        </Row>
      )}
    </Card>
  );
};

const ScheduledCard = ({ a }: { a: Auction }) => (
  <Card>
    <Row>
      <H4>Auction #{a.number} · scheduled</H4>
      <PhaseChip phase="Scheduled" />
    </Row>
    <PriceRow a={a} />
    <Note>
      Deposits open {fmtDayTime(a.depositStart)} and close{' '}
      {fmtDayTime(a.depositEnd)}.
    </Note>
  </Card>
);

const ClaimCard = ({ a, phase }: { a: Auction; phase: Phase }) => {
  const { claim } = useAuctionActions();
  const now = useNow();
  const pos = useDeposit(a);
  const paused = claimsPaused(a, now);
  const flagged = useIsFlagged(a);
  const blocked = paused || flagged || tgldBlocked(a);
  const cancelled = phase === 'Cancelled';
  const deposit = pos?.deposit ?? ZERO;
  // Exact figures: what the claim paid once claimed, claimable(me) before;
  // the settlement estimate only while that read is loading.
  const claimable = useClaimable(a).data;
  const paid =
    pos?.claimed && pos.claimedFill !== undefined
      ? {
          filledBid: deposit.sub(pos.claimedRefund ?? ZERO),
          fill: pos.claimedFill,
          refund: pos.claimedRefund ?? ZERO,
        }
      : null;
  const s = paid ??
    claimable ??
    settlementFor(a, deposit, now) ?? {
      filledBid: ZERO,
      fill: ZERO,
      refund: deposit,
    };
  // nothing filled: the claim only returns the deposit
  const refundOnly = !isPositive(s.fill);
  const hasRefund = isPositive(s.refund);
  return (
    <Card $hot={isPositive(deposit) && !pos?.claimed}>
      <Row>
        <H4>
          Auction #{a.number} · {cancelled ? 'cancelled' : 'settled'}{' '}
          {fmtDay(a.cancelledAt ?? a.settledAt ?? a.fulfillmentEnd)}
        </H4>
        <PhaseChip phase={phase} />
      </Row>
      <Row>
        <K>Deposited by everyone</K>
        <V>
          {fmtM(a.totalDeposits)} {a.bidToken}
        </V>
      </Row>
      {!cancelled && (
        <Row>
          <K>Treasury funded</K>
          <V>
            {fmtM(a.funding)} {a.fillToken} · {fillPct(a)}% filled
          </V>
        </Row>
      )}
      {isPositive(deposit) ? (
        <>
          <Row>
            <K>Your deposit</K>
            <V>
              {fmt(deposit)} {a.bidToken}
            </V>
          </Row>
          {!refundOnly && (
            <Row>
              <K>Filled at {fmtPrice(a.price)}</K>
              <V>
                {fmt(s.filledBid)} {a.bidToken} → {fmt(s.fill)} {a.fillToken}
              </V>
            </Row>
          )}
          {hasRefund && (
            <Row>
              <K>Refunded Tokens</K>
              <V>
                {fmt(s.refund)} {a.bidToken}
              </V>
            </Row>
          )}
          <Row $start>
            {!pos?.claimed ? (
              <TxBtn
                disabled={blocked}
                onClick={async () => {
                  await claim(a);
                }}
              >
                {refundOnly ? 'Claim refund' : 'Claim'}
              </TxBtn>
            ) : (
              <Note>Claimed.</Note>
            )}
          </Row>
          {/* about the claim still to make: gone once claimed */}
          {!pos?.claimed && (
            <Note>
              {flagged
                ? FLAGGED_NOTE
                : tgldBlocked(a)
                ? TGLD_NOTE
                : paused
                ? `Claims are paused by the Temple until it unpauses, or ${fmtDayTime(
                    a.claimPauseEndsAt
                  )} at the latest.`
                : // chosen by what the claim pays, not the rounded %
                cancelled || refundOnly
                ? 'The Treasury declined to provide funding. Your deposit is fully refunded and claimable with no expiry.'
                : hasRefund
                ? `The Temple provided funding for ${Math.min(
                    99,
                    Math.max(1, fillPct(a))
                  )}% fill, claim your pro rata ${a.fillToken} and any ${
                    a.bidToken
                  } refund due with no expiry.`
                : `The Temple provided funding for 100% fill. Claim your ${a.fillToken} with no expiry.`}
            </Note>
          )}
        </>
      ) : (
        <Note>You had no deposit in this auction.</Note>
      )}
    </Card>
  );
};

// A deposit the compliance check moved out of the fill: refunded in full.
const ExcludedCard = ({ a }: { a: Auction }) => {
  const { withdrawExcluded } = useAuctionActions();
  const now = useNow();
  const pos = useDeposit(a);
  const flagged = useIsFlagged(a);
  if (!pos || !isPositive(pos.excluded)) return null;
  const paused = claimsPaused(a, now);
  // withdrawExcluded() pays bid tokens: only a TGLD bid needs authorisation
  const tgld = a.bidToken === 'TGLD' && a.tgldAuthorized === false;
  return (
    <Card>
      <Row>
        <H4>Excluded from #{a.number}</H4>
        <V>
          {fmt(pos.excluded)} {a.bidToken}
        </V>
      </Row>
      <Note>
        {flagged
          ? FLAGGED_NOTE
          : tgld
          ? TGLD_NOTE
          : paused
          ? `The auction is paused. You can withdraw this once it unpauses, or ${fmtDayTime(
              a.claimPauseEndsAt
            )} at the latest.`
          : 'This part of your deposit was taken out of the auction and is returned to you in full.'}
      </Note>
      <Row $start>
        <TxBtn
          $ghost
          disabled={paused || flagged || tgld}
          onClick={async () => {
            await withdrawExcluded(a);
          }}
        >
          Withdraw
        </TxBtn>
      </Row>
    </Card>
  );
};
