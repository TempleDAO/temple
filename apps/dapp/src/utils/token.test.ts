import { describe, expect, it } from 'vitest';
import { fromDecimal, plain } from './amount';
import { baseUnits, newToken } from './token';

const token = (decimals: number) =>
  newToken({ chainId: 1, name: 'T', symbol: 'T', address: '0x', decimals });

describe('a token', () => {
  it.each([
    [18, 11071150167225647000001n, '11071.150167225647000001'],
    [9, 1500000000n, '1.5'],
    [6, 1500000n, '1.5'],
    [6, 0n, '0'],
  ])('with %s decimals reads %s as %s, and back', (decimals, units, text) => {
    const amount = token(decimals).brFromBi(units);
    expect(plain(amount)).toBe(text);
    expect(token(decimals).biFromBr(amount)).toBe(units);
  });

  it('cuts off digits finer than a base unit instead of rounding up', () => {
    expect(token(6).biFromBr(fromDecimal('1.9999999'))).toBe(1999999n);
  });
});

describe('baseUnits', () => {
  it('converts an amount the token can hold', () => {
    expect(baseUnits(token(6), fromDecimal('1.999999'))).toBe(1999999n);
  });

  it.each([
    ['0', 'ExpectedNonZero'],
    ['1.9999999', 'InvalidAmount'],
    ['0.0000001', 'InvalidAmount'],
  ])('refuses %s', (text, code) => {
    expect(() => baseUnits(token(6), fromDecimal(text))).toThrow(
      expect.objectContaining({ code })
    );
  });
});
