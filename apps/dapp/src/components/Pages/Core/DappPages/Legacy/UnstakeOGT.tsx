import styled from 'styled-components';
import { useWallet } from 'providers/WalletProvider';
import { useRefreshWalletState } from 'hooks/use-refresh-wallet-state';
import { useEffect } from 'react';
import { useUnstakeOGTemple } from 'hooks/core/use-unstake-ogtemple';
import { formatTemple } from 'components/Vault/utils';
import { isPositive, ZERO } from 'utils/amount';
import { useStaking } from 'providers/StakingProvider';
import { TradeButton } from '../../NewUI/Home';

export const UnstakeOGT = () => {
  const { wallet, signer, balance, updateBalance, connect } = useWallet();
  const refreshWallet = useRefreshWalletState();
  const { lockedEntries, updateLockedEntries, claimOgTemple } = useStaking();
  const [unstake, { isLoading: unstakeLoading }] =
    useUnstakeOGTemple(refreshWallet);

  useEffect(() => {
    const onMount = async () => {
      if (wallet && signer) {
        await Promise.all([updateLockedEntries(), updateBalance()]);
      }
    };
    void onMount();
    // updateLockedEntries changes on every render, which would refetch in a loop
    // oxlint-disable-next-line react/exhaustive-deps
  }, [wallet, signer]);

  const buttonIsDisabled = unstakeLoading || !isPositive(balance.OGTEMPLE);

  const handleUnlockOGT = async () => {
    await Promise.all(
      lockedEntries.map(async (entry) => {
        try {
          if (Date.now() > entry.lockedUntilTimestamp) await claimOgTemple(0);
          await Promise.all([updateLockedEntries(), updateBalance()]);
        } catch (e) {
          console.log(e);
        }
      })
    );
  };

  return (
    <UnstakeContainer>
      <Title>Unstake OGTemple</Title>
      {/* Display Unlock if they have lockedOGT, then display Unstake */}
      {lockedEntries.length > 0 ? (
        <>
          <TopSubtitle>
            You can claim locked OGTemple from the Opening Ceremony:
          </TopSubtitle>
          {!wallet ? (
            <TradeButton
              label={`Connect`}
              onClick={() => {
                connect();
              }}
            />
          ) : (
            <TradeButton
              isSmall
              onClick={() => handleUnlockOGT()}
              disabled={Date.now() < lockedEntries[0].lockedUntilTimestamp}
            >
              Claim{' '}
              {formatTemple(
                lockedEntries.reduce(
                  (sum, cur) => sum.add(cur.balanceOGTemple),
                  ZERO
                )
              )}{' '}
              OGTemple
            </TradeButton>
          )}
          <Subtitle>
            {lockedEntries.length > 1 && (
              <span>
                You will have {lockedEntries.length} transactions to claim your
                locked OGTemple.
                <br />
                <br />
              </span>
            )}
            After unlocking OGT, you will be able to convert it to TEMPLE on
            this same screen.
          </Subtitle>
        </>
      ) : (
        <>
          <Subtitle>
            You have {formatTemple(balance.OGTEMPLE)} OGT you can unstake and
            convert to TEMPLE.
          </Subtitle>
          <ButtonContainer>
            {!wallet ? (
              <TradeButton
                label={`Connect`}
                onClick={() => {
                  connect();
                }}
              />
            ) : (
              <TradeButton
                disabled={buttonIsDisabled}
                onClick={() => unstake(balance.OGTEMPLE)}
              >
                Unstake
              </TradeButton>
            )}
          </ButtonContainer>
        </>
      )}
    </UnstakeContainer>
  );
};

const ButtonContainer = styled.div`
  display: flex;
`;

const TopSubtitle = styled.div`
  color: ${({ theme }) => theme.palette.brand};
  letter-spacing: 0.05rem;
  line-height: 1.25rem;
  text-align: center;
`;

const Subtitle = styled.div`
  color: ${({ theme }) => theme.palette.brand};
  letter-spacing: 0.05rem;
  line-height: 1.25rem;
  margin-top: 20px;
  text-align: center;
`;

const Title = styled.div`
  padding-bottom: 1rem;
  color: ${({ theme }) => theme.palette.brandLight};
  padding-bottom: 1rem;
  font-size: 36px;
  line-height: 42px;
`;

const UnstakeContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  color: ${({ theme }) => theme.palette.brand};
  width: 350px;
`;

export default UnstakeOGT;
