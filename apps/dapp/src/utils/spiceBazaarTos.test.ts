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

const wallet = ethers.Wallet.createRandom();
const sign = (signer: ethers.Wallet, address: string, timestamp = TIMESTAMP) =>
  signer.signMessage(buildSpiceBazaarTosMessage(address, timestamp));

const eip1271 = new ethers.utils.Interface([
  'function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)',
  'function getThreshold() view returns (uint256)',
]);

/** Mainnet with one 2-owner Safe, which accepts only `accepted` signatures. */
class SafeChain extends ethers.providers.StaticJsonRpcProvider {
  constructor(readonly accepted: string[]) {
    super('http://unused.invalid', 1);
  }

  async send(method: string, params: any[]): Promise<any> {
    if (method === 'eth_chainId') return '0x1';
    if (method === 'eth_getCode')
      return params[0].toLowerCase() === SAFE ? '0x01' : '0x';
    if (method === 'eth_call') {
      const call = eip1271.parseTransaction({ data: params[0].data });
      if (call.name === 'getThreshold')
        return eip1271.encodeFunctionResult('getThreshold', [2]);
      const expected = ethers.utils.hashMessage(
        buildSpiceBazaarTosMessage(SAFE, TIMESTAMP)
      );
      const ok =
        call.args.hash === expected &&
        this.accepted.includes(call.args.signature);
      return eip1271.encodeFunctionResult('isValidSignature', [
        ok ? MAGIC_VALUE : '0xffffffff',
      ]);
    }
    throw new Error(`unexpected ${method}`);
  }
}

const safeServiceAnswers = (status: number, body: unknown = {}) =>
  vi.stubGlobal('fetch', async () => Response.json(body, { status }));

afterEach(() => vi.unstubAllGlobals());

describe('terms signed by an ordinary wallet', () => {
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
    const chain = new SafeChain([SAFE_SIGNATURE]);
    const check = (address: string, signature: string) =>
      isSpiceBazaarTosSignatureValidAsync(address, TIMESTAMP, signature, chain);

    expect(await check(wallet.address, SAFE_SIGNATURE)).toEqual({
      isValid: false,
      isContractWallet: false,
    });
    expect(await check(SAFE, SAFE_SIGNATURE)).toEqual({
      isValid: true,
      isContractWallet: true,
    });
    expect(await check(SAFE, '0x1234')).toEqual({
      isValid: false,
      isContractWallet: true,
    });
  });
});

describe('getSafeThreshold', () => {
  it('reads a Safe, and is undefined for an ordinary wallet', async () => {
    const chain = new SafeChain([]);
    expect(await getSafeThreshold(SAFE, chain)).toBe(2);
    expect(await getSafeThreshold(wallet.address, chain)).toBeUndefined();
  });
});

describe('terms signed by a Safe', () => {
  const check = (accepted: string[]) =>
    checkSafeTosSignature(SAFE, TIMESTAMP, 2, new SafeChain(accepted));
  const message = (confirmations: number, safe = SAFE) => ({
    safe,
    confirmations: Array(confirmations).fill({}),
    preparedSignature: SAFE_SIGNATURE,
  });

  it('accepts a message signed on chain without asking the Safe service', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('should not be called');
    });
    expect(await check(['0x'])).toEqual({ signature: '0x', signed: 2 });
  });

  it('counts the owners so far, from none proposed to one short', async () => {
    safeServiceAnswers(404);
    expect(await check([SAFE_SIGNATURE])).toEqual({ signed: 0 });
    safeServiceAnswers(200, message(1));
    expect(await check([SAFE_SIGNATURE])).toEqual({ signed: 1 });
  });

  it('returns the signature once enough owners sign and the Safe accepts it', async () => {
    safeServiceAnswers(200, message(2));
    expect(await check([SAFE_SIGNATURE])).toEqual({
      signature: SAFE_SIGNATURE,
      signed: 2,
    });
  });

  it('withholds a signature the Safe itself does not accept', async () => {
    safeServiceAnswers(200, message(2));
    expect(await check([])).toEqual({ signed: 2 });
  });

  it('gives no answer when the service fails or answers for another Safe', async () => {
    safeServiceAnswers(500);
    expect(await check([SAFE_SIGNATURE])).toBeUndefined();
    safeServiceAnswers(200, message(2, wallet.address));
    expect(await check([SAFE_SIGNATURE])).toBeUndefined();
  });
});
