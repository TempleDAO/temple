import { useWallet } from 'providers/WalletProvider';
import useRequestState from 'hooks/use-request-state';
import { useNotification } from 'providers/NotificationProvider';
import { getBigNumberFromString } from 'components/Vault/utils';
import { getAppConfig } from 'constants/config';

const { vaultEarlyExit } = getAppConfig().contracts;

export const useWithdrawFromVault = (onSuccess: () => Promise<void>) => {
  const { signer, wallet } = useWallet();
  const { openNotification } = useNotification();

  const withdrawEarly = async (subvaultAddress: string, amount: string) => {
    if (!signer || !wallet) {
      console.error(`
        Attempted to withdraw early from vault: ${vaultEarlyExit.address} without a valid signer.
      `);
      return;
    }

    const bigAmount = getBigNumberFromString(amount);
    const vaultEarlyWithdrawal = vaultEarlyExit.contractFactory.connect(
      vaultEarlyExit.address,
      signer
    );

    const receipt = await vaultEarlyWithdrawal.withdraw(
      subvaultAddress,
      bigAmount,
      { gasLimit: 400000 }
    );
    await receipt.wait();

    openNotification({
      title: 'Early withdraw success',
      hash: receipt.hash,
    });

    await onSuccess();
  };

  return {
    withdrawEarly: useRequestState(withdrawEarly),
  };
};
