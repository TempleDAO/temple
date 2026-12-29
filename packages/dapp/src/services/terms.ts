import type { Account, Chain, Hex, Transport, WalletClient } from 'viem';
import { buildSpiceBazaarTosMessage } from 'utils/spiceBazaarTos';

export interface TermsSignerApi {
  /** Signs the Granary terms as agreed to at timestamp. */
  sign: (timestamp: string) => Promise<Hex>;
}

export const createTermsSignerApi = (
  walletClient: WalletClient<Transport, Chain, Account>
): TermsSignerApi => ({
  sign: (timestamp) =>
    walletClient.signMessage({
      account: walletClient.account,
      message: buildSpiceBazaarTosMessage(
        walletClient.account.address,
        timestamp
      ),
    }),
});
