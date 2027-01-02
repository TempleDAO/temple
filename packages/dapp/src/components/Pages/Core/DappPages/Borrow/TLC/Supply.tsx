import { getAppConfig } from 'constants/config';
import { TradeButton } from '../../../NewUI/Home';
import { Input } from '../../../NewUI/HomeInput';
import {
  debtAt,
  ltvOf,
  MAX_LTV,
  maxText,
  minText,
  missingCollateral,
  partAt,
  type Position,
  showLtv,
  sliderAt,
  typed,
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
} from '../index';
import { type Amount, isPositive, plain, ZERO } from 'utils/amount';

const { templeToken } = getAppConfig().tokens;

interface IProps {
  accountPosition: Position | undefined;
  state: State;
  minBorrow: Amount | undefined;
  setState: React.Dispatch<React.SetStateAction<State>>;
  supply: () => void;
  prices: Prices;
}

export const Supply: React.FC<IProps> = ({
  accountPosition,
  state,
  minBorrow,
  setState,
  supply,
  prices,
}) => {
  const supplyValue = typed(state.supplyValue, templeToken);
  const balance = state.inputTokenBalance;
  const debt = accountPosition?.currentDebt ?? ZERO;
  const collateral = accountPosition?.collateral ?? ZERO;
  const estimatedCollateral = collateral.add(supplyValue);
  const canBorrow = debtAt(MAX_LTV, estimatedCollateral, prices.tpi).sub(debt);
  // still to supply before the minimum loan can be borrowed
  const missing =
    minBorrow &&
    missingCollateral({ collateral, currentDebt: debt }, minBorrow, prices.tpi);

  return (
    <>
      <RemoveMargin />
      <Title>Supply TEMPLE</Title>
      <Input
        crypto={{
          value: 'TEMPLE',
        }}
        handleChange={(value: string) =>
          setState({ ...state, supplyValue: value })
        }
        value={state.supplyValue}
        placeholder="0"
        onHintClick={() => {
          setState({
            ...state,
            supplyValue: maxText(balance),
          });
        }}
        min={0}
        hint={`Balance: ${maxText(balance)}`}
        width="100%"
      />
      {missing?.gt(supplyValue) && (
        <Warning>
          <InfoCircle>
            <p>i</p>
          </InfoCircle>
          <p>
            You should supply at least {minText(missing)} TEMPLE in order to
            meet the minimum borrow requirement.
          </p>
        </Warning>
      )}
      {/* Only display range slider if the user has borrows */}
      {isPositive(debt) && (
        <>
          <MarginTop />
          <RangeLabel>
            Estimated DAI LTV:{' '}
            {showLtv(ltvOf(debt, estimatedCollateral, prices.tpi))}
          </RangeLabel>
          <RangeSlider
            onChange={(e) => {
              setState({
                ...state,
                supplyValue: maxText(partAt(e.target.value, balance)),
              });
            }}
            min={0}
            max={100}
            value={sliderAt(supplyValue, balance)}
            $progress={sliderAt(supplyValue, balance)}
          />
          <FlexBetween>
            <RangeLabel>0 TEMPLE</RangeLabel>
            <RangeLabel>{plain(balance)} TEMPLE</RangeLabel>
          </FlexBetween>
        </>
      )}
      <GradientContainer>
        <Copy style={{ textAlign: 'left' }}>
          You could borrow up to {canBorrow.toDecimalString(2)} additional DAI
          with {estimatedCollateral.toDecimalString(2)} total TEMPLE collateral.
        </Copy>
      </GradientContainer>
      <FlexColCenter>
        <TradeButton
          onClick={() => supply()}
          disabled={!isPositive(supplyValue) || supplyValue.gt(balance)}
        >
          Supply
        </TradeButton>
      </FlexColCenter>
    </>
  );
};

export default Supply;
