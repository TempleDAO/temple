import { type Address, erc20Abi, getAddress } from 'viem';
import type { ChainId } from 'constants/config/types';
import type { Amount } from 'utils/amount';
import { baseUnits, type Token } from 'utils/token';
import { type Send, sendCall, type Sender } from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface TokensProviderApi {
  fetchBalance: (account: string, token: Token) => Promise<Amount>;
  fetchAllowance: (
    owner: string,
    spender: string,
    token: Token
  ) => Promise<Amount>;
}

export const createTokensProviderApi = (
  getClient: (chainId: ChainId) => PublicClient
): TokensProviderApi => ({
  fetchBalance: async (account, token) =>
    token.brFromBi(
      await getClient(token.chainId).readContract({
        address: token.address as Address,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account as Address],
      })
    ),
  fetchAllowance: async (owner, spender, token) =>
    token.brFromBi(
      await getClient(token.chainId).readContract({
        address: token.address as Address,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [owner as Address, spender as Address],
      })
    ),
});

export interface TokensSignerApi {
  approve: Send<{
    token: Token;
    spender: string;
    amount: Amount;
  }>;
  /** Sets the allowance to zero. */
  revokeApproval: Send<{ token: Token; spender: string }>;
}

export const createTokensSignerApi = (sender: Sender): TokensSignerApi => ({
  approve: ({ token, spender, amount }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: getAddress(token.address),
        abi: erc20Abi,
        functionName: 'approve',
        args: [getAddress(spender), baseUnits(token, amount)],
      },
      onSafeWait
    ),
  revokeApproval: ({ token, spender }, onSafeWait) =>
    sendCall(
      sender,
      {
        address: getAddress(token.address),
        abi: erc20Abi,
        functionName: 'approve',
        args: [getAddress(spender), 0n],
      },
      onSafeWait
    ),
});
