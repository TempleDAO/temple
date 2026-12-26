import { BaseError, UserRejectedRequestError } from 'viem';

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
