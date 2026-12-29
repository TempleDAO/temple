import { describe, expect, it } from 'vitest';
import app from 'constants/config/preview';
import { fromDecimal, ZERO } from 'utils/amount';
import { newToken } from 'utils/token';
import {
  borrowAt,
  isOverMaxLtv,
  liquidationAt,
  ltvOf,
  ltvSliderAt,
  maxBorrow,
  maxText,
  maxWithdraw,
  minSupply,
  partAt,
  type Position,
  showLtv,
  sliderAt,
  typed,
  withdrawAt,
} from './math';

const d = fromDecimal;
const TPI = d('1.23');

const position = (collateral: string, debt: string): Position => ({
  collateral: d(collateral),
  currentDebt: d(debt),
  maxBorrow: d('1000000'),
  loanToValueRatio: ltvOf(d(debt), d(collateral), TPI)?.div(d('100')) ?? ZERO,
});

describe('typed', () => {
  it.each([
    ['', '0.00'],
    ['12.5', '12.50'],
    ['0.', '0.00'],
    ['1,5', '0.00'],
    ['abc', '0.00'],
    ['1.123456789012345678', '1.12'],
    ['1.1234567890123456789', '0.00'],
  ])('reads %j as %s', (text, shown) => {
    expect(typed(text, app.tokens.daiToken).toDecimalString(2)).toBe(shown);
  });

  it("allows only the token's own decimals", () => {
    const token = newToken({ ...app.tokens.daiToken, decimals: 6 });
    expect(typed('1.123456', token)).toEqual(d('1.123456'));
    expect(typed('1.1234567', token)).toEqual(ZERO);
  });
});

describe('loan to value', () => {
  it('is the debt over what the collateral is worth', () => {
    expect(showLtv(ltvOf(d('500'), d('1000'), TPI))).toBe('40.65%');
    // repaying more than the debt
    expect(showLtv(ltvOf(d('-5'), d('1000'), TPI))).toBe('0.00%');
  });

  it('is unknown without collateral or a price, which blocks borrowing', () => {
    expect(ltvOf(d('500'), ZERO, TPI)).toBeUndefined();
    const noPrice = ltvOf(ZERO, d('1000'), ZERO);
    expect(showLtv(noPrice)).toBe('–');
    expect(ltvSliderAt(noPrice)).toBe(0);
    expect(isOverMaxLtv(noPrice)).toBe(true);
  });

  it('may reach the max but not pass it', () => {
    expect(isOverMaxLtv(d('85'))).toBe(false);
    expect(isOverMaxLtv(d('85.000001'))).toBe(true);
  });
});

describe('the most a form takes', () => {
  it('borrows up to the max LTV, or what is available', () => {
    const p = position('1000', '500');
    expect(maxText(maxBorrow(p, TPI))).toBe('545.50');
    expect(maxText(maxBorrow(p, TPI, d('100.129')))).toBe('100.12');
    expect(maxText(maxBorrow(undefined, TPI))).toBe('0.00');
  });

  it('withdraws down to the max LTV, or what is available', () => {
    const p = position('1000', '500');
    // 1000 - 500 / 0.85 / 1.23 = 521.7599..., not rounded up to 521.76
    expect(maxText(maxWithdraw(p, TPI))).toBe('521.75');
    expect(maxText(maxWithdraw(p, TPI, d('20')))).toBe('20.00');
  });

  it('withdraws nothing against a debt until the price is known', () => {
    expect(maxText(maxWithdraw(position('1000', '500'), ZERO))).toBe('0.00');
    expect(maxText(maxWithdraw(position('1000', '0'), ZERO))).toBe('1000.00');
  });
});

it('finds the collateral that a loan needs', () => {
  expect(minSupply(d('850')).toDecimalString(2)).toBe('1000.00');
});

describe('sliders', () => {
  const p = position('1000', '500');

  it('borrows from the current LTV up to the max', () => {
    expect(borrowAt('0', p, TPI)).toBe('0');
    expect(borrowAt('60', p, TPI)).toBe('127.30');
    expect(borrowAt('100', p, TPI)).toBe('545.50');
  });

  it('withdraws from the current LTV up to the max', () => {
    expect(withdrawAt('0', p, TPI)).toBe('0');
    expect(withdrawAt('60', p, TPI)).toBe('202.93');
    expect(withdrawAt('100', p, TPI)).toBe(maxText(maxWithdraw(p, TPI)));
  });

  it('sits where the amount puts it', () => {
    expect(sliderAt(d('25'), d('50'))).toBe(50);
    expect(sliderAt(d('25'), ZERO)).toBe(0);
    expect(ltvSliderAt(d('42.5'))).toBe(50);
    expect(partAt('25', d('50')).toDecimalString(2)).toBe('12.50');
  });
});

it('finds the TPI and the debt that liquidate the collateral', () => {
  const at = liquidationAt(d('500'), d('1000'), TPI, d('0.9'));
  expect(at.tpi.toDecimalString(3)).toBe('0.556');
  expect(at.debt.toDecimalString(2)).toBe('1107.00');
});
