import { millify } from 'millify';

import { type Amount, toNumber } from 'utils/amount';

export const formatTemple = (value: Amount) =>
  millify(toNumber(value), { precision: 4 });
