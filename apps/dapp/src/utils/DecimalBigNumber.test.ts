import { BigNumber } from 'ethers';
import { describe, expect, it } from 'vitest';
import { DecimalBigNumber } from './DecimalBigNumber';

const dbn = (text: string, decimals = 18) =>
  DecimalBigNumber.parseUnits(text, decimals);

describe('DecimalBigNumber', () => {
  it('keeps every digit of an 18-decimal amount', () => {
    const text = '123456789.123456789123456789';
    expect(dbn(text).toBN(18).toString()).toBe('123456789123456789123456789');
    expect(dbn(text).formatUnits()).toBe(text);
  });

  it('cuts off digits past the token decimals instead of rounding up', () => {
    expect(dbn('1.9999999', 6).toBN(6).toString()).toBe('1999999');
  });

  it('refuses a lone decimal point', () => {
    expect(() => dbn('.')).toThrow();
  });

  it.each([
    ['1.4', '1'],
    ['1.5', '2'],
    ['-1.4', '-1'],
    ['-1.5', '-2'],
    ['-0.4', '0'],
    ['-0.5', '-1'],
  ])('rounds %s to %s when rescaled to fewer decimals', (from, to) => {
    expect(dbn(from).toBN(0).toString()).toBe(to);
  });

  it('adds, subtracts and compares amounts with different decimals', () => {
    const usdc = dbn('1.5', 6);
    const temple = dbn('0.000000000000000001');
    expect(usdc.add(temple).formatUnits()).toBe('1.500000000000000001');
    expect(usdc.sub(temple).formatUnits()).toBe('1.499999999999999999');
    expect(usdc.gt(temple)).toBe(true);
    expect(dbn('1.5', 6).lte(dbn('1.5', 18))).toBe(true);
    expect(dbn('1.5', 6).lt(dbn('1.5', 18))).toBe(false);
  });

  it('multiplies without losing precision', () => {
    expect(dbn('1.000001', 6).mul(dbn('1.000001', 6)).formatUnits()).toBe(
      '1.000002000001'
    );
  });

  it.each([
    ['1', '3', '0.333333'],
    ['2', '3', '0.666667'],
    ['-2', '3', '-0.666667'],
    ['1', '2000000', '0.000001'],
    ['-1', '2000000', '-0.000001'],
    ['1', '-2000000', '-0.000001'],
  ])('divides %s by %s, rounding half away from zero', (a, b, result) => {
    expect(dbn(a).div(dbn(b), 6).formatUnits()).toBe(result);
  });

  it('refuses a fractional number of decimals', () => {
    expect(() => DecimalBigNumber.fromBN(BigNumber.from(1), 1.5)).toThrow(
      RangeError
    );
  });
});
