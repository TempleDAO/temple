import { getAppConfig } from 'constants/config';
import { TradeButton } from '../../../NewUI/Home';
import { Input } from '../../../NewUI/HomeInput';
import { formatToken } from 'utils/formatter';
import {
  isRepayAll,
  ltvOf,
  maxRepay,
  type Position,
  repayAt,
  showLtv,
  sliderAt,
  typed,
} from '../math';
import {
  FlexBetween,
  FlexColCenter,
  InfoCircle,
  MarginTop,
  RangeLabel,
  RangeSlider,
  RemoveMargin,
  State,
  Title,
  Warning,
  Prices,
} from '../index';
import { type Amount, isPositive, ZERO } from 'utils/amount';

const { daiToken } = getAppConfig().tokens;

interface IProps {
  accountPosition: Position | undefined;
  state: State;
  setState: React.Dispatch<React.SetStateAction<State>>;
  repay: () => void;
  repayAll: () => void;
  prices: Prices;
}

export const Repay: React.FC<IProps> = ({
  accountPosition,
  state,
  setState,
  repay,
  repayAll,
  prices,
}) => {
  const repayValue = typed(state.repayValue, daiToken);
  const debt = accountPosition?.currentDebt ?? ZERO;
  const balance = state.outputTokenBalance;
  const ltvAt = (debt: Amount) =>
    showLtv(
      accountPosition && ltvOf(debt, accountPosition.collateral, prices.tpi)
    );

  const max = maxRepay(debt, balance);
  const shouldShowRepayAll = isRepayAll(repayValue, debt, balance);
  // Repay All takes the debt, not the amount typed
  const isRepayValueGreaterThanBalance =
    !shouldShowRepayAll && repayValue.gt(balance);

  return (
    <>
      <RemoveMargin />
      <Title>Repay DAI</Title>
      <Input
        crypto={{
          value: 'DAI',
        }}
        handleChange={(value: string) =>
          setState({ ...state, repayValue: value })
        }
        value={state.repayValue}
        placeholder="0"
        onHintClick={() => {
          setState({
            ...state,
            repayValue: max,
          });
        }}
        min={0}
        hint={`Max: ${max}`}
        width="100%"
      />
      {isRepayValueGreaterThanBalance && (
        <Warning>
          <InfoCircle>
            <p>i</p>
          </InfoCircle>
          <p>
            Amount exceeds your wallet balance of {formatToken(balance)} DAI
          </p>
        </Warning>
      )}
      <MarginTop />
      <RangeLabel>Estimated DAI LTV: {ltvAt(debt.sub(repayValue))}</RangeLabel>
      <RangeSlider
        onChange={(e) => {
          if (!accountPosition) return;

          setState({
            ...state,
            repayValue: repayAt(e.target.value, debt, balance),
          });
        }}
        min={0}
        max={100}
        value={sliderAt(repayValue, debt)}
        $progress={sliderAt(repayValue, debt)}
      />
      <FlexBetween>
        <RangeLabel>{ltvAt(debt)}</RangeLabel>
        <RangeLabel>0%</RangeLabel>
      </FlexBetween>
      <FlexColCenter>
        <TradeButton
          onClick={() => {
            if (shouldShowRepayAll) {
              return repayAll();
            } else {
              return repay();
            }
          }}
          // the contract refuses to take more than the debt
          disabled={
            !isPositive(repayValue) ||
            isRepayValueGreaterThanBalance ||
            (!shouldShowRepayAll && repayValue.gt(debt))
          }
          style={{ width: 'auto' }}
        >
          {shouldShowRepayAll ? 'Repay All' : `Repay ${state.repayValue} DAI`}
        </TradeButton>
      </FlexColCenter>
    </>
  );
};

export default Repay;
