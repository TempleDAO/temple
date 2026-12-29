import { BigRational, RoundMode } from '@mountainpath9/big-rational';
import { BigNumber } from 'ethers';

// A token amount in whole tokens, exact. It doesn't know its token's decimals.
export type Amount = BigRational;

export const ZERO = BigRational.ZERO;

// Base units (or their decimal string) with the token's decimals.
export const fromUnits = (
  v: BigNumber | bigint | string,
  decimals = 18
): Amount =>
  BigRational.fromBigIntWithDecimals(
    BigNumber.from(v).toBigInt(),
    BigInt(decimals)
  );

// Base units, for a contract call. Cuts off anything finer than a unit.
export const toBaseUnits = (d: Amount, decimals = 18): bigint =>
  d.toBigIntWithDecimals(BigInt(decimals));

// The same for a call that still uses ethers
export const toUnits = (d: Amount, decimals = 18) =>
  BigNumber.from(toBaseUnits(d, decimals));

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

export const isPositive = (d?: Amount | null) => !!d && d.gt(ZERO);

// For display and percentages only: a float, so the last digits can be off.
export const toNumber = (d: Amount) => d.toNumber();

// For an input box or a URL: every digit, without trailing zeros. No token
// has more than 18 decimals.
export const plain = (d: Amount) => d.toDecimalString(18).replace(/\.?0+$/, '');
