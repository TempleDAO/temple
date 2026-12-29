import { type Address, erc20Abi, getAddress } from 'viem';
import type { ChainId, TokenConfig } from 'constants/config/types';
import { type Amount, fromUnits, toBaseUnits } from 'utils/amount';
import { type Send, sendCall, type Sender } from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface TokensProviderApi {
  fetchBalance: (
    account: string,
    token: Pick<TokenConfig, 'chainId' | 'address' | 'decimals'>
  ) => Promise<Amount>;
  fetchAllowance: (
    owner: string,
    spender: string,
    token: Pick<TokenConfig, 'chainId' | 'address' | 'decimals'>
  ) => Promise<Amount>;
}

export const createTokensProviderApi = (
  getClient: (chainId: ChainId) => PublicClient
): TokensProviderApi => ({
  fetchBalance: async (account, { chainId, address, decimals }) =>
    fromUnits(
      await getClient(chainId).readContract({
        address: address as Address,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account as Address],
      }),
      decimals
    ),
  fetchAllowance: async (owner, spender, { chainId, address, decimals }) =>
    fromUnits(
      await getClient(chainId).readContract({
        address: address as Address,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [owner as Address, spender as Address],
      }),
      decimals
    ),
});

export interface TokensSignerApi {
  approve: Send<{
    token: string;
    spender: string;
    amount: Amount;
    decimals: number;
  }>;
}

export const createTokensSignerApi = (sender: Sender): TokensSignerApi => ({
  approve: ({ token, spender, amount, decimals }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: getAddress(token),
        abi: erc20Abi,
        functionName: 'approve',
        args: [getAddress(spender), toBaseUnits(amount, decimals)],
      },
      onSafeWait
    ),
});
