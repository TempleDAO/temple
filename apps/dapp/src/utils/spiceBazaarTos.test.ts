import { ethers } from 'ethers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSpiceBazaarTosMessage,
  checkSafeTosSignature,
  getSafeThreshold,
  isSpiceBazaarTosSignatureValid,
  isSpiceBazaarTosSignatureValidAsync,
} from './spiceBazaarTos';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';
const SAFE = '0x1111111111111111111111111111111111111111';
const SAFE_SIGNATURE = '0xabcd';
const MAGIC_VALUE = '0x1626ba7e';

// Fixed answers from ethers 5.7 at TIMESTAMP. The Safe hash and URL are for
// SAFE on mainnet.
const SAFE_TERMS_HASH =
  '0x611e80c2d58e0dee7c421700c05fe4a462eecd6fb823f4d777ac971734282fdc';
const SAFE_MESSAGE_URL =
  'https://api.safe.global/tx-service/eth/api/v1/messages/0xd909dd261ba74e8b98dddfad3fb790708271d93119de45a7960e352f4caa9533/';
const SIGNED = {
  address: '0x7cd14f6c87F31A8a759399A657DCFDFbC7Ccbc60',
  signature:
    '0x71ff43b31e691e22f42cae71bd6eec8682379e6d210be8818748c00d60d7a2fd34fca70df90f89896274cc7d1fad981421479fab2da7ed39b63d0cf1dc392ef11b',
};

const wallet = ethers.Wallet.createRandom();
const sign = (signer: ethers.Wallet, address: string, timestamp = TIMESTAMP) =>
  signer.signMessage(buildSpiceBazaarTosMessage(address, timestamp));

const eip1271 = new ethers.utils.Interface([
  'function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)',
  'function getThreshold() view returns (uint256)',
]);

/**
 * Mainnet with one Safe, threshold 2. It accepts only SAFE_TERMS_HASH with a
 * signature in `answers`, and reverts otherwise. Other addresses have no code.
 */
class ScriptedSafeChain extends ethers.providers.StaticJsonRpcProvider {
  constructor(readonly answers: Record<string, string> = {}) {
    super('http://unused.invalid', 1);
  }

  async getCode(address: string | Promise<string>) {
    return (await address).toLowerCase() === SAFE ? '0x01' : '0x';
  }

  async call(
    tx: ethers.utils.Deferrable<ethers.providers.TransactionRequest>
  ): Promise<string> {
    if ((await tx.to)?.toLowerCase() !== SAFE) return '0x';
    const data = ethers.utils.hexlify((await tx.data) ?? '0x');
    const { name, args } = eip1271.parseTransaction({ data });
    if (name === 'getThreshold')
      return eip1271.encodeFunctionResult('getThreshold', [2]);
    const answer = this.answers[args.signature];
    if (args.hash !== SAFE_TERMS_HASH || !answer)
      throw new Error('execution reverted');
    return eip1271.encodeFunctionResult('isValidSignature', [answer]);
  }
}

const scriptedSafeService = (status: number, body: unknown = {}) =>
  vi.stubGlobal('fetch', async (url: string) =>
    url === SAFE_MESSAGE_URL
      ? Response.json(body, { status })
      : Response.json({}, { status: 400 })
  );

afterEach(() => vi.unstubAllGlobals());

describe('terms signed by an ordinary wallet', () => {
  it('accepts a stored signature', () => {
    expect(
      isSpiceBazaarTosSignatureValid(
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
        isSpiceBazaarTosSignatureValid(address, TIMESTAMP, signature)
      ).toBe(true);
    }
  });

  it('rejects another signer, another timestamp and a malformed signature', async () => {
    const other = ethers.Wallet.createRandom();
    const valid = (timestamp: string, signature: string) =>
      isSpiceBazaarTosSignatureValid(wallet.address, timestamp, signature);

    expect(valid(TIMESTAMP, await sign(other, wallet.address))).toBe(false);
    expect(
      valid('2026-01-02T00:00:00.000Z', await sign(wallet, wallet.address))
    ).toBe(false);
    expect(valid(TIMESTAMP, '0x')).toBe(false);
  });

  it('tells a failed ordinary signature apart from a contract wallet', async () => {
    const chain = new ScriptedSafeChain({
      [SAFE_SIGNATURE]: MAGIC_VALUE,
      '0x1234': '0xffffffff',
    });
    const check = (address: string, signature: string) =>
      isSpiceBazaarTosSignatureValidAsync(address, TIMESTAMP, signature, chain);

    expect(await check(SIGNED.address, SIGNED.signature)).toEqual({
      isValid: true,
      isContractWallet: false,
    });
    expect(await check(wallet.address, SAFE_SIGNATURE)).toEqual({
      isValid: false,
      isContractWallet: false,
    });
    expect(await check(SAFE, SAFE_SIGNATURE)).toEqual({
      isValid: true,
      isContractWallet: true,
    });
    for (const refused of ['0x1234', '0x5678']) {
      expect(await check(SAFE, refused)).toEqual({
        isValid: false,
        isContractWallet: true,
      });
    }
  });
});

describe('getSafeThreshold', () => {
  it('reads a Safe, and is undefined for an ordinary wallet', async () => {
    const chain = new ScriptedSafeChain();
    expect(await getSafeThreshold(SAFE, chain)).toBe(2);
    expect(await getSafeThreshold(wallet.address, chain)).toBeUndefined();
  });

  it('is undefined for another contract, and throws when a read fails', async () => {
    const chain = new ScriptedSafeChain();
    const failWith = (message: string) =>
      vi.spyOn(chain, 'call').mockRejectedValue(
        Object.assign(new Error(message), {
          code: 'CALL_EXCEPTION',
          error: { message },
        })
      );
    failWith('execution reverted');
    expect(await getSafeThreshold(SAFE, chain)).toBeUndefined();
    failWith('timeout');
    await expect(getSafeThreshold(SAFE, chain)).rejects.toThrow('timeout');
    vi.spyOn(chain, 'getCode').mockRejectedValue(new Error('offline'));
    await expect(getSafeThreshold(SAFE, chain)).rejects.toThrow('offline');
  });
});

describe('terms signed by a Safe', () => {
  const check = (accepted?: string) =>
    checkSafeTosSignature(
      SAFE,
      TIMESTAMP,
      2,
      new ScriptedSafeChain(accepted ? { [accepted]: MAGIC_VALUE } : {})
    );
  const message = (confirmations: number, safe = SAFE) => ({
    safe,
    confirmations: Array(confirmations).fill({}),
    preparedSignature: SAFE_SIGNATURE,
  });

  it('accepts a message signed on chain without asking the Safe service', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('should not be called');
    });
    expect(await check('0x')).toEqual({ signature: '0x', signed: 2 });
  });

  it('counts the owners so far, from none proposed to one short', async () => {
    scriptedSafeService(404);
    expect(await check(SAFE_SIGNATURE)).toEqual({ signed: 0 });
    scriptedSafeService(200, message(1));
    expect(await check(SAFE_SIGNATURE)).toEqual({ signed: 1 });
  });

  it('returns the signature once enough owners sign and the Safe accepts it', async () => {
    scriptedSafeService(200, message(2));
    expect(await check(SAFE_SIGNATURE)).toEqual({
      signature: SAFE_SIGNATURE,
      signed: 2,
    });
  });

  it('withholds a signature the Safe itself does not accept', async () => {
    scriptedSafeService(200, message(2));
    expect(await check()).toEqual({ signed: 2 });
  });

  it('gives no answer when the service fails or answers for another Safe', async () => {
    scriptedSafeService(500, message(2));
    expect(await check(SAFE_SIGNATURE)).toBeUndefined();
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await check(SAFE_SIGNATURE)).toBeUndefined();
    scriptedSafeService(200, message(2, wallet.address));
    expect(await check(SAFE_SIGNATURE)).toBeUndefined();
  });
});
