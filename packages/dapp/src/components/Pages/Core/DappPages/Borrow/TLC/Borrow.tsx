import { getAppConfig } from 'constants/config';
import { TradeButton } from '../../../NewUI/Home';
import { Input } from '../../../NewUI/HomeInput';
import checkmark from 'assets/images/newui-images/check.svg';
import {
  borrowAt,
  isOverMaxLtv,
  ltvOf,
  MAX_LTV,
  maxBorrow,
  maxText,
  type Position,
  showLimit,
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
  Prices,
  RangeLabel,
  RangeSlider,
  RemoveMargin,
  Rule,
  State,
  Title,
  TlcInfo,
  Warning,
} from '../index';
import { type Amount, isPositive, plain, ZERO } from 'utils/amount';
import styled from 'styled-components';
import { ReactNode, useState } from 'react';

const { daiToken } = getAppConfig().tokens;

interface IProps {
  accountPosition: Position | undefined;
  state: State;
  tlcInfo: TlcInfo | undefined;
  prices: Prices;
  liquidationInfo: (debt?: Amount) => ReactNode;
  setState: React.Dispatch<React.SetStateAction<State>>;
  borrow: () => void;
}

export const Borrow: React.FC<IProps> = ({
  accountPosition,
  state,
  tlcInfo,
  liquidationInfo,
  setState,
  borrow,
  prices,
}) => {
  const [checkbox, setCheckbox] = useState(false);

  const borrowValue = typed(state.borrowValue, daiToken);
  const max = maxText(
    maxBorrow(accountPosition, prices.tpi, tlcInfo?.availableToBorrow)
  );
  const ltv =
    accountPosition &&
    ltvOf(
      accountPosition.currentDebt.add(borrowValue),
      accountPosition.collateral,
      prices.tpi
    );
  const overAvailable = !!tlcInfo && borrowValue.gt(tlcInfo.availableToBorrow);

  return (
    <>
      <RemoveMargin />
      <Title>Borrow DAI</Title>
      <Input
        crypto={{
          value: 'DAI',
        }}
        handleChange={(value: string) =>
          setState({ ...state, borrowValue: value })
        }
        value={state.borrowValue}
        placeholder="1000"
        onHintClick={() => {
          setState({
            ...state,
            borrowValue: max,
          });
        }}
        min={1000}
        hint={`Max: ${max}`}
        width="100%"
      />

      {tlcInfo && tlcInfo.minBorrow.gt(borrowValue) && (
        <Warning>
          <InfoCircle>
            <p>i</p>
          </InfoCircle>
          <p>
            You must borrow at least {plain(tlcInfo.minBorrow)}{' '}
            {state.outputToken}
          </p>
        </Warning>
      )}
      {tlcInfo && tlcInfo.minBorrow.lt(borrowValue) && (
        <Warning>
          <InfoCircle>
            <p>i</p>
          </InfoCircle>
          <p>
            The maximum borrow amount is subject to the supplied collateral and
            the Daily Borrow Limit for across all users.
          </p>
        </Warning>
      )}
      {overAvailable && (
        <Warning>
          <InfoCircle>
            <p>i</p>
          </InfoCircle>
          <p>
            Amount exceeds available DAI.
            <br />
            Current max borrow: {tlcInfo.availableToBorrow.toDecimalString(
              4
            )}{' '}
            DAI
          </p>
        </Warning>
      )}
      <MarginTop />
      <RangeLabel>Estimated DAI LTV: {showLtv(ltv)}</RangeLabel>
      <RangeSlider
        onChange={(e) => {
          if (!accountPosition) return;
          setState({
            ...state,
            borrowValue: borrowAt(e.target.value, accountPosition, prices.tpi),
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
      <GradientContainer>
        <Apy>
          {tlcInfo ? (tlcInfo.borrowRate * 100).toFixed(2) : 0}%{' '}
          <span>interest rate</span>
        </Apy>
        <Rule />
        <Copy>{liquidationInfo(borrowValue)}</Copy>
      </GradientContainer>
      <RiskAcknowledgement>
        <Checkbox
          onClick={() => setCheckbox(!checkbox)}
          $isChecked={checkbox}
          $src={checkmark}
        />
        <div>
          <p>
            I acknowledge the risks of borrowing including increased risk of
            liquidation.
          </p>
        </div>
      </RiskAcknowledgement>
      <FlexColCenter>
        <TradeButton
          onClick={() => borrow()}
          disabled={
            !checkbox ||
            !isPositive(borrowValue) ||
            (accountPosition && accountPosition.maxBorrow.lt(borrowValue)) ||
            (tlcInfo && tlcInfo.minBorrow.gt(borrowValue)) ||
            overAvailable ||
            isOverMaxLtv(ltv)
          }
        >
          Borrow
        </TradeButton>
      </FlexColCenter>
    </>
  );
};

const Apy = styled.p`
  font-size: 1.75rem;
  color: ${({ theme }) => theme.palette.brandLight};
  margin: 0.75rem 0;
  span {
    font-size: 0.9rem;
  }
`;

const RiskAcknowledgement = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin-top: 1rem;
  background: #24272c;
  border-radius: 0.375rem;
  padding: 0.5rem;
  text-align: left;
  font-size: 0.85rem;
  line-height: 1.1rem;
  p {
    font-size: 0.85rem;
    color: ${({ theme }) => theme.palette.brandLight};
    margin: 0;
    margin-bottom: 0.5rem;
  }
  a {
    color: ${({ theme }) => theme.palette.brand};
    text-decoration: underline;
    &:hover {
      text-decoration: none;
    }
  }
`;

const Checkbox = styled.div<{ $src: string; $isChecked: boolean }>`
  display: block;
  padding: 0.88rem;
  margin: 0.25rem;
  border-radius: 50%;
  border: 2px solid ${({ theme }) => theme.palette.brand};
  cursor: pointer;
  background: ${({ $src, $isChecked }) =>
    $isChecked ? `url('${$src}')` : 'transparent'};
  background-repeat: no-repeat;
  background-position: center;
  background-size: 1.1rem;
`;

export default Borrow;
