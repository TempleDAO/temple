import type {
  Account,
  Address,
  Chain,
  Hex,
  Transport,
  WalletClient,
} from 'viem';
import type { ChainId } from 'constants/config/types';
import { buildSpiceBazaarTosMessage } from 'utils/spiceBazaarTos';

/**
 * What the dapp asks the wallet to do, as one account on one chain. Each thing
 * has a function here; there is none to sign or send just anything.
 */
export interface SignerApi {
  terms: {
    /** Signs the Granary terms as agreed to at timestamp. */
    sign: (timestamp: string) => Promise<Hex>;
  };
}

/**
 * Makes a signer. Throws if the wallet is on another account or chain. Call it
 * when the user acts, not at render, because the wallet may leave either.
 */
export type ConnectSigner = (
  as: { account: Address; chainId: ChainId },
  signal: AbortSignal
) => Promise<SignerApi>;

export function createSignerApi(
  walletClient: WalletClient<Transport, Chain, Account>
): SignerApi {
  const { account } = walletClient;
  return {
    terms: {
      sign: (timestamp) =>
        walletClient.signMessage({
          account,
          message: buildSpiceBazaarTosMessage(account.address, timestamp),
        }),
    },
  };
}
