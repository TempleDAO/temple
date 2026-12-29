import { describe, expect, it } from 'vitest';
import {
  brFromWei,
  fromDecimal,
  parsedAmount,
  plain,
  roundDown,
  sumBr,
} from './amount';

it('rounds down to whole base units', () => {
  expect(plain(roundDown(fromDecimal('1.9999999'), 6))).toBe('1.999999');
});

it('reads a ratio with 18 decimals', () => {
  expect(plain(brFromWei(850000000000000000n))).toBe('0.85');
});

describe('parsedAmount', () => {
  it.each([
    ['1.5', '1.5'],
    ['1.123456', '1.123456'],
    ['1.1234560', '1.123456'],
    ['.5', '0.5'],
    ['5.', '5'],
  ])('reads %j with 6 decimals as %s', (text, shown) => {
    const v = parsedAmount(text, 6);
    expect(v && plain(v)).toBe(shown);
  });

  it.each(['', '.', 'abc', '1,5', '1.1234567'])(
    'refuses %j with 6 decimals',
    (text) => {
      expect(parsedAmount(text, 6)).toBeUndefined();
    }
  );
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

it('adds amounts up', () => {
  expect(plain(sumBr([]))).toBe('0');
  expect(plain(sumBr(['0.1', '0.2', '3'].map(fromDecimal)))).toBe('3.3');
});
