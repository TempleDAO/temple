// WalletConnect can leave eth_sendTransaction pending even after the owners
// execute the approval. Only an allowance read can advance this step.
export async function waitForSafeApproval(
  request: () => Promise<unknown>,
  approved: () => Promise<boolean>,
  signal: AbortSignal,
  pollMs = 5000
): Promise<void> {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (error?: unknown) => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => finish(signal.reason);
    const poll = async () => {
      if (stopped) return;
      try {
        if (await approved()) return finish();
      } catch {
        // A temporary RPC outage must never advance the deposit.
      }
      if (!stopped) timer = setTimeout(poll, pollMs);
    };
    signal.addEventListener('abort', cancel, { once: true });
    // A rejection ends the wait. An ambiguous transport error can happen
    // after submission, so check the allowance before surfacing it.
    request().catch(async (err) => {
      if (stopped) return;
      if (err?.code !== 4001 && err?.code !== 'ACTION_REJECTED') {
        try {
          if (await approved()) return finish();
        } catch {
          // Preserve the original wallet error.
        }
      }
      finish(err || new Error('Approval failed'));
    });
    timer = setTimeout(poll, pollMs);
  });
}
