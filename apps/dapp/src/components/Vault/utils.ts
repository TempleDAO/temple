import { millify } from 'millify';
import { BigNumber } from 'ethers';
import { parseUnits, formatUnits } from 'ethers/lib/utils';

import { fromAtto } from 'utils/bigNumber';

import { Nullable } from 'types/util';

import env from 'constants/env';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import { Tokens, Token } from 'constants/env/types';

export const formatTemple = (templeValue: Nullable<number | BigNumber>) => {
  if (!templeValue) {
    return '0';
  }

  const amount =
    typeof templeValue === 'number' ? templeValue : fromAtto(templeValue);

  return millify(amount, { precision: 4 });
};

export const getBigNumberFromString = (
  number: string,
  tokenDecimals?: number
) => {
  // make sure number doesn't have more than 18 decimals
  // eslint-disable-next-line prefer-const
  let [int, decimals] = (number || '0').split('.');

  if (decimals && decimals.length > 18) {
    decimals = decimals.substring(0, 18);
  }
  const fixedNumber = decimals ? `${int}.${decimals}` : int;
  const bigNumber = parseUnits(fixedNumber, tokenDecimals ?? 18);

  return bigNumber;
};

export const formatBigNumber = (number: BigNumber, decimals?: number) => {
  return formatUnits(number, decimals ?? 18);
};

export const getTokenInfo = (symbol: TICKER_SYMBOL): Token => {
  const tokenInFormat = symbol.toLowerCase().replace('$', '') as keyof Tokens;
  const tokenInfo = env.tokens[tokenInFormat];
  return tokenInfo;
};
