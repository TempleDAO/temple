import { BaseError, UserRejectedRequestError } from 'viem';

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

/** What to tell the user about a failed wallet request. */
export function txErrorMessage(e: unknown): string {
  if (isUserRejection(e)) return 'Request rejected in your wallet.';
  if (e instanceof BaseError) return e.shortMessage;
  return e instanceof Error ? e.message : 'Something went wrong';
}
