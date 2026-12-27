import { BigRational, RoundMode } from '@mountainpath9/big-rational';
import { BigNumber } from 'ethers';
import type { Amount, Auction, Phase, Token } from './types';

// Client-side derivations over auction fields. Pass the indexer's block time
// (useNow) as `now`, not the wall clock.

export const pairIdOf = (bid: Token, fill: Token) =>
  `${bid}-${fill}`.toLowerCase();

export const pairName = (bid: Token, fill: Token) => `${bid} → ${fill}`;

export const auctionName = (a: Auction) =>
  `${pairName(a.bidToken, a.fillToken)} #${a.number}`;

export const phaseOf = (a: Auction, now: Date): Phase => {
  if (a.outcome === 'Cancelled') return 'Cancelled';
  if (a.outcome === 'Settled' || now >= a.fulfillmentEnd) return 'Settlement';
  if (now >= a.depositEnd) return 'Fulfillment';
  if (now >= a.depositStart) return 'Deposit';
  return 'Scheduled';
};

export const isRunning = (p: Phase) => p !== 'Settlement' && p !== 'Cancelled';

// The phase a cancelled auction was in when it was cancelled.
export const phaseAtCancel = (a: Auction): Phase => {
  const t = a.cancelledAt;
  if (!t) return 'Cancelled';
  return t >= a.fulfillmentEnd
    ? 'Settlement'
    : t >= a.depositEnd
      ? 'Fulfillment'
      : t >= a.depositStart
        ? 'Deposit'
        : 'Scheduled';
};

// When the auction ends: cancelled, settled early, or at fulfillment's end.
export const endedAt = (a: Auction) =>
  a.cancelledAt ?? a.settledAt ?? a.fulfillmentEnd;

// The time the current phase ends; for a finished auction, when it ended.
export const deadlineOf = (a: Auction, p: Phase) =>
  p === 'Scheduled'
    ? a.depositStart
    : p === 'Deposit'
      ? a.depositEnd
      : endedAt(a);

/* ---------- amounts ---------- */

export const ZERO = BigRational.ZERO;

// A whole number as an Amount, e.g. seconds in a day.
export const whole = (n: number) => BigRational.from(BigInt(n), 1n);

// Base units (or their decimal string) with the token's decimals.
export const fromUnits = (v: BigNumber | string, decimals: number) =>
  BigRational.fromBigIntWithDecimals(
    BigNumber.from(v).toBigInt(),
    BigInt(decimals)
  );

// Down to a whole number of the token's base units, as the contracts round
// what they pay out.
export const roundDown = (d: Amount, decimals: number) =>
  d.round(10n ** BigInt(decimals), RoundMode.DOWN);

export const isPositive = (d?: Amount | null) => !!d && d.gt(ZERO);

// For display and percentages only: a float, so the last digits can be off.
export const toNumber = (d: Amount) => d.toNumber();

// For an input box or a URL: every digit, without trailing zeros. No token
// has more than 18 decimals.
export const plain = (d: Amount) => d.toDecimalString(18).replace(/\.?0+$/, '');

// A typed amount, or null if it isn't a valid number with at most `decimals`
// decimal places. Commas only group thousands: "1,5" is rejected, not read
// as 15.
export const parseTyped = (text: string, decimals = 18): Amount | null => {
  const t = text.trim();
  if (t.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) return null;
  const v = BigRational.parseDecimalString(t.replace(/,/g, '') || '0');
  return v?.eq(roundDown(v, decimals)) ? v : null;
};

/* ---------- auction outcome ---------- */

// The share of the deposits the funding fills, from 0 to 1.
export const fundedFraction = (a: Auction): Amount => {
  // settlement().filledBids: exact, including the contract's rounding
  const [funded, needed] = a.filledBids
    ? [a.filledBids, a.totalDeposits]
    : [a.funding, a.totalDeposits.mul(a.price)];
  return isPositive(needed)
    ? BigRational.min(BigRational.ONE, funded.div(needed))
    : ZERO;
};

export const fillPct = (a: Auction) =>
  Math.round(toNumber(fundedFraction(a)) * 100);

// What claim() pays one depositor: the pro-rata fill and the unfilled refund.
export const settlementFor = (a: Auction, deposit: Amount, now: Date) => {
  const p = phaseOf(a, now);
  if (p === 'Cancelled')
    return { filledBid: ZERO, fill: ZERO, refund: deposit };
  if (p !== 'Settlement') return null;
  const filled = deposit.mul(fundedFraction(a));
  const refund = roundDown(deposit.sub(filled), a.bidDecimals);
  // The fill is its own share: the unit the refund rounds off buys nothing.
  return { filledBid: deposit.sub(refund), fill: filled.mul(a.price), refund };
};

/* ---------- formatting ---------- */

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const pad = (n: number) => String(n).padStart(2, '0');

// Up to two decimals, so a fractional amount doesn't round away: "4,950",
// "12.5", "0.4".
export const fmt = (d: Amount) =>
  toNumber(d).toLocaleString('en-US', { maximumFractionDigits: 2 });

// An amount in a message: like fmt, but a positive amount that rounds to 0
// reads "<0.01", so it can't be mistaken for none.
export const fmtAmount = (d: Amount) => {
  const s = fmt(d);
  return s === '0' && isPositive(d) ? '<0.01' : s;
};

// A typed amount, rounded for display, e.g. in a notification. The amount
// sent is still the typed one, in full.
export const fmtTyped = (text: string) => fmtAmount(parseTyped(text) ?? ZERO);

const fmtWhole = (n: number) =>
  n.toLocaleString('en-US', { maximumFractionDigits: 0 });

// Millions for big figures; small ones in full, so a quiet auction doesn't read "0.0M".
export const fmtM = (d: Amount) => {
  const n = toNumber(d);
  if (Math.abs(n) < 100_000) return fmtWhole(n);
  const m = n / 1e6;
  // toPrecision(3) turns to exponent notation from 999.5M
  if (Math.abs(m) >= 999.5) return `${fmtWhole(m)}M`;
  let s = m.toPrecision(3);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '.0');
  return `${s}M`;
};

export const fmtPrice = (d: Amount) => {
  const p = toNumber(d);
  if (p > 0 && p < 0.0001) return '<0.0001';
  return p.toFixed(p < 0.1 ? 4 : 2);
};

export const fmtMonth = (d: Date) => MONTHS[d.getUTCMonth()];
export const fmtDay = (d: Date) => `${d.getUTCDate()} ${fmtMonth(d)}`;
export const fmtTime = (d: Date) =>
  `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
export const fmtDayTime = (d: Date) => `${fmtDay(d)} ${fmtTime(d)} UTC`;
export const fmtDayYear = (d: Date) => `${fmtDay(d)} ${d.getUTCFullYear()}`;
export const fmtRange = (a: Date, b: Date) =>
  a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} – ${fmtDay(b)}`
    : `${fmtDay(a)} – ${fmtDay(b)}`;

// Time left: days and hours, hours and minutes under a day, minutes under an hour.
export const fmtLeft = (from: Date, to: Date) => {
  const m = Math.max(0, Math.floor((+to - +from) / 6e4));
  const h = Math.floor(m / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h >= 1) return `${h}h ${m % 60}m`;
  return m >= 1 ? `${m}m` : 'under a minute';
};

export const addDays = (d: Date, days: number) => new Date(+d + days * 864e5);
