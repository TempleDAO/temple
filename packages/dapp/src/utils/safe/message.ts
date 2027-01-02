import { err, ok, type Result } from 'neverthrow';
import type { Hash, Hex } from 'viem';

import type { SafeApi } from './api';
import type { SafeApiError, SafeConfirmations, SafeSignable } from './types';

export type SafeSigningPath = 'offchain' | 'onchain-tx';

/** A signature count on one path, and the Safe app page where the owners sign it. */
export interface SafeOwnersProgress extends SafeConfirmations {
  source: SafeSigningPath;
  url: string;
}

/** How far a multisig's owners have got signing one message, off or on chain. */
export type SafeMessageProgress =
  // The chain records the message as signed.
  | { kind: 'recorded' }
  // Off chain at the threshold. The Safe itself may still refuse the signature.
  | { kind: 'joined'; signature: Hex; owners: SafeOwnersProgress }
  // Off chain at the threshold, but Safe has not joined the signatures yet.
  | { kind: 'threshold-unjoined'; owners: SafeOwnersProgress }
  // Owners still signing; owners undefined while Safe holds no record.
  | {
      kind: 'signing';
      owners: SafeOwnersProgress | undefined;
      signMessageTx: Hash | undefined;
    };

export async function readMessageProgress(
  safe: SafeApi,
  signable: SafeSignable
): Promise<Result<SafeMessageProgress, SafeApiError>> {
  const [message, onChain, tx] = await Promise.all([
    safe.getOffchainMessage(signable),
    safe.isValidSignature(signable, '0x'),
    safe.getTxFromMessage(signable),
  ]);

  const offchain: SafeOwnersProgress | undefined = message.isOk()
    ? {
        source: 'offchain',
        received: message.value.received,
        required: message.value.required,
        url: safe.messagesUrl,
      }
    : undefined;
  if (onChain.isOk() && onChain.value) return ok({ kind: 'recorded' });
  if (
    message.isOk() &&
    offchain !== undefined &&
    offchain.received >= offchain.required
  ) {
    const { signature } = message.value;
    return ok(
      signature === undefined
        ? { kind: 'threshold-unjoined', owners: offchain }
        : { kind: 'joined', signature, owners: offchain }
    );
  }

  const errors = [message, onChain, tx].flatMap((r): SafeApiError[] =>
    r.isErr() ? [r.error] : []
  );
  // Safe answered for another multisig: no count it gave can be trusted.
  const wrongSafe = errors.find((e) => e.kind === 'wrongSafe');
  if (wrongSafe !== undefined) return err(wrongSafe);

  const onchainTx: SafeOwnersProgress | undefined = tx.isOk()
    ? {
        source: 'onchain-tx',
        received: tx.value.received,
        required: tx.value.required,
        url: safe.txUrl(tx.value.safeTxHash),
      }
    : undefined;
  const signMessageTx = tx.isOk() ? tx.value.safeTxHash : undefined;
  // A tie sends the owners off chain.
  const furthest =
    onchainTx !== undefined &&
    (offchain === undefined || onchainTx.received > offchain.received)
      ? onchainTx
      : offchain;
  if (furthest !== undefined) {
    return ok({ kind: 'signing', owners: furthest, signMessageTx });
  }

  // A read that failed says nothing; only notFound is Safe holding no record.
  const unavailable = errors.find((e) => e.kind === 'unavailable');
  if (unavailable !== undefined) return err(unavailable);
  return ok({ kind: 'signing', owners: undefined, signMessageTx });
}
