/**
 * Ends an exhaustive switch. Kept in its own import-free module so pure
 * code can use it without pulling in Discord or viem clients.
 */
export function assertNever(x: never): never {
  throw new Error('Unexpected object: ' + x);
}
