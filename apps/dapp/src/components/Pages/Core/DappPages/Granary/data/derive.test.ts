import { describe, expect, it } from 'vitest';
import { plain } from 'utils/amount';
import {
  fmtAmount,
  fmtM,
  fundedFraction,
  fmt,
  fmtPrice,
  parseTyped,
  phaseOf,
  settlementFor,
} from './derive';
import type { Auction } from './types';

const amount = (text: string, decimals = 18) => {
  const value = parseTyped(text, decimals);
  if (!value) throw new Error(`Not an amount: ${text}`);
  return value;
};

const DEPOSIT_START = new Date('2026-01-01T00:00:00Z');
const DEPOSIT_END = new Date('2026-01-08T00:00:00Z');
const FULFILLMENT_END = new Date('2026-01-10T00:00:00Z');

const auction = (over: Partial<Auction> = {}): Auction => ({
  id: '0x0000000000000000000000000000000000000001',
  bidToken: 'TEMPLE',
  fillToken: 'USDS',
  bidDecimals: 18,
  number: 1,
  price: amount('2'),
  depositStart: DEPOSIT_START,
  depositEnd: DEPOSIT_END,
  fulfillmentEnd: FULFILLMENT_END,
  claimPauseEndsAt: FULFILLMENT_END,
  outcome: 'None',
  paused: false,
  totalDeposits: amount('100'),
  funding: amount('200'),
  minDeposit: amount('1'),
  tgldAuthorized: null,
  ...over,
});

describe('parseTyped', () => {
  it.each([
    ['4,950.5', '4950.5'],
    ['1,234,567', '1234567'],
    [' 12 ', '12'],
    ['', '0'],
    ['5.', '5'],
    ['.5', '0.5'],
  ])('reads %j as %s', (text, value) => {
    expect(plain(amount(text))).toBe(value);
  });

  it.each([
    '1,5',
    '12,34',
    '1234,567',
    'abc',
    '1.2.3',
    '1e5',
    '0x10',
    '+1',
    '.',
    '-',
  ])('rejects %j', (text) => {
    expect(parseTyped(text, 18)).toBeNull();
  });

  it('rejects more decimal places than the token has', () => {
    expect(plain(amount('1.123456', 6))).toBe('1.123456');
    expect(parseTyped('1.1234567', 6)).toBeNull();
  });
});

describe('phaseOf', () => {
  const justBefore = (d: Date) => new Date(+d - 1);

  it('changes phase exactly at each boundary', () => {
    const a = auction();
    expect(phaseOf(a, justBefore(DEPOSIT_START))).toBe('Scheduled');
    expect(phaseOf(a, DEPOSIT_START)).toBe('Deposit');
    expect(phaseOf(a, justBefore(DEPOSIT_END))).toBe('Deposit');
    expect(phaseOf(a, DEPOSIT_END)).toBe('Fulfillment');
    expect(phaseOf(a, justBefore(FULFILLMENT_END))).toBe('Fulfillment');
    expect(phaseOf(a, FULFILLMENT_END)).toBe('Settlement');
  });

  it('lets an early settlement or a cancellation override the clock', () => {
    expect(phaseOf(auction({ outcome: 'Settled' }), DEPOSIT_START)).toBe(
      'Settlement'
    );
    expect(phaseOf(auction({ outcome: 'Cancelled' }), FULFILLMENT_END)).toBe(
      'Cancelled'
    );
  });
});

describe('fundedFraction', () => {
  it.each([
    ['nothing', '0', '0'],
    ['half', '100', '0.5'],
    ['all', '200', '1'],
    ['more than needed', '500', '1'],
  ])('is right when funded with %s', (_name, funding, share) => {
    const fraction = fundedFraction(auction({ funding: amount(funding) }));
    expect(plain(fraction)).toBe(share);
  });

  it('uses the filled bids from the contract over its own estimate', () => {
    const a = auction({ funding: amount('200'), filledBids: amount('25') });
    expect(plain(fundedFraction(a))).toBe('0.25');
  });

  it('is zero, not a division by zero, with no deposits', () => {
    const a = auction({ totalDeposits: amount('0') });
    expect(plain(fundedFraction(a))).toBe('0');
  });
});

describe('settlementFor', () => {
  it('splits a deposit into the filled part and the refund', () => {
    const s = settlementFor(
      auction({ funding: amount('50') }),
      amount('10'),
      FULFILLMENT_END
    );
    expect(s && plain(s.filledBid)).toBe('2.5');
    expect(s && plain(s.fill)).toBe('5');
    expect(s && plain(s.refund)).toBe('7.5');
  });

  it('rounds the refund down to the token and fills the rest', () => {
    const s = settlementFor(
      auction({
        bidDecimals: 6,
        totalDeposits: amount('3'),
        funding: amount('2'),
      }),
      amount('0.000004', 6),
      FULFILLMENT_END
    );
    expect(s && plain(s.filledBid)).toBe('0.000002');
    expect(s && plain(s.refund)).toBe('0.000002');
  });

  it('refunds a large deposit to the last unit', () => {
    const s = settlementFor(
      auction({ totalDeposits: amount('9000000'), funding: amount('6000000') }),
      amount('3000000'),
      FULFILLMENT_END
    );
    expect(s && plain(s.refund)).toBe('2000000');
  });

  it("doesn't show more fill than the contract pays", () => {
    const s = settlementFor(
      auction({
        bidDecimals: 6,
        totalDeposits: amount('28501'),
        funding: amount('8208'),
        filledBids: amount('4104'),
      }),
      amount('495'),
      FULFILLMENT_END
    );
    // the contract pays 142.554998…
    expect(s && fmt(s.fill)).toBe('142.55');
  });

  it('refunds everything after a cancellation', () => {
    const s = settlementFor(
      auction({ outcome: 'Cancelled' }),
      amount('10'),
      DEPOSIT_START
    );
    expect(s && plain(s.refund)).toBe('10');
    expect(s && plain(s.fill)).toBe('0');
  });

  it('has no answer before settlement', () => {
    expect(settlementFor(auction(), amount('10'), DEPOSIT_END)).toBeNull();
  });
});

describe('formatting', () => {
  it('fills an input box with every digit and no trailing zeros', () => {
    expect(plain(amount('4950'))).toBe('4950');
    expect(plain(amount('100.10'))).toBe('100.1');
    expect(plain(amount('123456789.123456789123456789'))).toBe(
      '123456789.123456789123456789'
    );
  });

  it.each([
    ['0.00001', '<0.0001'],
    ['0.05', '0.0500'],
    ['1.005', '1.00'],
    ['12.5', '12.50'],
  ])('shows a price of %s as %s', (text, shown) => {
    expect(fmtPrice(amount(text))).toBe(shown);
  });

  it('never shows a small positive amount as zero', () => {
    expect(fmtAmount(amount('0.001'))).toBe('<0.01');
    expect(fmtAmount(amount('0'))).toBe('0');
    expect(fmtAmount(amount('4950.126'))).toBe('4,950.13');
  });

  it.each([
    ['99999', '99,999'],
    ['1500000', '1.5M'],
    ['2000000', '2.0M'],
    ['999500000', '1,000M'],
  ])('shortens %s to %s', (text, shown) => {
    expect(fmtM(amount(text))).toBe(shown);
  });
});
