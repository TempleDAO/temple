import React, {
  useEffect,
  useState,
  useReducer,
  useRef,
  SetStateAction,
} from 'react';
import styled from 'styled-components';

import { type Amount, isPositive, plain, toNumber, ZERO } from 'utils/amount';
import { useWallet } from 'providers/WalletProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { useTransaction } from 'hooks/use-transaction';

import Image from 'components/Image/Image';
import { Button } from 'components/Button/Button';
import { InputSelect } from 'components/InputSelect/InputSelect';
import eyeImage from 'assets/images/no-pupil-eye.png';
import { getAppConfig } from 'constants/config';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';

const { defaultChain, teamPayments } = getAppConfig();

type ReducerState = {
  collectingFixed: boolean;
  labelFixed: string;
};

type TeamPaymentsState = ReducerState & {
  allocationFixed: Amount;
  hasFailedToLoad: boolean;
  claimableFixed: Amount;
  remainingAllocationFixed: Amount;
  setSelectedEpoch: React.Dispatch<SetStateAction<number>>;
  onCollectTeamFixedPayment(): void;
};

type Action =
  | { type: 'default-fixed' }
  | { type: 'collect-fixed' }
  | { type: 'success-fixed' }
  | { type: 'failure-fixed' };

const PAYMENT_TOKEN = TICKER_SYMBOL.DAI;

const reducerInitialState: ReducerState = {
  collectingFixed: false,
  labelFixed: `COLLECT ${PAYMENT_TOKEN} FOR IMPACT`,
};

const TeamPayments = () => {
  const {
    collectingFixed,
    labelFixed,
    allocationFixed,
    hasFailedToLoad,
    claimableFixed,
    remainingAllocationFixed,
    setSelectedEpoch,
    onCollectTeamFixedPayment,
  }: TeamPaymentsState = useTempleTeamPayments();

  const [cursorCoords, setCursorCoords] = useState([0, 0]);
  const imageRef = useRef<HTMLDivElement>(null);

  const pupilStyle = {
    transform: getPupilTransform(imageRef, cursorCoords),
  };

  let dropdownOptions: { value: number; label: string }[] = [];
  if (teamPayments) {
    dropdownOptions = teamPayments
      .map((_, i) => ({
        value: i,
        label: teamPayments[i].name,
      }))
      .reverse();
  }

  return (
    <div onMouseMove={(e) => setCursorCoords([e.clientX, e.clientY])}>
      <Content>
        <Copy>
          <strong>Templar, you are seen.</strong>
          <br />
          <br />
          With each stone you lay the Temple stands taller.
          <br />
          <br />
          Now the Temple gives back to you.
        </Copy>

        <div ref={imageRef}>
          <EyeArea>
            <Image src={eyeImage} fillContainer />
            <Pupil style={pupilStyle} />
          </EyeArea>
        </div>

        {hasFailedToLoad ? (
          <TotalAllocation>
            Your allocation could not be loaded. Refresh the page to try again.
          </TotalAllocation>
        ) : (
          <TotalAllocation
            title={`Total epoch allocation: ${plain(allocationFixed)} ${PAYMENT_TOKEN}`}
          >
            Total epoch allocation: {toNumber(allocationFixed).toLocaleString()}{' '}
            {PAYMENT_TOKEN}
          </TotalAllocation>
        )}

        <ButtonArea>
          {!hasFailedToLoad && (
            <CollectionValues>
              <label
                title={`Collectable: ${plain(claimableFixed)} ${PAYMENT_TOKEN}`}
              >
                Collectable: {toNumber(claimableFixed).toLocaleString()}{' '}
                {PAYMENT_TOKEN}
              </label>
              <label
                title={`Vested: ${plain(remainingAllocationFixed)} ${PAYMENT_TOKEN}`}
              >
                Vested: {toNumber(remainingAllocationFixed).toLocaleString()}{' '}
                {PAYMENT_TOKEN}
              </label>
            </CollectionValues>
          )}
          <Button
            label={labelFixed}
            isUppercase
            disabled={collectingFixed || !isPositive(claimableFixed)}
            onClick={() => onCollectTeamFixedPayment()}
          />
        </ButtonArea>
        {teamPayments && (
          <EpochDropdownContainer>
            <InputSelect
              options={dropdownOptions}
              defaultValue={dropdownOptions[0]}
              onChange={(e) => {
                if (e) setSelectedEpoch(e.value);
              }}
              maxMenuItems={10}
            ></InputSelect>
          </EpochDropdownContainer>
        )}
      </Content>
    </div>
  );
};

function useTempleTeamPayments(): TeamPaymentsState {
  const { wallet } = useWallet();
  const { papi } = useApiManager();
  const sendTransaction = useTransaction();

  const [state, dispatch] = useReducer(reducer, { ...reducerInitialState });

  const [selectedEpoch, setSelectedEpoch] = useState<number>(
    teamPayments ? teamPayments.length - 1 : 0
  );

  const [claimableFixed, setClaimableFixed] = useState(ZERO);

  const [allocationFixed, setAllocationFixed] = useState(ZERO);

  const [hasFailedToLoad, setHasFailedToLoad] = useState(false);

  const [remainingAllocationFixed, setRemainingAllocationFixed] =
    useState(ZERO);

  const [claimed, setClaimed] = useState(false);

  function reducer(state: ReducerState, action: Action): ReducerState {
    switch (action.type) {
      case 'default-fixed':
        return {
          ...state,
          collectingFixed: false,
          labelFixed: `Collect ${PAYMENT_TOKEN} for impact`,
        };
      case 'collect-fixed':
        return { ...state, collectingFixed: true, labelFixed: 'Collecting...' };
      case 'success-fixed':
        return {
          ...state,
          collectingFixed: false,
          labelFixed: 'Collected',
        };
      case 'failure-fixed': {
        return {
          ...state,
          collectingFixed: false,
          labelFixed: 'Failed to collect',
        };
      }
      default:
        return state;
    }
  }

  useEffect(() => {
    // set once the epoch or wallet changes: a late answer must not be shown
    let stale = false;

    const getAllocationAndClaimableAmounts = async () => {
      if (!wallet || !teamPayments) return;
      const payment = await papi.legacy.fetchTeamPayment(
        teamPayments[selectedEpoch].address,
        wallet
      );
      if (stale) return;
      setAllocationFixed(payment.allocation);
      setRemainingAllocationFixed(payment.remaining);
      setClaimableFixed(payment.claimable);
      if (isPositive(payment.claimable)) dispatch({ type: 'default-fixed' });
    };

    // clear the last epoch's or wallet's amounts while these load
    setAllocationFixed(ZERO);
    setRemainingAllocationFixed(ZERO);
    setClaimableFixed(ZERO);
    setHasFailedToLoad(false);
    getAllocationAndClaimableAmounts().catch((e) => {
      console.error('Failed to load the team payment', e);
      if (!stale) setHasFailedToLoad(true);
    });

    return () => {
      stale = true;
    };
  }, [papi, wallet, claimed, selectedEpoch]);

  async function onCollectTeamFixedPayment() {
    if (!wallet || !teamPayments) return;
    dispatch({ type: 'collect-fixed' });

    const payments = teamPayments[selectedEpoch].address;
    // the first 15 epochs were paid in TEMPLE
    const token =
      selectedEpoch <= 14 ? TICKER_SYMBOL.TEMPLE_TOKEN : PAYMENT_TOKEN;
    const isMined = await sendTransaction({
      chainId: defaultChain.id,
      account: wallet,
      write: (sapi, onSafeWait) =>
        sapi.legacy.claimTeamPayment({ payments }, onSafeWait),
      ok: `${token} claimed`,
      fail: `Error claiming ${token}`,
    });

    if (isMined) {
      setClaimed(!claimed);
      dispatch({ type: 'success-fixed' });
    } else {
      dispatch({ type: 'failure-fixed' });
    }
  }

  return {
    collectingFixed: state.collectingFixed,
    labelFixed: state.labelFixed,
    claimableFixed,
    remainingAllocationFixed,
    allocationFixed,
    hasFailedToLoad,
    setSelectedEpoch,
    onCollectTeamFixedPayment,
  };
}

function getPupilTransform(
  imageRef: React.RefObject<HTMLDivElement>,
  cursorCoords: number[]
) {
  const headerHeight = 80;

  if (imageRef.current) {
    const x = 0 - window.innerWidth / 2 + cursorCoords[0];
    const y =
      0 -
      window.innerHeight / 2 +
      imageRef.current.offsetTop +
      cursorCoords[1] -
      headerHeight;

    const values = normalizeTransform(x, y);
    return `translate(${values[0]}px, ${values[1]}px)`;
  }
}

function normalizeTransform(x: number, y: number) {
  if (Math.abs(x) + Math.abs(y) <= 10) {
    return [x, y];
  }

  const multipleOfLength = (Math.abs(x) + Math.abs(y)) / 10;

  return [x / multipleOfLength, y / multipleOfLength];
}

const Content = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
`;

const Copy = styled.p`
  text-align: center;
  margin-bottom: 3rem;
`;

const ButtonArea = styled.div`
  max-width: 31.25rem;
  width: 100%;
  margin-top: 4rem;
`;

const CollectionValues = styled.div`
  position: relative;
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 1rem;
  color: ${({ theme }) => theme.palette.brand};
`;

const EyeArea = styled.div`
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  width: 18.75rem;
  height: 18.75rem;
`;

const Pupil = styled.div`
  position: absolute;
  height: 1rem;
  width: 1rem;
  background-color: ${({ theme }) => theme.palette.brand};
  border-radius: 1rem;
`;

const TotalAllocation = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.palette.brand};
  font-size: 1.5rem;
  padding-top: 0.5rem;
`;

const EpochDropdownContainer = styled.div`
  position: absolute;
  right: 0;
  width: 12rem;
`;

export default TeamPayments;
