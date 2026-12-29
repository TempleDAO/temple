import { BigRational } from '@mountainpath9/big-rational';
import {
  type Amount,
  isPositive,
  parsedAmount,
  roundDown,
  toNumber,
  ZERO,
} from 'utils/amount';
import type { Token } from 'utils/token';

export const MAX_LTV = 85;
const MAX_LTV_RATIO = BigRational.from(BigInt(MAX_LTV), 100n);

// The account's TEMPLE collateral and DAI debt.
export type Position = {
  collateral: Amount;
  currentDebt: Amount;
  maxBorrow: Amount;
  loanToValueRatio: Amount;
};

// What's typed in an input. Nothing, anything that isn't a number, or an amount
// finer than the token's base unit is zero, which no form sends.
export const typed = (text: string, token: Token): Amount =>
  parsedAmount(text, token.decimals) ?? ZERO;

// The most an input can hold: cut to cents, as rounding up would go over it.
export const maxText = (max: Amount) => roundDown(max, 2).toDecimalString(2);

/* ---------- loan to value ---------- */

// Undefined when the collateral is worth nothing, or its price isn't known yet.
export const ltvOf = (
  debt: Amount,
  collateral: Amount,
  tpi: Amount
): Amount | undefined => {
  const value = collateral.mul(tpi);
  return isPositive(value)
    ? BigRational.max(debt, ZERO).div(value).mul(BigRational.ONE_HUNDRED)
    : undefined;
};

export const showLtv = (ltv?: Amount) =>
  ltv ? `${ltv.toDecimalString(2)}%` : '–';

export const isOverMaxLtv = (ltv?: Amount) =>
  !ltv || ltv.gt(BigRational.from(BigInt(MAX_LTV), 1n));

// What the collateral can borrow in all, at the max LTV.
export const maxDebt = (collateral: Amount, tpi: Amount) =>
  collateral.mul(tpi).mul(MAX_LTV_RATIO);

/* ---------- the most each form takes ---------- */

export const maxBorrow = (
  position: Position | undefined,
  tpi: Amount,
  available?: Amount
) => {
  if (!position) return ZERO;
  const max = maxDebt(position.collateral, tpi).sub(position.currentDebt);
  return available ? BigRational.min(max, available) : max;
};

export const maxWithdraw = (
  position: Position | undefined,
  tpi: Amount,
  available?: Amount
) => {
  if (!position) return ZERO;
  const { collateral, currentDebt } = position;
  let max = collateral;
  // until the price is known, nothing can be withdrawn against a debt
  if (isPositive(currentDebt))
    max = isPositive(tpi)
      ? collateral.sub(currentDebt.div(MAX_LTV_RATIO).div(tpi))
      : ZERO;
  return available ? BigRational.min(max, available) : max;
};

// The collateral a loan of `debt` needs at the max LTV, at a TPI of 1.
export const minSupply = (debt: Amount) => debt.div(MAX_LTV_RATIO);

/* ---------- the sliders, from 0 to 100 ---------- */

// Where `part` of `whole` puts a slider.
export const sliderAt = (part: Amount, whole: Amount) =>
  isPositive(whole)
    ? toNumber(part.div(whole).mul(BigRational.ONE_HUNDRED))
    : 0;

// The LTV slider: 100 is the max LTV.
export const ltvSliderAt = (ltv?: Amount) =>
  ltv ? sliderAt(ltv, BigRational.from(BigInt(MAX_LTV), 1n)) : 0;

export const partAt = (slider: string, whole: Amount) =>
  BigRational.fromDecimalString(slider).div(BigRational.ONE_HUNDRED).mul(whole);

const positiveText = (d: Amount) => (isPositive(d) ? maxText(d) : '0');

// The LTV slider goes no lower than the LTV already borrowed at.
export const borrowAt = (slider: string, position: Position, tpi: Amount) => {
  const ltv = BigRational.max(
    partAt(slider, MAX_LTV_RATIO),
    position.loanToValueRatio
  );
  return positiveText(
    position.collateral.mul(tpi).mul(ltv).sub(position.currentDebt)
  );
};

export const withdrawAt = (slider: string, position: Position, tpi: Amount) => {
  const { collateral, currentDebt } = position;
  const value = collateral.mul(tpi);
  if (!isPositive(value) || !isPositive(currentDebt)) return '0';
  const ltv = BigRational.max(
    partAt(slider, MAX_LTV_RATIO),
    currentDebt.div(value)
  );
  return positiveText(collateral.sub(currentDebt.div(ltv).div(tpi)));
};

/* ---------- liquidation ---------- */

// The TPI, or the debt, at which the collateral is liquidated.
export const liquidationAt = (
  debt: Amount,
  collateral: Amount,
  tpi: Amount,
  liquidationLtv: Amount
) => ({
  tpi: debt.div(liquidationLtv).div(collateral),
  debt: collateral.mul(tpi).mul(liquidationLtv),
});
