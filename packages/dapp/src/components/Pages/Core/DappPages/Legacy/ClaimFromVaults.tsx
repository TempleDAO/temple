import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import { formatTemple } from 'components/Vault/utils';
import { getAppConfig } from 'constants/config';
import { useApiManager } from 'hooks/use-api-manager';
import { useTransaction } from 'hooks/use-transaction';
import { useWallet } from 'providers/WalletProvider';
import { type Amount, isPositive, ZERO } from 'utils/amount';
import { getQueryKey } from 'utils/react-query-helpers';
import { newToken } from 'utils/token';
import { TradeButton } from '../../NewUI/Home';
import { VaultButton } from '../../VaultPages/VaultContent';

const { vaultEarlyExit } = getAppConfig().contracts;

const LEGACY_SUBVAULTS = [
  { id: '0x402832eC42305cf7123BC9903f693E944484b9c1', label: 'A' },
  { id: '0xa99980c64fc6c302377c39f21431217fcbaf39af', label: 'B' },
  { id: '0xb6226ad4fef850dc8b85a83bdc0d4aff9c61cd39', label: 'C' },
  { id: '0xd43cc1814bd87b67b318e4807cde50c090d01c1a', label: 'D' },
] as const;

export const ClaimFromVaults = () => {
  const { wallet, updateBalance, connect } = useWallet();
  const { papi } = useApiManager();
  const sendTransaction = useTransaction();
  const [picked, setPicked] = useState<string>();
  useEffect(() => setPicked(undefined), [wallet]);
  const [isSending, setIsSending] = useState(false);

  const { data: balances, refetch } = useQuery({
    queryKey: getQueryKey.vaultBalances(wallet),
    queryFn: () =>
      Promise.all(
        LEGACY_SUBVAULTS.map(async ({ id }) =>
          wallet ? papi.legacy.fetchVaultBalance(id, wallet) : ZERO
        )
      ),
    enabled: !!wallet,
  });
  const vaults = LEGACY_SUBVAULTS.map((vault, i) => ({
    ...vault,
    balance: balances?.[i] ?? ZERO,
  }));

  // the fullest one, until the user picks
  const selected =
    vaults.find((v) => v.id === picked) ??
    vaults.reduce((most, v) => (v.balance.gt(most.balance) ? v : most));

  const redeem = async (account: string, vault: string, amount: Amount) => {
    const { address: spender, chainId } = vaultEarlyExit;
    // a vault is itself a token, whose amounts are in TEMPLE
    const token = newToken({
      chainId,
      name: 'Temple vault',
      symbol: 'Vault',
      address: vault,
      decimals: 18,
    });
    setIsSending(true);
    try {
      const isMined = await sendTransaction({
        chainId,
        account,
        spend: { token, spender, amount },
        write: (sapi, onSafeWait) =>
          sapi.legacy.exitVault({ vault, amount }, onSafeWait),
        ok: 'Early withdraw success',
        fail: 'Error withdrawing from the vault',
      });
      if (!isMined) return;
      // the button stays disabled until the new balances are in
      await Promise.all([refetch(), updateBalance()]);
      setPicked(undefined);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <ClaimContainer>
      <ClaimTitle>Claim from Vaults</ClaimTitle>
      <ClaimSubtitle>Select Vault for Withdrawal</ClaimSubtitle>
      <SubvaultContainer>
        {vaults.map(({ id, label, balance }) => (
          <div key={id}>
            Subvault {label}:{' '}
            <ClaimAmount
              $isActive={id === selected.id && isPositive(selected.balance)}
              onClick={() => setPicked(id)}
            >
              {formatTemple(balance)} TEMPLE
            </ClaimAmount>
          </div>
        ))}
      </SubvaultContainer>

      <ButtonContainer>
        {!wallet ? (
          <TradeButton
            label={`Connect`}
            onClick={() => {
              connect();
            }}
          />
        ) : !isPositive(selected.balance) ? (
          <ClaimButton label={`Nothing to Claim`} disabled={true} />
        ) : (
          <ClaimButton
            label={`Redeem ${formatTemple(selected.balance)} TEMPLE`}
            disabled={isSending}
            onClick={() => redeem(wallet, selected.id, selected.balance)}
          />
        )}
      </ButtonContainer>
    </ClaimContainer>
  );
};

const ButtonContainer = styled.div`
  display: flex;
  width: 100%;
  justify-content: center;
`;

const ClaimAmount = styled.span<{ $isActive: boolean }>`
  text-decoration: underline;
  color: ${({ $isActive, theme }) =>
    $isActive ? theme.palette.brandLight : theme.palette.brand75};
  font-weight: ${(props) => (props.$isActive ? `bold` : `normal`)};
  cursor: pointer;
  &hover {
    color: ${({ theme }) => theme.palette.brandLight};
  }
`;

const SubvaultContainer = styled.div`
  display: flex;
  flex-direction: column;
  padding-bottom: 1.5rem;
  gap: 0.5rem;
`;

const ClaimButton = styled(VaultButton)`
  background: ${({ theme }) => theme.palette.gradients.dark};
  border: 1px solid #95613f;
  box-shadow: 0px 0px 20px rgba(222, 92, 6, 0.4);
  border-radius: 0.75rem;
  font-weight: 700;
  font-size: 1rem;
  letter-spacing: 0.1rem;
  text-transform: uppercase;
`;

const ClaimSubtitle = styled.div`
  font-size: 1.15rem;
  letter-spacing: 0.05rem;
  padding-bottom: 0.5rem;
`;

const ClaimTitle = styled.div`
  padding-bottom: 1rem;
  color: ${({ theme }) => theme.palette.brandLight};
  font-size: 36px;
  line-height: 42px;
  color: #ffdec9;
`;

const ClaimContainer = styled.div`
  display: flex;
  flex-direction: column;
  color: ${({ theme }) => theme.palette.brand};
  width: 350px;
  align-items: center;
`;

export default ClaimFromVaults;
