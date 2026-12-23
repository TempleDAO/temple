import { BigNumber } from 'ethers';
import { describe, expect, it } from 'vitest';
import { formatBigNumber, formatTemple, getBigNumberFromString } from './utils';

describe('getBigNumberFromString', () => {
  it.each([
    ['1', undefined, '1000000000000000000'],
    ['0.000000000000000001', undefined, '1'],
    ['1.5', 6, '1500000'],
    ['', undefined, '0'],
  ])('parses %j with %s decimals', (text, decimals, units) => {
    expect(getBigNumberFromString(text, decimals).toString()).toBe(units);
  });

  it('cuts off digits past the 18th instead of rounding up', () => {
    expect(getBigNumberFromString('0.9999999999999999999').toString()).toBe(
      '999999999999999999'
    );
  });

  it('reads back exactly what formatBigNumber wrote', () => {
    const balance = BigNumber.from('11071150167225647000001');
    expect(getBigNumberFromString(formatBigNumber(balance))).toEqual(balance);
  });
});

describe('formatTemple', () => {
  it('shortens large amounts and shows nothing as 0', () => {
    expect(formatTemple(getBigNumberFromString('11071.2'))).toBe('11.0712K');
    expect(formatTemple(null)).toBe('0');
    expect(formatTemple(BigNumber.from(0))).toBe('0');
  });
});
