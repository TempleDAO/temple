import styled from 'styled-components';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Amount,
  fromDecimal,
  isPositive,
  plain,
  toNumber,
  ZERO,
} from 'utils/amount';
import { BigRational } from '@mountainpath9/big-rational';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import { useWallet } from 'providers/WalletProvider';
import {
  queryTlcMinBorrowAmount,
  queryTlcPrices,
  subgraphQuery,
} from 'utils/subgraph';
import daiImg from 'assets/images/newui-images/tokens/dai.png';
import templeImg from 'assets/images/newui-images/tokens/temple.png';
import { formatToken } from 'utils/formatter';
import { TradeButton } from '../../NewUI/Home';
import { Popover } from 'components/Popover';
import Repay from './TLC/Repay';
import Borrow from './TLC/Borrow';
import Withdraw from './TLC/Withdraw';
import Supply from './TLC/Supply';
import {
  liquidationAt,
  ltvOf,
  MAX_LTV,
  type Position,
  showLtv,
  typed,
} from './math';
import { refusalText } from './errors';
import { useTransaction } from 'hooks/use-transaction';
import type { Spend, Transaction } from 'utils/wallet/run-transaction';
import { TlcChart } from './Chart';
import Tooltip from 'components/Tooltip/Tooltip';
import { aprToApy } from 'utils/helpers';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';

const { contracts, subgraphs, tokens } = getAppConfig();
const { tlc } = contracts;
const { daiToken, templeToken } = tokens;

// The debt grows until it is repaid, so this leaves room above it.
const REPAY_ALL_ALLOWANCE = fromDecimal('100000000');

export type State = {
  supplyValue: string;
  withdrawValue: string;
  borrowValue: string;
  repayValue: string;
  inputToken: TICKER_SYMBOL;
  outputToken: TICKER_SYMBOL;
  inputTokenBalance: Amount;
  outputTokenBalance: Amount;
};

export type TlcInfo = {
  minBorrow: Amount;
  borrowRate: number;
  liquidationLtv: Amount;
  debtCeiling: Amount;
  templeCircuitBreakerRemaining: Amount;
  outstandingUserDebt: Amount;
  availableToBorrow: Amount;
};

export type Prices = { templePrice: Amount; daiPrice: Amount; tpi: Amount };

export const BorrowPage = () => {
  const { balance, wallet, updateBalance, connect } = useWallet();

  const { papi } = useApiManager();

  const sendTransaction = useTransaction();
  const [modal, setModal] = useState<
    'closed' | 'supply' | 'withdraw' | 'borrow' | 'repay'
  >('closed');
  const [state, setState] = useState<State>({
    supplyValue: '',
    withdrawValue: '',
    borrowValue: '',
    repayValue: '',
    inputToken: TICKER_SYMBOL.TEMPLE_TOKEN,
    outputToken: TICKER_SYMBOL.DAI,
    inputTokenBalance: ZERO,
    outputTokenBalance: ZERO,
  });
  const [activeScreen, setActiveScreen] = useState<'supply' | 'borrow'>(
    'supply'
  );
  const [accountPosition, setAccountPosition] = useState<Position>();
  const [tlcInfo, setTlcInfo] = useState<TlcInfo>();
  const [prices, setPrices] = useState<Prices>({
    templePrice: ZERO,
    daiPrice: ZERO,
    tpi: ZERO,
  });
  const [metricsLoading, setMetricsLoading] = useState(false);

  const getPrices = useCallback(async () => {
    const response = await subgraphQuery(subgraphs.templeV2, queryTlcPrices());
    setPrices({
      templePrice: fromDecimal(
        response.tokens.filter((t) => t.symbol == 'TEMPLE')[0].price
      ),
      daiPrice: fromDecimal(
        response.tokens.filter((t) => t.symbol == 'DAI')[0].price
      ),
      tpi: fromDecimal(response.treasuryReservesVaults[0].treasuryPriceIndex),
    });
  }, []);

  // A Safe's owners can take days, and the wallet can change meanwhile.
  const latestWallet = useRef(wallet);
  useEffect(() => {
    latestWallet.current = wallet;
  }, [wallet]);

  const getTlcInfo = useCallback(async () => {
    setMetricsLoading(true);
    const getAccountPosition = async () => {
      if (!wallet) {
        setAccountPosition(undefined);
        return;
      }
      const position = await papi.borrow.fetchPosition(wallet);
      if (latestWallet.current === wallet) setAccountPosition(position);
    };

    void getAccountPosition();

    try {
      const response = await subgraphQuery(
        subgraphs.templeV2,
        queryTlcMinBorrowAmount()
      );

      const terms = await papi.borrow.fetchTerms();
      setMetricsLoading(false);

      setTlcInfo({
        minBorrow: fromDecimal(response.tlcDailySnapshots[0].minBorrowAmount),
        borrowRate: aprToApy(toNumber(terms.interestRate)),
        liquidationLtv: terms.liquidationLtv,
        debtCeiling: terms.debtCeiling,
        templeCircuitBreakerRemaining: terms.availableToWithdraw,
        outstandingUserDebt: terms.totalDebt,
        availableToBorrow: terms.availableToBorrow,
      });
    } catch {
      setMetricsLoading(false);
    }
  }, [papi, wallet]);

  useEffect(() => {
    const onMount = async () => {
      await updateBalance();
      await getTlcInfo();
      await getPrices();
    };
    void onMount();
  }, [getTlcInfo, updateBalance, getPrices]);

  // Update token balances
  useEffect(() => {
    setState((state) => ({
      ...state,
      inputTokenBalance: balance.TEMPLE,
      outputTokenBalance: balance.DAI,
    }));
  }, [balance]);

  const getLiquidationInfo = (additionalDebt = ZERO) => {
    if (!accountPosition || !tlcInfo || !isPositive(accountPosition.collateral))
      return <></>;
    const { collateral } = accountPosition;
    const debt = accountPosition.currentDebt.add(additionalDebt);
    const liquidation = liquidationAt(
      debt,
      collateral,
      prices.tpi,
      tlcInfo.liquidationLtv
    );
    return (
      <>
        Given a {showLtv(ltvOf(debt, collateral, prices.tpi))} LTV ratio, your
        collateral will be liquidated if TPI falls to{' '}
        <strong>${liquidation.tpi.toDecimalString(3)}</strong> or if your debt
        rises to <strong>${liquidation.debt.toDecimalString(2)}</strong>.
      </>
    );
  };

  // Sends one transaction, then refreshes the page and closes the form. With a
  // Safe the form closes as its owners are waited for, and another may be open
  // by the time they are done.
  const transact = async (
    ok: string,
    fail: string,
    write: Transaction['write'],
    spend?: Omit<Spend, 'spender'>
  ) => {
    if (!wallet) return;
    let isClosed = false;
    const close = () => {
      if (!isClosed) setModal('closed');
      isClosed = true;
    };
    const isMined = await sendTransaction({
      chainId: tlc.chainId,
      account: wallet,
      spend: spend && { ...spend, spender: tlc.address },
      write,
      ok,
      fail,
      explain: refusalText,
      onWaiting: close,
    });
    if (!isMined) return;
    void updateBalance();
    void getTlcInfo();
    close();
  };

  const supply = () => {
    const amount = typed(state.supplyValue, templeToken);
    return transact(
      `Supplied ${state.supplyValue} TEMPLE`,
      'Error supplying TEMPLE',
      (sapi, onSafeWait) => sapi.borrow.supply({ amount }, onSafeWait),
      { token: templeToken, amount }
    );
  };

  const withdraw = () => {
    const amount = typed(state.withdrawValue, templeToken);
    return transact(
      `Withdrew ${state.withdrawValue} TEMPLE`,
      'Error withdrawing TEMPLE',
      (sapi, onSafeWait) => sapi.borrow.withdraw({ amount }, onSafeWait)
    );
  };

  const borrow = () => {
    const amount = typed(state.borrowValue, daiToken);
    return transact(
      `Borrowed ${state.borrowValue} DAI`,
      'Error borrowing DAI',
      (sapi, onSafeWait) => sapi.borrow.borrow({ amount }, onSafeWait)
    );
  };

  const repay = () => {
    const amount = typed(state.repayValue, daiToken);
    return transact(
      `Repaid ${state.repayValue} DAI`,
      'Error repaying DAI',
      (sapi, onSafeWait) => sapi.borrow.repay({ amount }, onSafeWait),
      { token: daiToken, amount }
    );
  };

  const repayAll = () =>
    transact(
      `Repaid ${
        accountPosition
          ? accountPosition.currentDebt.toDecimalString(2)
          : state.repayValue
      } DAI`,
      'Error repaying DAI',
      (sapi, onSafeWait) => sapi.borrow.repayAll(onSafeWait),
      {
        token: daiToken,
        amount: typed(state.repayValue, daiToken),
        approve: REPAY_ALL_ALLOWANCE,
      }
    );

  const getBorrowRate = () =>
    tlcInfo ? (tlcInfo.borrowRate * 100).toFixed(2) : 0;

  const showLoading = useMemo(() => metricsLoading, [metricsLoading]);

  const availableToBorrow = useMemo(() => {
    if (!tlcInfo) return '...';

    const borrowableAmount = toNumber(tlcInfo.availableToBorrow);
    return `$${borrowableAmount.toLocaleString('en', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }, [tlcInfo]);

  return (
    <>
      <PageContainer>
        <TlcContainer>
          <TlcTabs>
            <TlcTab
              isActive={activeScreen == 'supply'}
              onClick={() => setActiveScreen('supply')}
            >
              <p>SUPPLY</p>
            </TlcTab>
            <TlcTab
              isActive={activeScreen == 'borrow'}
              onClick={() => setActiveScreen('borrow')}
            >
              <p>BORROW</p>
            </TlcTab>
          </TlcTabs>
          {activeScreen == 'supply' ? (
            <>
              <ValueContainer>
                <TokenImg src={templeImg} />
                <NumContainer>
                  <LeadMetric>
                    {accountPosition?.collateral
                      ? formatToken(accountPosition?.collateral)
                      : 0}{' '}
                    TEMPLE
                  </LeadMetric>
                  <USDMetric>
                    $
                    {accountPosition?.collateral
                      ? toNumber(
                          accountPosition.collateral.mul(prices.templePrice)
                        ).toLocaleString('en')
                      : 0}{' '}
                    USD
                  </USDMetric>
                </NumContainer>
              </ValueContainer>
              <BiggerCopy>Supply TEMPLE as collateral to borrow DAI</BiggerCopy>
              <FillSpace minHeight="110px" />
              <RuleContainer>
                <Rule />
              </RuleContainer>
              <JustifyCenterAndAlignButtonRow>
                {wallet ? (
                  <>
                    <TradeButton
                      disabled={!accountPosition}
                      onClick={() => {
                        setModal('supply');
                      }}
                      width="175px"
                    >
                      Supply
                    </TradeButton>
                    <TradeButton
                      onClick={() => setModal('withdraw')}
                      disabled={!isPositive(accountPosition?.collateral)}
                      width="175px"
                    >
                      Withdraw
                    </TradeButton>
                  </>
                ) : (
                  <TradeButton
                    onClick={() => {
                      connect();
                    }}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    Connect Wallet
                  </TradeButton>
                )}
              </JustifyCenterAndAlignButtonRow>
              <MarginTop />
            </>
          ) : (
            <>
              <ValueContainer>
                <TokenImg src={daiImg} />
                <NumContainer>
                  <LeadMetric>
                    {accountPosition?.currentDebt
                      ? formatToken(accountPosition?.currentDebt)
                      : 0}{' '}
                    DAI
                  </LeadMetric>
                  <USDMetric>
                    $
                    {accountPosition?.currentDebt
                      ? toNumber(
                          accountPosition.currentDebt.mul(prices.daiPrice)
                        ).toLocaleString('en')
                      : 0}{' '}
                    USD
                  </USDMetric>
                </NumContainer>
              </ValueContainer>
              <BorrowMetricsCol>
                <BorrowMetricsRow>
                  <BorrowMetric>
                    <BrandParagraph>
                      Current <br /> LTV
                    </BrandParagraph>
                    <p>
                      {accountPosition && isPositive(accountPosition.collateral)
                        ? accountPosition.loanToValueRatio
                            .mul(BigRational.ONE_HUNDRED)
                            .toDecimalString(2)
                        : 0}
                      %
                    </p>
                  </BorrowMetric>
                  <BorrowMetric>
                    <BrandParagraph>
                      Liquidation <br />
                      threshold
                    </BrandParagraph>
                    <p>
                      {tlcInfo
                        ? plain(
                            tlcInfo.liquidationLtv.mul(BigRational.ONE_HUNDRED)
                          )
                        : 0}
                      %
                    </p>
                  </BorrowMetric>
                </BorrowMetricsRow>
                <BorrowMetricsRow>
                  <BorrowMetric>
                    <BrandParagraph>Max LTV</BrandParagraph>
                    <p>{MAX_LTV}%</p>
                  </BorrowMetric>
                  <BorrowMetric>
                    <BrandParagraph>APY</BrandParagraph>
                    <p>{getBorrowRate()}%</p>
                  </BorrowMetric>
                </BorrowMetricsRow>
                {isPositive(accountPosition?.currentDebt) && wallet ? (
                  <>
                    <Copy>{getLiquidationInfo()}</Copy>
                  </>
                ) : (
                  <FillSpace />
                )}
              </BorrowMetricsCol>
              <RuleContainer>
                <Rule />
              </RuleContainer>
              <JustifyCenterRow>
                {wallet ? (
                  <>
                    <TradeButton
                      onClick={() => setModal('borrow')}
                      disabled={!isPositive(accountPosition?.collateral)}
                      width="175px"
                    >
                      Borrow
                    </TradeButton>
                    <TradeButton
                      onClick={() => setModal('repay')}
                      disabled={!isPositive(accountPosition?.currentDebt)}
                      width="175px"
                    >
                      Repay
                    </TradeButton>
                  </>
                ) : (
                  <TradeButton
                    onClick={() => {
                      connect();
                    }}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    Connect Wallet
                  </TradeButton>
                )}
              </JustifyCenterRow>
              <MarginTop />
            </>
          )}
        </TlcContainer>
        <FlexCol>
          <Metrics>
            <MetricContainer>
              <LeadMetric>
                {showLoading
                  ? '...'
                  : tlcInfo &&
                    `$${toNumber(tlcInfo.debtCeiling).toLocaleString()}`}
              </LeadMetric>
              <BrandParagraph>Total Debt Ceiling</BrandParagraph>
            </MetricContainer>
            <MetricContainer>
              <LeadMetric>
                {showLoading ? '...' : tlcInfo && `${availableToBorrow}`}
              </LeadMetric>
              <BrandParagraph>
                Available to Borrow
                <Tooltip
                  content={` The maximum borrow amount is subject to the supplied collateral and the Daily Borrow Limit across all
            users.`}
                  inline
                >
                  <InfoCircle inline>
                    <p>i</p>
                  </InfoCircle>
                </Tooltip>
              </BrandParagraph>
            </MetricContainer>
            <MetricContainer>
              <LeadMetric>
                {showLoading ? '...' : `${getBorrowRate()}%`}
              </LeadMetric>
              <BrandParagraph>Current Borrow APY </BrandParagraph>
            </MetricContainer>
          </Metrics>
          <Metrics>
            <MetricContainer>
              <LeadMetric>
                {showLoading ? '...' : prices.tpi.toDecimalString(2)}
              </LeadMetric>
              <BrandParagraph>Current TPI</BrandParagraph>
            </MetricContainer>
            <MetricContainer>
              <LeadMetric>
                {showLoading
                  ? '...'
                  : tlcInfo &&
                    `$${toNumber(tlcInfo.outstandingUserDebt).toLocaleString(
                      'en',
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }
                    )}`}
              </LeadMetric>
              <BrandParagraph>Outstanding User Debt</BrandParagraph>
            </MetricContainer>
          </Metrics>
          <ChartContainer>
            <TlcChart />
          </ChartContainer>
        </FlexCol>
      </PageContainer>

      {/* Modal for executing supply/withdraw/borrow/repay */}
      <Popover
        isOpen={modal != 'closed'}
        onClose={() => setModal('closed')}
        closeOnClickOutside
        showCloseButton
      >
        <ModalContainer>
          {modal === 'supply' ? (
            <Supply
              accountPosition={accountPosition}
              state={state}
              minBorrow={tlcInfo?.minBorrow}
              setState={setState}
              supply={supply}
              prices={prices}
            />
          ) : modal === 'withdraw' ? (
            <Withdraw
              accountPosition={accountPosition}
              state={state}
              setState={setState}
              withdraw={withdraw}
              prices={prices}
              tlcInfo={tlcInfo}
            />
          ) : modal === 'borrow' ? (
            <Borrow
              accountPosition={accountPosition}
              state={state}
              tlcInfo={tlcInfo}
              prices={prices}
              liquidationInfo={getLiquidationInfo}
              setState={setState}
              borrow={borrow}
            />
          ) : (
            <Repay
              accountPosition={accountPosition}
              state={state}
              setState={setState}
              repay={repay}
              repayAll={repayAll}
              prices={prices}
            />
          )}
        </ModalContainer>
      </Popover>
    </>
  );
};

type FillSpaceProps = {
  minHeight?: string;
};

const FillSpace = styled.div<FillSpaceProps>`
  min-height: ${({ minHeight }) => minHeight || '70px'};
`;

const PageContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  @media (max-width: 1240px) {
    padding: 1rem 0rem;
  }
`;

const FlexCol = styled.div`
  display: flex;
  flex-direction: column;
  padding-top: 2rem;
  padding-bottom: 2rem;
`;

const ChartContainer = styled.div`
  width: 1150px;
  @media (max-width: 1350px) {
    width: 800px;
    margin-right: 0;
  }
  @media (max-width: 768px) {
    width: 500px;
    margin-right: 0;
  }
  @media (max-width: 500px) {
    width: 350px;
  }
`;

const TlcContainer = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: start;
  text-align: center;
  border: 1px solid ${({ theme }) => theme.palette.brand};

  border-radius: 10px;
  color: ${({ theme }) => theme.palette.brand};
  width: 560px;
  height: 405px;
`;

const TlcTabs = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-around;
  align-items: center;
  width: 100%;
  min-height: 50px;
  margin-bottom: 1rem;
  color: ${({ theme }) => theme.palette.brandLight};
  border-bottom: 1px solid ${({ theme }) => theme.palette.brand};

  div:nth-child(1) {
    border-right: 1px solid ${({ theme }) => theme.palette.brand};
    border-top-left-radius: 10px;
  }
  div:nth-child(2) {
    border-top-right-radius: 10px;
  }
`;

const TlcTab = styled.div<{ isActive: boolean }>`
  width: 50%;
  height: 100%;
  display: flex;
  flex-direction: row;
  justify-content: space-around;
  align-items: center;
  cursor: pointer;
  font-weight: bold;
  letter-spacing: 1px;
  background: ${({ isActive, theme }) =>
    isActive ? theme.palette.gradients.dark : 'transparent'};
`;

const ValueContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
`;

const TokenImg = styled.img`
  border-radius: 50%;
  border: 1px solid ${({ theme }) => theme.palette.brand};
  width: 3rem;
`;

const NumContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  margin-left: 1rem;
  text-align: left;
`;

export const MarginTop = styled.div`
  margin-top: 1rem;
`;

const LeadMetric = styled.div`
  font-size: 1.5rem;
  color: ${({ theme }) => theme.palette.brandLight};
`;

const USDMetric = styled.div`
  font-size: 0.9rem;
`;

export const Copy = styled.p`
  color: ${({ theme }) => theme.palette.brandLight};
  letter-spacing: 0.05rem;
  font-size: 0.9rem;
`;

const BiggerCopy = styled.p`
  color: ${({ theme }) => theme.palette.brandLight};
  letter-spacing: 0.05rem;
  font-size: 1rem;
`;

const ModalContainer = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: center;
  color: ${({ theme }) => theme.palette.brand};
  width: 350px;
`;

const RuleContainer = styled.div`
  width: 50%;
  align-self: center;
`;

export const Rule = styled.hr`
  border: 0;
  border-top: 1px solid ${({ theme }) => theme.palette.brand};
  margin: 0.5rem 0 0 0;
`;

const BrandParagraph = styled.p`
  text-align: left;
  color: ${({ theme }) => theme.palette.brand};
`;

export const FlexBetween = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: ${({ theme }) => theme.palette.brandLight};

  p {
    font-size: 1rem;
    margin: 0.5rem 0;
  }
`;

const BorrowMetric = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: ${({ theme }) => theme.palette.brandLight};

  p {
    font-size: 1rem;
    margin: 0.5rem 0;
  }
  width: 100%;
  padding-left: 2rem;
  padding-right: 2rem;
`;

const BorrowMetricsRow = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-around;
  padding-left: 2rem;
  padding-right: 2rem;
`;

const BorrowMetricsCol = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 0 2rem;
`;

const JustifyCenterAndAlignButtonRow = styled.div`
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 1rem;
`;

const JustifyCenterRow = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: center;
  gap: 1rem;
`;

const Metrics = styled.div`
  display: flex;
  justify-content: space-evenly;
  align-items: center;
  color: ${({ theme }) => theme.palette.brandLight};
  @media (max-width: 768px) {
    flex-direction: column;
  }
`;

const MetricContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
`;

export const RemoveMargin = styled.div`
  margin-top: -25px;
`;

export const Title = styled.div`
  font-size: 1.5rem;
  padding-bottom: 1rem;
  padding-top: 1.25rem;
  margin-bottom: 1rem;
  color: ${({ theme }) => theme.palette.brandLight};
  background: linear-gradient(
    90deg,
    rgba(196, 196, 196, 0) 0.49%,
    rgba(89, 89, 89, 0.48) 50.04%,
    rgba(196, 196, 196, 0) 100%
  );
`;

export const RangeLabel = styled.div`
  margin-bottom: 0.6rem;
  text-align: left;
  font-size: 0.8rem;
  letter-spacing: 0.075rem;
  color: ${({ theme }) => theme.palette.brandLight};
`;

export const RangeSlider = styled.input.attrs({ type: 'range' })<{
  progress: number;
}>`
  -webkit-appearance: none;
  width: 100%;
  height: 0.5rem;
  background: ${({ theme }) => theme.palette.brandLight};
  outline: none;
  border-radius: 1rem;
  margin-bottom: 0.4rem;

  // Progress style with brand and brandLight
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.palette.brand} ${({ progress }) => progress}%,
      ${({ theme }) => theme.palette.brandLight} ${({ progress }) => progress}%
  );
  transition: background 0.2s ease-in-out;

  // Thumb styles
  ::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    background: ${({ theme }) => theme.palette.brand};
    cursor: pointer;
  }
  ::-moz-range-thumb {
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    background: ${({ theme }) => theme.palette.brand};
    cursor: pointer;
  }
`;

export const GradientContainer = styled.div`
  background: linear-gradient(
    90deg,
    rgba(196, 196, 196, 0) 0.49%,
    rgba(89, 89, 89, 0.48) 50.04%,
    rgba(196, 196, 196, 0) 100%
  );
  border-top: 1px solid ${({ theme }) => theme.palette.brand};
  border-bottom: 1px solid ${({ theme }) => theme.palette.brand};
  padding: 0.5rem 0;
  margin: 1rem 0;
`;

export const Warning = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: left;
  text-align: left;
  gap: 0.5rem;
  p {
    font-size: 0.8rem;
  }
  margin-bottom: -0.5rem;
`;

type InfoCircleProps = {
  inline?: boolean;
};

export const InfoCircle = styled.div<InfoCircleProps>`
  margin: 0.25rem;
  padding: 0.5rem;
  display: ${({ inline }) => (inline ? 'inline-flex' : 'flex')};
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  font-size: 1rem;
  font-weight: 600;
  border-radius: 50%;
  border: 1px solid ${({ theme }) => theme.palette.brand};
`;

export const FlexColCenter = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
`;
