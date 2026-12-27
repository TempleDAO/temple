import { describe, expect, it } from 'vitest';
import { fromDecimal } from './amount';
import { formatNumberAbbreviated, formatToken } from './formatter';

describe('formatNumberAbbreviated', () => {
  it.each([
    [75_000_000, '75M'],
    [72_500_000, '72.5M'],
    [1_234_567.891, '1.235M'],
    [250_000, '250K'],
    [-1_500, '-1.5K'],
    [2_000_000_000, '2B'],
    [999, '999'],
    [0, '0'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatNumberAbbreviated(value).string).toBe(expected);
  });
});

describe('formatToken', () => {
  it.each([
    ['1234.5', '1234.5'],
    ['1234.567', '1234.57'],
    ['100', '100'],
    ['0.001', '0'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatToken(fromDecimal(value))).toBe(expected);
  });
});
