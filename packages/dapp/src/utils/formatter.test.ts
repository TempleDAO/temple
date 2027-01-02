import { describe, expect, it } from 'vitest';
import { fromDecimal } from './amount';
import {
  formatNumberAbbreviated,
  formatToken,
  formatTokenWithCommas,
  formatUsd,
} from './formatter';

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

describe('formatTokenWithCommas', () => {
  it.each([
    ['0', '0'],
    ['999.99', '999.99'],
    ['1234.5', '1,234.5'],
    ['1234567.891', '1,234,567.89'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatTokenWithCommas(fromDecimal(value))).toBe(expected);
  });
});

describe('formatUsd', () => {
  it.each([
    ['0', '$0.00'],
    ['1234.5', '$1,234.50'],
    ['1234567.895', '$1,234,567.90'],
    // more digits than a float holds
    ['9007199254740993.01', '$9,007,199,254,740,993.01'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatUsd(fromDecimal(value))).toBe(expected);
  });
});
