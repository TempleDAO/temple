import { describe, expect, it } from 'vitest';
import app from 'constants/config/preview';
import { type Amount, fromDecimal, ZERO } from 'utils/amount';
import { newToken } from 'utils/token';
import {
  borrowAt,
  collateralAt,
  debtAt,
  isOverMaxLtv,
  isRepayAll,
  ltvOf,
  MAX_LTV,
  maxBorrow,
  maxRepay,
  maxText,
  maxWithdraw,
  minText,
  missingCollateral,
  partAt,
  type Position,
  repayAt,
  showLimit,
  showLtv,
  sliderAt,
  tpiAt,
  typed,
  withdrawAt,
} from './math';

const d = fromDecimal;
const TPI = d('1.23');

const position = (collateral: string, debt: string): Position => ({
  collateral: d(collateral),
  currentDebt: d(debt),
  maxBorrow: d('1000000'),
  loanToValueRatio: ltvOf(d(debt), d(collateral), TPI) ?? ZERO,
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
    expect(isOverMaxLtv(noPrice)).toBe(true);
  });

  it('may reach the max but not pass it', () => {
    expect(isOverMaxLtv(d('0.85'))).toBe(false);
    expect(isOverMaxLtv(d('0.85000001'))).toBe(true);
  });

  it('finds the debt, collateral or TPI that gives an LTV', () => {
    const ltv = d('0.9');
    expect(debtAt(ltv, d('1000'), TPI).toDecimalString(2)).toBe('1107.00');
    expect(collateralAt(ltv, d('1107'), TPI)).toEqual(d('1000'));
    expect(tpiAt(ltv, d('500'), d('1000')).toDecimalString(3)).toBe('0.556');
  });

  it('shows a limit without trailing zeros', () => {
    expect(showLimit(MAX_LTV)).toBe('85%');
    expect(showLimit(d('0.925'))).toBe('92.5%');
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

describe('the collateral missing for a loan of 1000', () => {
  const missing = (collateral: string, debt: string, tpi: string) =>
    missingCollateral(position(collateral, debt), d('1000'), d(tpi));

  it.each([
    // 980.392... and 512.836...: a cent less would pass the max LTV
    ['0', '0', '1.2', '980.40'],
    ['0', '0', '2.294037', '512.84'],
    ['600', '1100', '2.294037', '476.97'],
    ['1000', '1500', '2.294037', '282.10'],
  ])(
    'with %s TEMPLE, %s DAI of debt and a TPI of %s, is %s',
    (collateral, debt, tpi, shown) => {
      const m = missing(collateral, debt, tpi);
      expect(m && minText(m)).toBe(shown);
      const total = d(collateral).add(d(shown));
      const ltvWith = (supplied: Amount) =>
        ltvOf(d(debt).add(d('1000')), supplied, d(tpi));
      expect(ltvWith(total)?.gt(MAX_LTV)).toBe(false);
      expect(ltvWith(total.sub(d('0.01')))?.gt(MAX_LTV)).toBe(true);
    }
  );

  it('is nothing when there is enough', () => {
    expect(missing('2000', '1000', '2.294037')?.gt(ZERO)).toBe(false);
  });

  it('is unknown until the price is', () => {
    expect(missing('0', '0', '0')).toBeUndefined();
  });
});

describe('repaying', () => {
  it.each([
    // plenty of DAI
    ['1000.006', '5000', '1000.01', true],
    ['1000.004', '5000', '1000.01', true],
    ['0.004', '5000', '0.01', true],
    ['0.004', '0.005', '0.01', true],
    // enough for the debt with a day's interest, and just short of it
    ['1000', '1000.1', '1000.00', true],
    ['1000', '1000.09', '1000.00', false],
    // almost exactly the debt
    ['1000.006', '1000.007', '1000.00', false],
    ['1000.004', '1000.001', '1000.00', false],
    // well short, and no debt
    ['1000', '400.129', '400.12', false],
    ['0', '5000', '0.00', false],
  ])(
    'a debt of %s with %s DAI: the max is %s, repaying all: %s',
    (debt, balance, max, all) => {
      expect(maxRepay(d(debt), d(balance))).toBe(max);
      expect(isRepayAll(d(max), d(debt), d(balance))).toBe(all);
      // any other amount has to fit the wallet
      if (!all) expect(d(max).lte(d(balance))).toBe(true);
    }
  );

  it('repays all from the debt cut to the cent, or more', () => {
    expect(isRepayAll(d('1000'), d('1000.006'), d('5000'))).toBe(true);
    expect(isRepayAll(d('999.99'), d('1000.006'), d('5000'))).toBe(false);
    expect(isRepayAll(d('6000'), d('1000'), d('5000'))).toBe(true);
  });

  it('is the max at the end of the slider, and a share below it', () => {
    expect(repayAt('100', d('0.004'), d('5000'))).toBe('0.01');
    expect(repayAt('100', d('1000.006'), d('1000.007'))).toBe('1000.00');
    expect(repayAt('100', d('1000'), d('400.129'))).toBe('400.12');
    expect(repayAt('99', d('1000'), d('400.129'))).toBe('400.12');
    expect(repayAt('50', d('1000.019'), d('5000'))).toBe('500.00');
  });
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
    expect(sliderAt(d('0.425'), MAX_LTV)).toBe(50);
    expect(partAt('25', d('50')).toDecimalString(2)).toBe('12.50');
  });
});
