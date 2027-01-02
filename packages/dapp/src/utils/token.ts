import { BigRational } from '@mountainpath9/big-rational';
import type { TokenConfig } from 'constants/config/types';
import { type Amount, isPositive } from './amount';

export type Token = TokenConfig & {
  // from base units, as contracts count them
  brFromBi: (v: bigint) => Amount;
  // to base units; cuts off anything finer than one
  biFromBr: (v: Amount) => bigint;
};

// To change a token's decimals, make a new one: its conversions keep the
// decimals it was made with.
export const newToken = (config: TokenConfig): Token => {
  const decimals = BigInt(config.decimals);
  return {
    ...config,
    brFromBi: (v) => BigRational.fromBigIntWithDecimals(v, decimals),
    biFromBr: (v) => v.toBigIntWithDecimals(decimals),
  };
};

// An amount that must not be sent. The codes are the contracts' error names.
export class AmountError extends Error {
  constructor(
    public code: 'ExpectedNonZero' | 'InvalidAmount',
    message: string
  ) {
    super(message);
    this.name = 'AmountError';
  }
}

// An amount to send, in base units. Throws for zero, and for an amount finer
// than a base unit, which biFromBr would cut.
export const baseUnits = (token: Token, amount: Amount): bigint => {
  if (!isPositive(amount))
    throw new AmountError('ExpectedNonZero', 'The amount must be above zero');
  const units = token.biFromBr(amount);
  if (!token.brFromBi(units).eq(amount))
    throw new AmountError(
      'InvalidAmount',
      `${token.symbol} has at most ${token.decimals} decimal places`
    );
  return units;
};
