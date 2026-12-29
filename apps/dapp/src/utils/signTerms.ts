import { err, ok, type Result } from 'neverthrow';
import type { Address, Hex } from 'viem';
import {
  lcAddress,
  readMessageProgress,
  readWalletKind,
  safeSignature,
  type SafeApi,
  type SafeApiError,
  type SafeService,
  type SafeSignable,
  type SafeWaiting,
} from 'utils/safe';
import type { PublicClient } from 'utils/viem/types';
import {
  buildSpiceBazaarTosMessage,
  getPendingTosTimestamp,
  isSpiceBazaarTosSignatureValid,
  setPendingTosTimestamp,
  storeTosSignature,
} from 'utils/spiceBazaarTos';

interface TermsContext {
  service: SafeService;
  publicClient: PublicClient;
  account: Address;
  /** Called with where a Safe's owners sign, and how many have so far. */
  onWaiting: (waiting: SafeWaiting) => void;
  signal: AbortSignal;
}

export type TermsOutcome =
  | { kind: 'signed' }
  /** The signal aborted, or there was nothing to resume. */
  | { kind: 'stopped' }
  | { kind: 'failed'; message: string };

const failed = (message: string): TermsOutcome => ({ kind: 'failed', message });

const SAFE_UNREACHABLE = "Can't reach Safe's service. Nothing was signed.";

const termsText = (account: Address, timestamp: string): SafeSignable => ({
  kind: 'text',
  text: buildSpiceBazaarTosMessage(account, timestamp),
});

/**
 * Asks the wallet to sign the terms, and stores the signature once it is
 * valid. A Safe's owners sign one message, kept until it's signed: a retry
 * picks up where they got to. Throws what the wallet threw.
 */
export async function signTerms(
  p: TermsContext & { signMessage: (message: string) => Promise<Hex> }
): Promise<TermsOutcome> {
  const { service, publicClient, account, signMessage, signal } = p;
  const wallet = await readWalletKind(service, publicClient, account);
  if (signal.aborted) return { kind: 'stopped' };
  if (wallet.isErr()) {
    return failed(
      wallet.error.kind === 'unidentifiedContract'
        ? SAFE_UNREACHABLE
        : "Can't read your wallet from the chain. Nothing was signed."
    );
  }
  if (wallet.value.kind === 'safe') {
    const pending = getPendingTosTimestamp(account);
    const timestamp = pending ?? new Date().toISOString();
    setPendingTosTimestamp(account, timestamp);
    if (pending !== undefined) {
      // Once Safe holds the message, its owners sign it there: don't ask the
      // wallet for it again.
      const started = await findStarted(wallet.value.safe, account, pending);
      if (signal.aborted) return { kind: 'stopped' };
      // Asking now could start a second message beside theirs.
      if (started.isErr()) return failed(SAFE_UNREACHABLE);
      if (started.value !== undefined) {
        return waitForOwners(
          { ...p, account: started.value },
          wallet.value.safe,
          timestamp
        );
      }
    }
    return waitForOwners(p, wallet.value.safe, timestamp, signMessage);
  }

  const timestamp = new Date().toISOString();
  const message = buildSpiceBazaarTosMessage(account, timestamp);
  const signature = await signMessage(message);
  // Checked and kept even if the terms closed meanwhile, so the wallet isn't
  // asked twice. A contract wallet's signature can only be checked on chain.
  const isPlain = isSpiceBazaarTosSignatureValid(account, timestamp, signature);
  const valid =
    isPlain ||
    (await publicClient.verifyMessage({
      address: account,
      message,
      signature,
    }));
  if (!valid) return failed('Signature does not match connected wallet');
  storeTosSignature(account, {
    signature,
    timestamp,
    isContractWallet: !isPlain,
  });
  return signal.aborted ? { kind: 'stopped' } : { kind: 'signed' };
}

/**
 * Carries on with the terms a Safe's owners started signing earlier. Stops at
 * once for any other wallet, or while no owner has signed.
 */
export async function resumeTerms(p: TermsContext): Promise<TermsOutcome> {
  const { service, publicClient, account, signal } = p;
  const timestamp = getPendingTosTimestamp(account);
  if (timestamp === undefined) return { kind: 'stopped' };
  const wallet = await readWalletKind(service, publicClient, account);
  if (wallet.isErr() || wallet.value.kind !== 'safe') {
    return { kind: 'stopped' };
  }
  const { safe } = wallet.value;
  const started = (await findStarted(safe, account, timestamp)).unwrapOr(
    undefined
  );
  if (started === undefined || signal.aborted) return { kind: 'stopped' };
  return waitForOwners({ ...p, account: started }, safe, timestamp);
}

// The address as the terms the owners started signing spell it, or undefined
// if they haven't. Earlier versions used the wallet's own spelling, which may
// be lower case, and it is part of the signed text.
async function findStarted(
  safe: SafeApi,
  account: Address,
  timestamp: string
): Promise<Result<Address | undefined, SafeApiError>> {
  let failure: SafeApiError | undefined;
  for (const spelled of [account, lcAddress(account)]) {
    const read = await readMessageProgress(safe, termsText(spelled, timestamp));
    if (read.isErr()) failure = read.error;
    else if (read.value.kind !== 'signing' || read.value.owners !== undefined) {
      return ok(spelled);
    }
  }
  return failure === undefined ? ok(undefined) : err(failure);
}

async function waitForOwners(
  { account, onWaiting, signal }: TermsContext,
  safe: SafeApi,
  timestamp: string,
  signMessage?: (message: string) => Promise<Hex>
): Promise<TermsOutcome> {
  const message = buildSpiceBazaarTosMessage(account, timestamp);
  const signature = await safeSignature(
    {
      wallet: { kind: 'safe', safe },
      request: signMessage
        ? { kind: 'send', request: () => signMessage(message) }
        : { kind: 'none' },
      signable: termsText(account, timestamp),
      onWaiting,
    },
    signal
  );
  if (signature.isErr()) {
    switch (signature.error.kind) {
      case 'stopped':
        return { kind: 'stopped' };
      case 'wrong-safe':
        return failed(
          'Safe answered for a different account. Nothing was signed.'
        );
      case 'wallet-stopped':
        return failed(
          'Your wallet stopped waiting. Try again to pick up anything your owners signed.'
        );
      case 'rejected':
        // the next try asks for a new message
        setPendingTosTimestamp(account, undefined);
        return failed("Your Safe's owners rejected the terms.");
    }
  }
  storeTosSignature(account, {
    signature: signature.value,
    timestamp,
    isContractWallet: true,
  });
  setPendingTosTimestamp(account, undefined);
  return { kind: 'signed' };
}
