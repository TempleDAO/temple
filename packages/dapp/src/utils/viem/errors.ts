import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  InternalRpcError,
  isHex,
  UserRejectedRequestError,
} from 'viem';

/**
 * The wallet left the account or network a request was for, so it was asked for
 * nothing more.
 */
export class WalletChangedError extends BaseError {
  override name = 'WalletChangedError';
  constructor(what: 'account' | 'network') {
    super(
      `Your wallet's ${what} changed, so it was not asked for anything more. Try again.`
    );
  }
}

/**
 * WalletConnect lost the Safe before it answered. The Safe can still hold the
 * prompt or proposal.
 */
export class SafeLostContactError extends BaseError {
  override name = 'SafeLostContactError';
  constructor(cause: Error) {
    super(
      'Lost contact with your Safe. The transaction may still be there: check before you try again.',
      { cause }
    );
  }
}

/** Whether a request to a Safe failed with WalletConnect's own error. */
export function isLostContact(e: unknown): e is Error {
  return (
    e instanceof Error &&
    /request expired|failed to publish|user disconnected/i.test(e.message)
  );
}

/** The wallet refused, or was never asked. */
export function endedUnsigned(e: unknown): boolean {
  return isUserRejection(e) || e instanceof WalletChangedError;
}

export function isUserRejection(e: unknown): boolean {
  return (
    e instanceof BaseError &&
    e.walk((cause) => cause instanceof UserRejectedRequestError) !== null
  );
}

/**
 * Whether a contract refused a read, or isn't there. Any other failure says
 * nothing about the contract.
 */
export function isRevert(e: unknown): boolean {
  if (!(e instanceof BaseError)) return false;
  if (e.walk((c) => c instanceof ContractFunctionZeroDataError)) return true;
  const revert = e.walk((c) => c instanceof ContractFunctionRevertedError);
  if (!(revert instanceof ContractFunctionRevertedError)) return false;
  // viem calls a node's internal error a revert too. That one has no revert
  // data, and doesn't say "revert".
  const internal = e.walk((c) => c instanceof InternalRpcError);
  return (
    isHex(revert.raw) ||
    !(internal instanceof InternalRpcError) ||
    /revert/i.test(internal.details)
  );
}

// How MetaMask and Ledger's own library name a locked device: by its status
// code, or in words.
const LOCKED_DEVICE =
  /\b0x(5515|6b0c)\b|\bdevice (is )?locked\b|\blocked device\b|\bledger is locked\b/i;

/** What to tell the user about a failed wallet request. */
export function txErrorMessage(e: unknown): string {
  if (isUserRejection(e)) return 'Request rejected in your wallet.';
  if (e instanceof BaseError) {
    // details is the wallet's own text, without the request
    return LOCKED_DEVICE.test(e.details)
      ? 'Your hardware wallet is locked. Unlock it and try again.'
      : e.shortMessage;
  }
  return e instanceof Error ? e.message : 'Something went wrong';
}

/** The same, cut to fit a notification. */
export function noticeText(e: unknown): string {
  const text = txErrorMessage(e);
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

/** The name of the custom error a contract refused a transaction with. */
export function revertName(e: unknown): string | undefined {
  if (!(e instanceof BaseError)) return undefined;
  const revert = e.walk((c) => c instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError
    ? revert.data?.errorName
    : undefined;
}
