import { err, ok, type Result } from 'neverthrow';
import type { Hash, Hex } from 'viem';
import { describe, expect, it } from 'vitest';

import { lcAddress } from './address';
import type { SafeApi } from './api';
import { readMessageProgress, type SafeMessageProgress } from './message';
import type {
  SafeApiError,
  SafeMessage,
  SafePendingTx,
  SafeSignable,
  SafeUnavailable,
} from './types';

const SIGNABLE: SafeSignable = { kind: 'text', text: 'I agree' };
const PREPARED: Hex = `0x${'55'.repeat(130)}`;
const SIGN_TX: Hash = `0x${'44'.repeat(32)}`;
const MESSAGES_URL = 'https://app.safe.example/transactions/messages';
const TX_URL = `https://app.safe.example/transactions/tx?id=${SIGN_TX}`;

const NOT_FOUND: SafeApiError = { kind: 'notFound' };
const UNAVAILABLE: SafeUnavailable = {
  kind: 'unavailable',
  cause: 'no service',
};
const WRONG_SAFE: SafeApiError = {
  kind: 'wrongSafe',
  answeredFor: lcAddress(`0x${'22'.repeat(20)}`),
};

const message = (
  received: number,
  required: number,
  signature?: Hex
): Result<SafeMessage, SafeApiError> => ok({ received, required, signature });
const queued = (
  received: number,
  required: number
): Result<SafePendingTx, SafeApiError> =>
  ok({ status: 'pending', safeTxHash: SIGN_TX, received, required });

interface Reads {
  message: Result<SafeMessage, SafeApiError>;
  onChain: Result<boolean, SafeUnavailable>;
  tx: Result<SafePendingTx, SafeApiError>;
}

// A multisig whose three message reads answer as the row says, each for the
// signable asked about.
function scriptedSafe(reads: Reads): SafeApi {
  const asked = (signable: SafeSignable) => {
    expect(signable).toBe(SIGNABLE);
  };
  const notAsked = () => {
    throw new Error('not asked');
  };
  return {
    address: lcAddress(`0x${'11'.repeat(20)}`),
    getOffchainMessage: async (s) => (asked(s), reads.message),
    isValidSignature: async (s, signature) => {
      asked(s);
      expect(signature).toBe('0x');
      return reads.onChain;
    },
    getTxFromMessage: async (s) => (asked(s), reads.tx),
    getTxFromHash: notAsked,
    txUrl: (safeTxHash) =>
      `https://app.safe.example/transactions/tx?id=${safeTxHash}`,
    messagesUrl: MESSAGES_URL,
    queueUrl: 'https://app.safe.example/transactions/queue',
  };
}

const NOTHING: Reads = {
  message: err(NOT_FOUND),
  onChain: ok(false),
  tx: err(NOT_FOUND),
};

describe('readMessageProgress', () => {
  it.each<{
    name: string;
    reads: Reads;
    expected: Result<SafeMessageProgress, SafeApiError>;
  }>([
    {
      name: 'a joined off-chain signature at the threshold is joined',
      reads: { ...NOTHING, message: message(2, 2, PREPARED) },
      expected: ok({
        kind: 'joined',
        signature: PREPARED,
        owners: {
          source: 'offchain',
          received: 2,
          required: 2,
          url: MESSAGES_URL,
        },
      }),
    },
    {
      name: 'a message the chain records is recorded',
      reads: { ...NOTHING, onChain: ok(true), tx: err(UNAVAILABLE) },
      expected: ok({ kind: 'recorded' }),
    },
    {
      name: 'the chain comes before a joined signature the Safe may refuse',
      reads: {
        ...NOTHING,
        message: message(2, 2, PREPARED),
        onChain: ok(true),
      },
      expected: ok({ kind: 'recorded' }),
    },
    {
      name: 'off chain at the threshold with no joined signature',
      reads: { ...NOTHING, message: message(2, 2) },
      expected: ok({
        kind: 'threshold-unjoined',
        owners: {
          source: 'offchain',
          received: 2,
          required: 2,
          url: MESSAGES_URL,
        },
      }),
    },
    {
      name: 'a wrong Safe beside a count is a wrong Safe',
      reads: { ...NOTHING, message: message(1, 2), tx: err(WRONG_SAFE) },
      expected: err(WRONG_SAFE),
    },
    {
      name: 'a count beside a failed read is still the count',
      reads: { ...NOTHING, message: message(1, 2), onChain: err(UNAVAILABLE) },
      expected: ok({
        kind: 'signing',
        owners: {
          source: 'offchain',
          received: 1,
          required: 2,
          url: MESSAGES_URL,
        },
        signMessageTx: undefined,
      }),
    },
    {
      name: 'a failed read with no count is unavailable',
      reads: { ...NOTHING, message: err(UNAVAILABLE) },
      expected: err(UNAVAILABLE),
    },
    {
      name: 'no record anywhere is signing with no owners',
      reads: NOTHING,
      expected: ok({
        kind: 'signing',
        owners: undefined,
        signMessageTx: undefined,
      }),
    },
    {
      name: 'an on-chain proposal with more signatures beats the off-chain count',
      reads: { ...NOTHING, message: message(1, 2), tx: queued(2, 2) },
      expected: ok({
        kind: 'signing',
        owners: { source: 'onchain-tx', received: 2, required: 2, url: TX_URL },
        signMessageTx: SIGN_TX,
      }),
    },
    {
      name: 'an on-chain proposal with no confirmations is a count of 0',
      reads: { ...NOTHING, tx: queued(0, 2) },
      expected: ok({
        kind: 'signing',
        owners: { source: 'onchain-tx', received: 0, required: 2, url: TX_URL },
        signMessageTx: SIGN_TX,
      }),
    },
    {
      name: 'an off-chain count beats a lower on-chain proposal',
      reads: { ...NOTHING, message: message(2, 3), tx: queued(1, 3) },
      expected: ok({
        kind: 'signing',
        owners: {
          source: 'offchain',
          received: 2,
          required: 3,
          url: MESSAGES_URL,
        },
        signMessageTx: SIGN_TX,
      }),
    },
  ])('$name', async ({ reads, expected }) => {
    expect(await readMessageProgress(scriptedSafe(reads), SIGNABLE)).toEqual(
      expected
    );
  });
});
