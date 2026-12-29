import { BigRational } from '@mountainpath9/big-rational';
import type { TokenConfig } from 'constants/config/types';
import type { Amount } from './amount';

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
