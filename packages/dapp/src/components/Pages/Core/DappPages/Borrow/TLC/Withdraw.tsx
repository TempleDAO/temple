import { getAppConfig } from 'constants/config';
import { TradeButton } from '../../../NewUI/Home';
import { Input } from '../../../NewUI/HomeInput';
import {
  debtAt,
  ltvOf,
  MAX_LTV,
  maxText,
  maxWithdraw,
  type Position,
  showLimit,
  showLtv,
  sliderAt,
  typed,
  withdrawAt,
} from '../math';
import {
  Copy,
  FlexBetween,
  FlexColCenter,
  GradientContainer,
  InfoCircle,
  MarginTop,
  RangeLabel,
  RangeSlider,
  RemoveMargin,
  State,
  Title,
  Warning,
  Prices,
  TlcInfo,
} from '../index';
import { isPositive, ZERO } from 'utils/amount';

const { templeToken } = getAppConfig().tokens;

interface IProps {
  accountPosition: Position | undefined;
  state: State;
  tlcInfo: TlcInfo | undefined;
  setState: React.Dispatch<React.SetStateAction<State>>;
  withdraw: () => void;
  prices: Prices;
}

export const Withdraw: React.FC<IProps> = ({
  accountPosition,
  state,
  setState,
  tlcInfo,
  withdraw,
  prices,
}) => {
  const withdrawValue = typed(state.withdrawValue, templeToken);
  const debt = accountPosition?.currentDebt ?? ZERO;
  const estimatedCollateral = (accountPosition?.collateral ?? ZERO).sub(
    withdrawValue
  );
  const max = maxWithdraw(
    accountPosition,
    prices.tpi,
    tlcInfo?.templeCircuitBreakerRemaining
  );
  const ltv = ltvOf(debt, estimatedCollateral, prices.tpi);

  return (
    <>
      <RemoveMargin />
      <Title>Withdraw TEMPLE</Title>
      <Input
        crypto={{
          value: 'TEMPLE',
        }}
        handleChange={(value: string) =>
          setState({ ...state, withdrawValue: value })
        }
        value={state.withdrawValue}
        placeholder="0"
        onHintClick={() => {
          setState({
            ...state,
            withdrawValue: maxText(max),
          });
        }}
        min={0}
        hint={`Max: ${maxText(max)}`}
        width="100%"
      />
      {/* Only display if user has borrows */}
      {isPositive(debt) && (
        <>
          <Warning>
            <InfoCircle>
              <p>i</p>
            </InfoCircle>
            <p>
              The maximum amount of collateral that can be withdrawn is subject
              to the LTV limit and the Daily Withdrawal Limits across all users.
            </p>
          </Warning>
          <MarginTop />
          <RangeLabel>Estimated DAI LTV: {showLtv(ltv)}</RangeLabel>
          <RangeSlider
            onChange={(e) => {
              if (!accountPosition) return;
              setState({
                ...state,
                withdrawValue: withdrawAt(
                  e.target.value,
                  accountPosition,
                  prices.tpi
                ),
              });
            }}
            min={0}
            max={100}
            value={sliderAt(ltv ?? ZERO, MAX_LTV)}
            $progress={sliderAt(ltv ?? ZERO, MAX_LTV)}
          />
          <FlexBetween>
            <RangeLabel>0%</RangeLabel>
            <RangeLabel>{showLimit(MAX_LTV)}</RangeLabel>
          </FlexBetween>
        </>
      )}
      <GradientContainer>
        <Copy style={{ textAlign: 'left' }}>
          You could borrow up to{' '}
          {debtAt(MAX_LTV, estimatedCollateral, prices.tpi).toDecimalString(2)}{' '}
          DAI with {estimatedCollateral.toDecimalString(2)} total TEMPLE
          collateral.
        </Copy>
      </GradientContainer>
      <FlexColCenter>
        <TradeButton
          onClick={() => withdraw()}
          // Disable if amount is 0 or greater than max withdraw
          disabled={!isPositive(withdrawValue) || withdrawValue.gt(max)}
        >
          Withdraw
        </TradeButton>
      </FlexColCenter>
    </>
  );
};

export default Withdraw;
