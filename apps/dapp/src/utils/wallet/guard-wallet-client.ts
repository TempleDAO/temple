import {
  type Account,
  type Address,
  type Chain,
  type Client,
  createClient,
  custom,
  isAddressEqual,
  type Transport,
  type WalletClient,
  walletActions,
} from 'viem';
import { WalletChangedError } from 'utils/viem/errors';

// What a wallet says of itself when it moves.
interface WalletMove {
  accounts?: readonly Address[] | undefined;
  chainId?: number | undefined;
}

// The wallet's own connector: React hears of a change later.
interface CurrentWallet {
  getAccounts: () => Promise<readonly Address[]>;
  getChainId: () => Promise<number>;
  emitter: {
    on: (event: 'change', heard: (move: WalletMove) => void) => void;
    off: (event: 'change', heard: (move: WalletMove) => void) => void;
  };
}

// A pattern, not a list: viem's EIP-1193 schema keeps adding signs and sends.
const SIGNS_OR_SENDS = /sign|send/i;

/**
 * The same client, but it asks for no signature or transaction once the signal
 * aborts, or the wallet has left its account or chain. The check is in the
 * transport, so it also covers the requests viem makes by itself.
 */
export function guardWalletClient(
  client: Client<Transport, Chain, Account>,
  wallet: CurrentWallet,
  signal: AbortSignal
): WalletClient<Transport, Chain, Account> {
  const checkWallet = async () => {
    const { accounts, chainIds } = await readWallet(wallet);
    signal.throwIfAborted();
    if (
      !accounts.every((a) => a && isAddressEqual(a, client.account.address))
    ) {
      throw new WalletChangedError('account');
    }
    // A Safe on another chain is another Safe, so this holds for text too.
    if (chainIds.some((id) => id !== client.chain.id)) {
      throw new WalletChangedError('network');
    }
  };
  return createClient({
    account: client.account,
    chain: client.chain,
    transport: custom(
      {
        async request(args) {
          if (SIGNS_OR_SENDS.test(args.method)) await checkWallet();
          return client.request(args);
        },
      },
      { retryCount: 0 }
    ),
  }).extend(walletActions);
}

// Every account and chain the wallet names while it is read, by answer or by
// event. Either can be the older one, so they count only when they agree.
async function readWallet(wallet: CurrentWallet) {
  const accounts: (Address | undefined)[] = [];
  const chainIds: number[] = [];
  const hear = (move: WalletMove) => {
    // A wallet may share several accounts. The first is its current one.
    if (move.accounts) accounts.push(move.accounts[0]);
    if (move.chainId !== undefined) chainIds.push(move.chainId);
  };
  wallet.emitter.on('change', hear);
  try {
    const [held, chainId] = await Promise.all([
      wallet.getAccounts(),
      wallet.getChainId(),
    ]);
    hear({ accounts: held, chainId });
    return { accounts, chainIds };
  } finally {
    wallet.emitter.off('change', hear);
  }
}
