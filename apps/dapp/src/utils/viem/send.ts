import type {
  Abi,
  Account,
  Chain,
  ContractFunctionArgs,
  ContractFunctionName,
  EstimateContractGasParameters,
  Hash,
  TransactionReceipt,
  Transport,
  WalletClient,
  WriteContractParameters,
} from 'viem';
import { isSafe, waitForSafeExecution } from 'utils/safe/execution';
import { isLostContact, SafeLostContactError } from './errors';
import { waitForReceipt } from './receipt';
import type { PublicClient } from './types';

const GAS_BUFFER_PERCENT = 25n;

export interface Sender {
  walletClient: WalletClient<Transport, Chain, Account>;
  // the dapp's own RPC: a Safe may never answer a read
  publicClient: PublicClient;
  /** Stops a send that the wallet hasn't been asked for, and a Safe's wait. */
  signal: AbortSignal;
  /** Asks the user to confirm in their Safe. The result closes the message. */
  showSafePrompt?: () => () => void;
}

/** Called with the hash the wallet answered as a Safe's owners are waited for. */
export type OnSafeWait = (safeTxOrTxHash: Hash) => void;
/** Sends a transaction, and resolves once it is mined. */
export type Send<Req> = (
  req: Req,
  onSafeWait: OnSafeWait
) => Promise<TransactionReceipt>;

/**
 * Sends a contract call from the connected wallet and waits until it is mined.
 * With a Safe that is once its owners execute it, which can take days;
 * onSafeWait is called as that wait starts.
 *
 * The gas is estimated first, so a call that would revert throws its reason
 * before the wallet is asked.
 */
export async function sendCall<
  const abi extends Abi,
  functionName extends ContractFunctionName<abi, 'nonpayable' | 'payable'>,
  args extends ContractFunctionArgs<
    abi,
    'nonpayable' | 'payable',
    functionName
  >,
>(
  { walletClient, publicClient, signal, showSafePrompt }: Sender,
  call: Omit<
    EstimateContractGasParameters<abi, functionName, args, Chain>,
    'account' | 'chain'
  >,
  onSafeWait: OnSafeWait
): Promise<TransactionReceipt> {
  const { account, chain } = walletClient;
  // viem can't check a call whose ABI is still generic; the signature above
  // has already checked it.
  const request = { ...call, account, chain } as never;

  const fromSafe = await isSafe(publicClient, account.address);
  const estimate = await publicClient.estimateContractGas(request);
  const sentAtBlock = await publicClient.getBlockNumber({ cacheTime: 0 });
  signal.throwIfAborted();
  const closePrompt = fromSafe ? showSafePrompt?.() : undefined;
  let hash: Hash;
  try {
    hash = await walletClient.writeContract({
      ...(request as WriteContractParameters),
      account,
      chain,
      // Gas sent to a Safe becomes safeTxGas, and the Safe then mines a failed
      // call as a success.
      gas: fromSafe ? 0n : (estimate * (100n + GAS_BUFFER_PERCENT)) / 100n,
    });
  } catch (e) {
    // Before the signal: the Safe may hold the proposal, even if the page was left.
    if (fromSafe && isLostContact(e)) throw new SafeLostContactError(e);
    // viem wraps the reason the signal gave
    signal.throwIfAborted();
    throw e;
  } finally {
    closePrompt?.();
  }

  if (fromSafe) {
    onSafeWait(hash);
    return waitForSafeExecution(publicClient, account.address, hash, signal);
  }
  const receipt = await waitForReceipt(publicClient, hash, {
    wallet: walletClient,
    sentAtBlock,
  });
  if (!receipt) throw new Error('The transaction was replaced in the wallet.');
  if (receipt.status === 'reverted') throw new Error('The transaction failed.');
  return receipt;
}
