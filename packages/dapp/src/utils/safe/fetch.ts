export type FetchFn = typeof fetch;

/** An answer from Safe's service that wasn't a success. */
export class FetchError extends Error {
  constructor(
    readonly httpStatus: number,
    message: string
  ) {
    super(message);
  }
}

// The global fetch, looked up on each call, so a test can replace it.
export const globalFetch: FetchFn = (input, init) => fetch(input, init);

// fetch has no timeout of its own: a socket that connects but never answers
// would hang, and no retry would run.
const FETCH_TIMEOUT_MS = 10_000;

export function withTimeout(
  fetchFn: FetchFn
): (url: string) => Promise<Response> {
  return (url) =>
    fetchFn(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
}

export function truncated(body: string): string {
  return body.length > 300 ? body.slice(0, 300) + '…' : body;
}
