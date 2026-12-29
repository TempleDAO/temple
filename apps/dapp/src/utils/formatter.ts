import type { Amount } from './amount';

/**
 * Formats the input number to 2 decimals if it has decimals or no decimals if no decimals
 * @param n: number to format
 */
export const formatNumber = (n: number | string): number => {
  if (typeof n === 'string') n = Number(n);
  return n % 1 === 0 ? n : +Number(n).toFixed(2);
};

const groupThousands = (text: string) =>
  text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export const formatNumberWithCommas = (n: number | string): string =>
  groupThousands(formatNumber(n).toString());

export const formatNumberFixedDecimals = (
  n: number | string,
  decimals: number
): number => {
  if (typeof n === 'string') n = Number(n);
  return +Number(n).toFixed(decimals);
};

// Up to two decimals: "1234.5", "0".
export const formatToken = (value: Amount) =>
  value.toDecimalString(2).replace(/\.?0+$/, '');

// "$1,234.50"
export const formatUsd = (value: Amount) =>
  `$${value.toDecimalString(2, { thousandsSeparator: ',' })}`;

// "1,234.5". Not for an input box, which takes no commas.
export const formatTokenWithCommas = (value: Amount) =>
  groupThousands(formatToken(value));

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
    return {
      number: numericValue,
      string: `${numericValue}${abbreviations[thousandsSeparatorCount - 1]}`,
    };
  } else {
    return {
      number: parseFloat(number.toString()),
      string: number.toString(),
    };
  }
};
