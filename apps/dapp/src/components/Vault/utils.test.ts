import { BigNumber } from 'ethers';
import { describe, expect, it } from 'vitest';
import { formatBigNumber, formatTemple, getBigNumberFromString } from './utils';

describe('getBigNumberFromString', () => {
  it.each([
    ['1', undefined, '1000000000000000000'],
    ['0.000000000000000001', undefined, '1'],
    ['1.5', 6, '1500000'],
    ['.5', undefined, '500000000000000000'],
    ['', undefined, '0'],
  ])('parses %j with %s decimals', (text, decimals, units) => {
    expect(getBigNumberFromString(text, decimals).toString()).toBe(units);
  });

  it('cuts off digits past the 18th instead of rounding up', () => {
    expect(getBigNumberFromString('0.9999999999999999999').toString()).toBe(
      '999999999999999999'
    );
  });

  it.each([
    ['1.1234567', 6],
    ['.', 6],
    ['abc', 18],
    ['0x10', 18],
  ])('refuses %j with %s decimals', (text, decimals) => {
    expect(() => getBigNumberFromString(text, decimals)).toThrow();
  });

  it('reads back exactly what formatBigNumber wrote', () => {
    const balance = BigNumber.from('11071150167225647000001');
    expect(getBigNumberFromString(formatBigNumber(balance))).toEqual(balance);
  });
});

describe('formatBigNumber', () => {
  it.each([
    ['1000000000000000000', undefined, '1.0'],
    ['1500000', 6, '1.5'],
  ])('writes %s with %s decimals', (units, decimals, text) => {
    expect(formatBigNumber(BigNumber.from(units), decimals)).toBe(text);
  });
});

describe('formatTemple', () => {
  it('shortens large amounts and shows nothing as 0', () => {
    expect(formatTemple(getBigNumberFromString('11071.2'))).toBe('11.0712K');
    expect(formatTemple(null)).toBe('0');
    expect(formatTemple(BigNumber.from(0))).toBe('0');
  });
});
