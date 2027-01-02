import { expect, test } from 'vitest';
import { encodeErrorResult, Hex } from 'viem';
import { commonEventsAndErrorsAbi } from '@temple/contracts/abis/CommonEventsAndErrors';
import { iFixedPriceAuctionAbi } from '@temple/contracts/abis/IFixedPriceAuction';
import { decodeExcludeRevert } from './task';

const ALICE = '0x00000000000000000000000000000000000000A1';

test.each([
  [
    'an Auction error',
    encodeErrorResult({
      abi: iFixedPriceAuctionAbi,
      errorName: 'AccountNotFlagged',
      args: [ALICE],
    }),
    'AccountNotFlagged',
  ],
  [
    'a CommonEventsAndErrors error, which the interface ABI leaves out',
    encodeErrorResult({
      abi: commonEventsAndErrorsAbi,
      errorName: 'ExpectedNonZero',
    }),
    'ExpectedNonZero',
  ],
  ['unknown revert data, kept raw', '0xdeadbeef' as Hex, '0xdeadbeef'],
])('decodes %s', (_, data, error) => {
  expect(decodeExcludeRevert(data).revert).toBe(error);
});
