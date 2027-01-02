import { BigRational, RoundMode } from '@mountainpath9/big-rational';
import {
  type Amount,
  isPositive,
  parsedAmount,
  plain,
  roundDown,
  toNumber,
  ZERO,
} from 'utils/amount';
import type { Token } from 'utils/token';

export const MAX_LTV = BigRational.from(85n, 100n);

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

// The least an input needs: up to the next cent, as rounding down would fall
// short.
export const minText = (min: Amount) =>
  min.round(100n, RoundMode.UP).toDecimalString(2);

/* ---------- loan to value ---------- */

// An LTV is a ratio: debt = collateral × TPI × LTV. These solve it for each.
export const debtAt = (ltv: Amount, collateral: Amount, tpi: Amount) =>
  collateral.mul(tpi).mul(ltv);

export const collateralAt = (ltv: Amount, debt: Amount, tpi: Amount) =>
  debt.div(tpi.mul(ltv));

export const tpiAt = (ltv: Amount, debt: Amount, collateral: Amount) =>
  debt.div(collateral.mul(ltv));

// Undefined when the collateral is worth nothing, or its price isn't known yet.
export const ltvOf = (
  debt: Amount,
  collateral: Amount,
  tpi: Amount
): Amount | undefined => {
  const value = collateral.mul(tpi);
  return isPositive(value) ? BigRational.max(debt, ZERO).div(value) : undefined;
};

export const showLtv = (ltv?: Amount) =>
  ltv ? `${ltv.mul(BigRational.ONE_HUNDRED).toDecimalString(2)}%` : '–';

// An unknown LTV counts as over, so it blocks borrowing.
export const isOverMaxLtv = (ltv?: Amount) => !ltv || ltv.gt(MAX_LTV);

// A limit, without trailing zeros: "85%".
export const showLimit = (ltv: Amount) =>
  `${plain(ltv.mul(BigRational.ONE_HUNDRED))}%`;

/* ---------- the most each form takes ---------- */

export const maxBorrow = (
  position: Position | undefined,
  tpi: Amount,
  available?: Amount
) => {
  if (!position) return ZERO;
  const { collateral, currentDebt } = position;
  const max = debtAt(MAX_LTV, collateral, tpi).sub(currentDebt);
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
      ? collateral.sub(collateralAt(MAX_LTV, currentDebt, tpi))
      : ZERO;
  return available ? BigRational.min(max, available) : max;
};

// The collateral still to supply before `loan` more can be borrowed. Zero or
// less when there's enough, undefined until the price is known.
export const missingCollateral = (
  position: Pick<Position, 'collateral' | 'currentDebt'>,
  loan: Amount,
  tpi: Amount
) =>
  isPositive(tpi)
    ? collateralAt(MAX_LTV, position.currentDebt.add(loan), tpi).sub(
        position.collateral
      )
    : undefined;

/* ---------- repaying the whole debt ---------- */

// Repay All pays the debt as of its own block, so it needs a little more than
// the debt shown. 0.01% is about a day's interest at 4% a year.
export const repayAllNeeds = (debt: Amount) =>
  debt.mul(BigRational.from(10_001n, 10_000n));

const canRepayAll = (debt: Amount, balance: Amount) =>
  isPositive(debt) && balance.gte(repayAllNeeds(debt));

// Rounded up when all of it can be repaid, so a debt under a cent isn't zero.
export const maxRepay = (debt: Amount, balance: Amount) =>
  canRepayAll(debt, balance)
    ? minText(debt)
    : maxText(BigRational.min(debt, balance));

// Whether an amount covers the whole debt, to the cent.
export const isRepayAll = (amount: Amount, debt: Amount, balance: Amount) =>
  canRepayAll(debt, balance) &&
  isPositive(amount) &&
  amount.gte(roundDown(debt, 2));

/* ---------- the sliders, from 0 to 100 ---------- */

// Where `part` of `whole` puts a slider.
export const sliderAt = (part: Amount, whole: Amount) =>
  isPositive(whole)
    ? toNumber(part.div(whole).mul(BigRational.ONE_HUNDRED))
    : 0;

export const partAt = (slider: string, whole: Amount) =>
  BigRational.fromDecimalString(slider).div(BigRational.ONE_HUNDRED).mul(whole);

// The slider goes no higher than the wallet can repay.
export const repayAt = (slider: string, debt: Amount, balance: Amount) =>
  slider === '100'
    ? maxRepay(debt, balance)
    : maxText(BigRational.min(partAt(slider, debt), balance));

const positiveText = (d: Amount) => (isPositive(d) ? maxText(d) : '0');

// The LTV slider goes no lower than the LTV already borrowed at.
export const borrowAt = (slider: string, position: Position, tpi: Amount) => {
  const { collateral, currentDebt, loanToValueRatio } = position;
  const ltv = BigRational.max(partAt(slider, MAX_LTV), loanToValueRatio);
  return positiveText(debtAt(ltv, collateral, tpi).sub(currentDebt));
};

export const withdrawAt = (slider: string, position: Position, tpi: Amount) => {
  const { collateral, currentDebt } = position;
  const current = ltvOf(currentDebt, collateral, tpi);
  if (!isPositive(currentDebt) || !current) return '0';
  const ltv = BigRational.max(partAt(slider, MAX_LTV), current);
  return positiveText(collateral.sub(collateralAt(ltv, currentDebt, tpi)));
};
