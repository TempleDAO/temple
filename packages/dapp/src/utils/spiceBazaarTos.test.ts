import {
  generatePrivateKey,
  privateKeyToAccount,
  type PrivateKeyAccount,
} from 'viem/accounts';
import { describe, expect, it } from 'vitest';
import {
  buildSpiceBazaarTosMessage,
  isSpiceBazaarTosSignatureValid,
} from './spiceBazaarTos';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';

// A fixed answer from ethers 5.7 at TIMESTAMP.
const SIGNED = {
  address: '0x7cd14f6c87F31A8a759399A657DCFDFbC7Ccbc60',
  signature:
    '0x71ff43b31e691e22f42cae71bd6eec8682379e6d210be8818748c00d60d7a2fd34fca70df90f89896274cc7d1fad981421479fab2da7ed39b63d0cf1dc392ef11b',
};

const newWallet = () => privateKeyToAccount(generatePrivateKey());
const wallet = newWallet();
const sign = (
  signer: PrivateKeyAccount,
  address: string,
  timestamp = TIMESTAMP
) =>
  signer.signMessage({
    message: buildSpiceBazaarTosMessage(address, timestamp),
  });

describe('terms signed by an ordinary wallet', () => {
  it('accepts a stored signature', async () => {
    expect(
      await isSpiceBazaarTosSignatureValid(
        SIGNED.address,
        TIMESTAMP,
        SIGNED.signature
      )
    ).toBe(true);
  });

  it('accepts the wallet that signed, in either address casing', async () => {
    for (const address of [wallet.address, wallet.address.toLowerCase()]) {
      const signature = await sign(wallet, address);
      expect(
        await isSpiceBazaarTosSignatureValid(address, TIMESTAMP, signature)
      ).toBe(true);
    }
  });

  it('rejects another signer, another timestamp and a malformed signature', async () => {
    const other = newWallet();
    const valid = (timestamp: string, signature: string) =>
      isSpiceBazaarTosSignatureValid(wallet.address, timestamp, signature);

    expect(await valid(TIMESTAMP, await sign(other, wallet.address))).toBe(
      false
    );
    expect(
      await valid(
        '2026-01-02T00:00:00.000Z',
        await sign(wallet, wallet.address)
      )
    ).toBe(false);
    expect(await valid(TIMESTAMP, '0x')).toBe(false);
  });
});
