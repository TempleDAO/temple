import { createPublicClient, custom, numberToHex } from 'viem';
import { mainnet } from 'viem/chains';
import { expect, it } from 'vitest';
import { getAppConfig } from 'constants/config';
import { newToken } from 'utils/token';
import { ProviderApiImpl } from './ProviderApi';

const ACCOUNT = '0x00000000000000000000000000000000000000AA';
const usdc = newToken({
  chainId: 1,
  name: 'USDC',
  symbol: 'USDC',
  address: '0x00000000000000000000000000000000000000bb',
  decimals: 6,
});

it("reads a balance with the token's decimals, on its own chain", async () => {
  const asked: unknown[] = [];
  const papi = new ProviderApiImpl(getAppConfig(), (chainId) =>
    createPublicClient({
      chain: mainnet,
      transport: custom({
        request: async ({ method, params }) => {
          asked.push([chainId, method, params[0]]);
          return numberToHex(1_234_567n, { size: 32 });
        },
      }),
    })
  );
  const balance = await papi.tokens.fetchBalance(ACCOUNT, usdc);
  expect(balance.toDecimalString(6)).toBe('1.234567');
  expect(asked).toEqual([
    [
      1,
      'eth_call',
      // balanceOf(ACCOUNT)
      {
        to: usdc.address,
        data: `0x70a08231${ACCOUNT.slice(2).toLowerCase().padStart(64, '0')}`,
      },
    ],
  ]);
});
