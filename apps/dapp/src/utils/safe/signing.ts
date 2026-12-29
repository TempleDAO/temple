import { err, ok, type Result } from 'neverthrow';
import type { Address, Hash, Hex } from 'viem';
import { isUserRejection } from 'utils/viem/errors';
import type { PublicClient } from 'utils/viem/types';
import { createSafeApi, type SafeApi } from './api';
import { readMessageProgress, type SafeOwnersProgress } from './message';
import {
  SAFE_MSIG_POLL_MS,
  type SafeService,
  type SafeSignable,
  type SafeUnavailable,
  type SafeUnidentifiedContract,
} from './types';

// A non-Safe ERC-1271 wallet reads as an EOA: the caller checks its signature.
export type WalletKind = { kind: 'eoa' } | { kind: 'safe'; safe: SafeApi };

// What a Safe wait shows the user.
export type SafeWaiting =
  | { kind: 'offchain'; received: number; required: number; url: string }
  | { kind: 'onchain-tx'; received: number; required: number; url: string }
  // Safe holds no record of the message yet; its owners start it in Safe.
  | { kind: 'sign-in-safe'; url: string }
  | { kind: 'unreachable' };

export async function readWalletKind(
  service: SafeService,
  publicClient: PublicClient,
  owner: Address
): Promise<Result<WalletKind, SafeUnavailable | SafeUnidentifiedContract>> {
  const safe = await createSafeApi(service, publicClient, owner);
  if (safe.isOk()) return ok({ kind: 'safe', safe: safe.value });
  return safe.error.kind === 'notASafe' ? ok({ kind: 'eoa' }) : err(safe.error);
}

export type SafeSigningError =
  | { kind: 'stopped' }
  | { kind: 'wrong-safe' }
  // a wallet error other than a rejection while Safe held no record
  | { kind: 'wallet-stopped' }
  // The owners rejected the on-chain message's queued transaction.
  | { kind: 'rejected' };

// Consecutive ticks with a failed read before reporting unreachable.
const UNREACHABLE_AFTER_TICKS = 3;

// The wallet's answer to the signing request, as the poll loop sees it.
type WalletAnswer =
  | { kind: 'pending' }
  | { kind: 'signed'; signed: Hex }
  | { kind: 'failed'; error: unknown }
  // 0x, a wallet error already acted on, a signature already checked, or no
  // request sent: nothing left to act on.
  | { kind: 'checked' };

export type WalletRequest =
  | { kind: 'send'; request: () => Promise<Hex> }
  // The owners started in Safe already; ask the wallet nothing.
  | { kind: 'none' };

// Owners can take days, and Safe's service limits requests without a key to
// 5,000 a month: after a while, ask less often.
const SLOW_POLL_MS = 60_000;
const SLOW_AFTER_MS = 5 * 60_000;

// The signature to keep: the wallet's answer, or for a Safe its owners' joined
// signature, or 0x when they signed on chain. A Safe polls its service until
// the owners finish, reject, answer for another account or signal aborts; a
// wallet error ends it only while Safe holds no record. A Safe's signature
// counts only once the Safe itself accepts it.
export async function safeSignature(
  p: {
    wallet: WalletKind;
    request: WalletRequest;
    signable: SafeSignable;
    onWaiting: (waiting: SafeWaiting) => void;
  },
  signal: AbortSignal
): Promise<Result<Hex, SafeSigningError>> {
  const { wallet, request, signable, onWaiting } = p;
  if (wallet.kind === 'eoa') {
    if (request.kind === 'none') throw new Error('An EOA has no Safe to poll');
    if (signal.aborted) return err({ kind: 'stopped' });
    const signed = await request.request();
    if (signal.aborted) return err({ kind: 'stopped' });
    return ok(signed);
  }
  const { safe } = wallet;

  let reported: SafeWaiting | undefined;
  let recordSeen = false;
  const report = (waiting: SafeWaiting) => {
    if (waiting.kind === 'offchain' || waiting.kind === 'onchain-tx') {
      recordSeen = true;
    }
    if (JSON.stringify(waiting) !== JSON.stringify(reported)) {
      reported = waiting;
      onWaiting(waiting);
    }
  };
  if (signal.aborted) return err({ kind: 'stopped' });
  const signInSafe: SafeWaiting = {
    kind: 'sign-in-safe',
    url: safe.messagesUrl,
  };
  const held: { answer: WalletAnswer } = {
    answer: request.kind === 'send' ? { kind: 'pending' } : { kind: 'checked' },
  };
  const sleep: Sleep = { wake: noop };
  if (request.kind === 'send') {
    report(signInSafe);
    void request.request().then(
      (signed) => {
        held.answer =
          signed === '0x' ? { kind: 'checked' } : { kind: 'signed', signed };
        sleep.wake();
      },
      (error: unknown) => {
        held.answer = { kind: 'failed', error };
        sleep.wake();
      }
    );
  }

  const started = Date.now();
  let unavailableTicks = 0;
  const readFailed = () => {
    unavailableTicks++;
    if (unavailableTicks >= UNREACHABLE_AFTER_TICKS) {
      report({ kind: 'unreachable' });
    }
  };
  // The last SignMessageLib proposal Safe held for the message.
  let signMessageTx: Hash | undefined;
  for (;;) {
    if (signal.aborted) return err({ kind: 'stopped' });
    const answer = held.answer;
    if (answer.kind === 'failed') held.answer = { kind: 'checked' };
    if (answer.kind === 'signed') {
      const accepted = await safe.isValidSignature(signable, answer.signed);
      if (signal.aborted) return err({ kind: 'stopped' });
      if (accepted.isOk()) {
        if (accepted.value) return ok(answer.signed);
        held.answer = { kind: 'checked' };
      }
    }
    const progress = await readMessageProgress(safe, signable);
    if (signal.aborted) return err({ kind: 'stopped' });

    if (progress.isErr()) {
      if (progress.error.kind === 'wrongSafe') {
        return err({ kind: 'wrong-safe' });
      }
      readFailed();
    } else {
      const p = progress.value;
      switch (p.kind) {
        case 'recorded':
          return ok('0x');
        case 'joined': {
          const accepted = await safe.isValidSignature(signable, p.signature);
          if (signal.aborted) return err({ kind: 'stopped' });
          if (accepted.isOk() && accepted.value) return ok(p.signature);
          recordSeen = true;
          if (accepted.isErr()) {
            readFailed();
          } else {
            unavailableTicks = 0;
            report(ownersWaiting(p.owners));
          }
          break;
        }
        case 'threshold-unjoined':
          unavailableTicks = 0;
          report(ownersWaiting(p.owners));
          break;
        case 'signing':
          if (p.signMessageTx !== undefined) {
            signMessageTx = p.signMessageTx;
          } else if (signMessageTx !== undefined) {
            // A rejection spends the proposal's nonce, which reads as replaced.
            const tx = await safe.getTxFromHash(signMessageTx);
            if (signal.aborted) return err({ kind: 'stopped' });
            if (tx.isOk() && tx.value.status === 'replaced') {
              return err({ kind: 'rejected' });
            }
          }
          unavailableTicks = 0;
          report(p.owners === undefined ? signInSafe : ownersWaiting(p.owners));
          break;
      }
    }

    // A wallet error ends a Safe wait only while this tick's read and every
    // earlier one showed no record: WalletConnect expires a request after
    // five minutes, and a dismissed modal may read as a rejection.
    if (answer.kind === 'failed') {
      if (!recordSeen) {
        if (isUserRejection(answer.error)) throw answer.error;
        console.error('safe wallet request failed:', answer.error);
        return err({ kind: 'wallet-stopped' });
      }
      console.warn('safe wallet request failed:', answer.error);
    }

    // A wallet answer that came during this tick skips the sleep.
    const next = held.answer;
    const isNew = next !== answer;
    if (isNew && (next.kind === 'signed' || next.kind === 'failed')) continue;
    const pollMs =
      Date.now() - started < SLOW_AFTER_MS ? SAFE_MSIG_POLL_MS : SLOW_POLL_MS;
    await sleepUnlessAborted(pollMs, signal, sleep);
  }
}

function ownersWaiting(owners: SafeOwnersProgress): SafeWaiting {
  const { received, required, url } = owners;
  return { kind: owners.source, received, required, url };
}

const noop = () => {};

interface Sleep {
  wake: () => void;
}

function sleepUnlessAborted(
  ms: number,
  signal: AbortSignal,
  sleep: Sleep
): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      sleep.wake = noop;
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
    sleep.wake = done;
  });
}
