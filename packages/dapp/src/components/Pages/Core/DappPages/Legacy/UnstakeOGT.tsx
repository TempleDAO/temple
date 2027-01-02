import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BigRational } from '@mountainpath9/big-rational';
import styled from 'styled-components';
import { useWallet } from 'providers/WalletProvider';
import { useApiManager } from 'hooks/use-api-manager';
import { useTransaction } from 'hooks/use-transaction';
import { formatTemple } from 'components/Vault/utils';
import { getAppConfig } from 'constants/config';
import { isPositive, sumBr } from 'utils/amount';
import { getQueryKey } from 'utils/react-query-helpers';
import { TradeButton } from '../../NewUI/Home';

const { contracts, tokens } = getAppConfig();
const { lockedOgTemple, templeStaking } = contracts;

export const UnstakeOGT = () => {
  const { wallet, balance, isBalanceUnknown, updateBalance, connect } =
    useWallet();
  const { papi } = useApiManager();
  const sendTransaction = useTransaction();
  const [isSending, setIsSending] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const {
    data: locks = [],
    isLoadingError: isLocksUnknown,
    refetch: refetchLocks,
  } = useQuery({
    queryKey: getQueryKey.ogTempleLocks(wallet),
    queryFn: () => (wallet ? papi.legacy.fetchOgTempleLocks(wallet) : []),
    enabled: !!wallet,
  });
  useEffect(() => {
    if (wallet) void updateBalance();
  }, [wallet, updateBalance]);

  const hasFailedToLoad =
    isRetrying || isLocksUnknown || (isBalanceUnknown && locks.length === 0);

  const unlocked = locks.filter((lock) => Date.now() > lock.unlocksAt);

  // The buttons stay disabled until the new balances are in.
  const whileSending = async (send: () => Promise<void>) => {
    setIsSending(true);
    try {
      await send();
      await Promise.all([refetchLocks(), updateBalance()]);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSending(false);
    }
  };

  // Keeps the failure on show while it reads again: until then the page would
  // say there is nothing to unstake.
  const retry = async () => {
    setIsRetrying(true);
    await Promise.all([refetchLocks(), updateBalance()]);
    setIsRetrying(false);
  };

  const unlock = (account: string) =>
    whileSending(async () => {
      // The contract moves the last lock into the place of one it removes, so
      // going from the end leaves the places still to come as they were.
      for (const { index } of [...unlocked].reverse()) {
        const isMined = await sendTransaction({
          chainId: lockedOgTemple.chainId,
          account,
          write: (sapi, onSafeWait) =>
            sapi.legacy.unlockOgTemple({ index }, onSafeWait),
          ok: 'OGTEMPLE claimed',
          fail: 'Error claiming OGTEMPLE',
        });
        if (!isMined) return;
      }
    });

  const unstake = (account: string) =>
    whileSending(async () => {
      const token = tokens.ogTempleToken;
      // The balance shown can be old. If this read fails, the transaction's own
      // reads tell the user.
      const held = await papi.tokens
        .fetchBalance(account, token)
        .catch(() => balance.OGTEMPLE);
      const amount = BigRational.min(balance.OGTEMPLE, held);
      if (!isPositive(amount)) return;
      await sendTransaction({
        chainId: templeStaking.chainId,
        account,
        spend: { token, spender: templeStaking.address, amount },
        write: (sapi, onSafeWait) =>
          sapi.legacy.unstakeOgTemple({ amount }, onSafeWait),
        ok: 'Unstake successful',
        fail: 'Error unstaking OGTEMPLE',
      });
    });

  return (
    <UnstakeContainer>
      <Title>Unstake OGTemple</Title>
      {/* Display Unlock if they have lockedOGT, then display Unstake */}
      {wallet && hasFailedToLoad ? (
        <>
          <TopSubtitle>
            Your OGTemple could not be read. Check your connection and try
            again.
          </TopSubtitle>
          <ButtonContainer>
            <TradeButton disabled={isRetrying} onClick={retry}>
              Try again
            </TradeButton>
          </ButtonContainer>
        </>
      ) : wallet && locks.length > 0 ? (
        <>
          <TopSubtitle>
            You can claim locked OGTemple from the Opening Ceremony:
          </TopSubtitle>
          <TradeButton
            isSmall
            onClick={() => unlock(wallet)}
            disabled={isSending || unlocked.length === 0}
          >
            Claim {formatTemple(sumBr(locks.map((lock) => lock.amount)))}{' '}
            OGTemple
          </TradeButton>
          <Subtitle>
            {locks.length > 1 && (
              <span>
                You will have {locks.length} transactions to claim your locked
                OGTemple.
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
                disabled={isSending || !isPositive(balance.OGTEMPLE)}
                onClick={() => unstake(wallet)}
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
