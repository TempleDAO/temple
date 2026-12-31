import { createWalletClient, custom } from 'viem';
import { describe, expect, it } from 'vitest';
import { isUserRejection, txErrorMessage } from './errors';

// What viem throws when the wallet answers a transaction with this error. It
// wraps the wallet's own error in another.
const walletError = async (code: number, message: string) => {
  const wallet = createWalletClient({
    account: '0x00000000000000000000000000000000000000aa',
    transport: custom(
      {
        request: async () => {
          throw Object.assign(new Error(message), { code });
        },
      },
      { retryCount: 0 }
    ),
  });
  try {
    await wallet.sendTransaction({ chain: null });
  } catch (e) {
    return e;
  }
  throw new Error('Expected a failure');
};

describe("a wallet's error", () => {
  it('recognises a request the user rejected', async () => {
    const e = await walletError(4001, 'User denied');
    expect(isUserRejection(e)).toBe(true);
    expect(txErrorMessage(e)).toBe('Request rejected in your wallet.');
  });

  it("gives viem's short text for any other failure", async () => {
    const e = await walletError(-32603, 'Something broke');
    expect(isUserRejection(e)).toBe(false);
    // the full message also dumps the request
    expect(txErrorMessage(e)).toBe('An internal error was received.');
  });

  it.each([
    // MetaMask's texts, then those of Ledger's own library
    [-32603, 'Ledger: Device is locked'],
    [-32603, 'Device locked'],
    [-32000, 'Ledger device: Locked device (0x5515)'],
    [-32000, 'Ledger device: UNKNOWN_ERROR (0x6b0c)'],
  ])('says to unlock the device for %i "%s"', async (code, message) => {
    expect(txErrorMessage(await walletError(code, message))).toBe(
      'Your hardware wallet is locked. Unlock it and try again.'
    );
  });
});
