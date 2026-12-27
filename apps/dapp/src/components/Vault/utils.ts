import { millify } from 'millify';

import { type Amount, toNumber } from 'utils/amount';

import { getAppConfig } from 'constants/config';
import { TokenConfig } from 'constants/config/types';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';

const { tokens } = getAppConfig();

export const formatTemple = (value: Amount) =>
  millify(toNumber(value), { precision: 4 });

export const getTokenInfo = (symbol: TICKER_SYMBOL): TokenConfig => {
  const token = Object.values(tokens).find((t) => t.symbol === symbol);
  if (!token) throw new Error(`No token configured for ${symbol}`);
  return token;
};
