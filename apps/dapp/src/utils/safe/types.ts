import type { Hash, Hex, TypedDataDefinition } from 'viem';
import type { LCAddress } from './address';

export interface SafeService {
  chainId: number;
  txServiceUrl: string;
  appUrl: string;
  // EIP-3770 short name, which is how the app addresses a Safe: eth:0x1234...
  shortName: string;
}

// Safe keys both its transaction service and its web app links by the chain's
// EIP-3770 short name.
export function safeMsigService(
  chainId: number,
  shortName: string
): SafeService {
  return {
    chainId,
    txServiceUrl: `https://api.safe.global/tx-service/${shortName}`,
    appUrl: 'https://app.safe.global',
    shortName,
  };
}

/** How often to ask the service while it has nothing to report. */
export const SAFE_MSIG_POLL_MS = 10_000;

/** What a signer signs: text (EIP-191) or EIP-712 typed data. */
export type SafeSignable =
  | { kind: 'text'; text: string }
  | { kind: 'typed'; typedData: TypedDataDefinition };

export interface SafeConfirmations {
  received: number;
  required: number;
}

/** How far the owners have got signing a message off chain. */
export interface SafeMessage extends SafeConfirmations {
  /**
   * Safe's own preparedSignature: the owners' signatures joined and ordered
   * the way the multisig's checkNSignatures wants them. Safe builds it, and
   * no caller needs to read inside it.
   *
   * The service declares it nullable; a null reads back as undefined. Null
   * would mean a message with no confirmations, and the first owner's
   * signature is what creates a message, so in practice null never appears.
   */
  signature: Hex | undefined;
}

interface SafeTx0 extends SafeConfirmations {
  safeTxHash: Hash;
}

/** Waiting for owners to sign, or execution to be started. */
export interface SafePendingTx extends SafeTx0 {
  status: 'pending';
}

/**
 * Another transaction has spent this one's nonce, so it can never execute.
 */
interface SafeReplacedTx extends SafeTx0 {
  status: 'replaced';
}

interface SafeExecutedTx extends SafeTx0 {
  status: 'executed';
  // Once the execution is sent to the mempool, a tx hash is allocated for it.
  transactionHash: Hash;
  // Whether the call inside the transaction worked, determined by the Safe API.
  // A Safe configured to pay its executor a gas refund swallows a failed call
  // so that it can still pay, which leaves the chain receipt's own status
  // reading as a success.
  //
  // Undefined when Safe has seen the execution but not yet read its receipt.
  succeeded: boolean | undefined;
}

/** Either still waiting for signers/execution, or now replaced. */
type SafeUnexecutedTx = SafePendingTx | SafeReplacedTx;

export type SafeTx = SafeUnexecutedTx | SafeExecutedTx;

// The service or the node did not answer. Try again later. The cause is
// whatever was caught, which a JS throw site leaves untyped.
export type SafeUnavailable = { kind: 'unavailable'; cause: unknown };

export type SafeApiError =
  // Safe has no record of it. A transaction proposed seconds ago reads this
  // way until Safe indexes it, which may take minutes.
  | { kind: 'notFound' }
  | SafeUnavailable
  // Safe answered about a different multisig, which means the wrong service or
  // the wrong address. Trying again will not help.
  | { kind: 'wrongSafe'; answeredFor: LCAddress };

// The address holds code, but Safe's service did not say whether it is one
// of its multisigs, and the chain could not rule it out. Not an answer: never
// cache it.
export type SafeUnidentifiedContract = {
  kind: 'unidentifiedContract';
  cause: unknown;
};

/**
 * Why a wallet got no api. `notASafe` is a settled answer, safe to hold for
 * as long as the wallet is connected. The others are not answers, and must
 * never be cached.
 */
export type CreateSafeApiError =
  | { kind: 'notASafe' }
  // getCode did not answer
  | SafeUnavailable
  | SafeUnidentifiedContract;
