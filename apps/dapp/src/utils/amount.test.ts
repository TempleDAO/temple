import { BigNumber } from 'ethers';
import { describe, expect, it } from 'vitest';
import {
  fromDecimal,
  fromUnits,
  plain,
  roundDown,
  toBaseUnits,
} from './amount';

describe('base units', () => {
  it.each([
    ['1000000000000000000', undefined, '1'],
    ['11071150167225647000001', undefined, '11071.150167225647000001'],
    ['1500000', 6, '1.5'],
    ['0', undefined, '0'],
  ])(
    'reads %s with %s decimals, and writes it back',
    (units, decimals, text) => {
      const amount = fromUnits(BigNumber.from(units), decimals);
      expect(plain(amount)).toBe(text);
      expect(toBaseUnits(amount, decimals).toString()).toBe(units);
    }
  );

  it('cuts off digits finer than a unit instead of rounding up', () => {
    expect(toBaseUnits(fromDecimal('0.9999999999999999999')).toString()).toBe(
      '999999999999999999'
    );
    expect(plain(roundDown(fromDecimal('1.9999999'), 6))).toBe('1.999999');
  });
});

describe('fromDecimal', () => {
  it.each([
    ['12.5', '12.5'],
    ['.5', '0.5'],
    ['1.5E-7', '0.00000015'],
    ['1.5e+3', '1500'],
  ])('reads %s as %s', (text, shown) => {
    expect(plain(fromDecimal(text))).toBe(shown);
  });

  it.each(['', '.', 'abc', '0x10'])('refuses %j', (text) => {
    expect(() => fromDecimal(text)).toThrow();
  });
});
