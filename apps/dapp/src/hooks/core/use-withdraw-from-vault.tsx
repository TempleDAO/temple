import { useWallet } from 'providers/WalletProvider';
import useRequestState from 'hooks/use-request-state';
import { useNotification } from 'providers/NotificationProvider';
import type { Amount } from 'utils/amount';
import { getAppConfig } from 'constants/config';

const { contracts, tokens } = getAppConfig();
const { vaultEarlyExit } = contracts;

export const useWithdrawFromVault = (onSuccess: () => Promise<void>) => {
  const { signer, wallet } = useWallet();
  const { openNotification } = useNotification();

  const withdrawEarly = async (subvaultAddress: string, amount: Amount) => {
    if (!signer || !wallet) {
      console.error(`
        Attempted to withdraw early from vault: ${vaultEarlyExit.address} without a valid signer.
      `);
      return;
    }

    const vaultEarlyWithdrawal = vaultEarlyExit.contractFactory.connect(
      vaultEarlyExit.address,
      signer
    );

    const receipt = await vaultEarlyWithdrawal.withdraw(
      subvaultAddress,
      // a vault counts its amounts in TEMPLE
      tokens.templeToken.biFromBr(amount),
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
