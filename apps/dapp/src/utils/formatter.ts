import { formatBigNumber, getTokenInfo } from 'components/Vault/utils';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import { BigNumber } from 'ethers';

/**
 * Formats the input number to 2 decimals if it has decimals or no decimals if no decimals
 * @param n: number to format
 */
export const formatNumber = (n: number | string): number => {
  if (typeof n === 'string') n = Number(n);
  return n % 1 === 0 ? n : +Number(n).toFixed(2);
};

export const formatNumberWithCommas = (n: number | string): string => {
  if (typeof n === 'string') n = Number(n);
  return formatNumber(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const formatNumberWithCommasAndDecimals = (
  n: number | string
): string => {
  if (typeof n === 'string') n = Number(n);
  const fixed = Number(n).toFixed(2);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
};

export const formatNumberFixedDecimals = (
  n: number | string,
  decimals: number
): number => {
  if (typeof n === 'string') n = Number(n);
  return +Number(n).toFixed(decimals);
};

export const formatToken = (
  value: BigNumber | undefined,
  token: TICKER_SYMBOL
) => {
  if (!value) return '0';
  return `${formatNumberFixedDecimals(
    formatBigNumber(value, getTokenInfo(token).decimals),
    2
  )}`;
};

export const formatNumberAbbreviated = (number: number) => {
  const stringified = number.toString();
  const decimalPlaces = stringified.includes('.')
    ? stringified.split('.')[1].length
    : 0;
  const abbreviations = ['K', 'M', 'B'];

  const localeFormatted =
    decimalPlaces > 3
      ? number.toLocaleString('en-US', {
          minimumFractionDigits: 4,
        })
      : number.toLocaleString('en-US');

  const thousandsSeparatorCount = localeFormatted.split(',').length - 1;

  if (thousandsSeparatorCount > 0) {
    const scaledNumber = number / Math.pow(1000, thousandsSeparatorCount);
    const numericValue = parseFloat(scaledNumber.toFixed(3));
    const displayString =
      scaledNumber.toFixed(3).replace('.', ',') +
      abbreviations[thousandsSeparatorCount - 1];
    return {
      number: numericValue,
      string: displayString,
    };
  } else {
    return {
      number: parseFloat(number.toString()),
      string: number.toString(),
    };
  }
};
