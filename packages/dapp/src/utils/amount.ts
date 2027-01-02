import { BigRational, RoundMode } from '@mountainpath9/big-rational';

// A token amount in whole tokens, exact. It doesn't know its token's decimals.
export type Amount = BigRational;

export const ZERO = BigRational.ZERO;

// A contract's 18-decimal fixed-point number that isn't a token amount: a
// ratio, a rate or a price.
export const brFromWei = (v: bigint): BigRational =>
  BigRational.fromBigIntWithDecimals(v, 18n);

// A subgraph's decimal string ("12.5"; also "1.5E-7").
export const fromDecimal = (text: string): Amount => {
  const [mantissa, exp = '0'] = text.trim().toLowerCase().split('e');
  return BigRational.fromDecimalString(mantissa).mul(
    BigRational.TEN.pow(BigInt(exp))
  );
};

// Down to a whole number of the token's base units, as the contracts round
// what they pay out.
export const roundDown = (d: Amount, decimals: number) =>
  d.round(10n ** BigInt(decimals), RoundMode.DOWN);

// A typed amount, or undefined if it isn't a number or is finer than the token's
// base unit.
export const parsedAmount = (
  text: string,
  decimals: number
): Amount | undefined => {
  const v = BigRational.parseDecimalString(text);
  return v?.eq(roundDown(v, decimals)) ? v : undefined;
};

export const sumBr = (values: Amount[]) =>
  values.reduce((sum, v) => sum.add(v), ZERO);

export const isPositive = (d?: Amount | null) => !!d && d.gt(ZERO);

// For display and percentages only: a float, so the last digits can be off.
export const toNumber = (d: Amount) => d.toNumber();

// For an input box or a URL: every digit, without trailing zeros. No token
// has more than 18 decimals.
export const plain = (d: Amount) => d.toDecimalString(18).replace(/\.?0+$/, '');
