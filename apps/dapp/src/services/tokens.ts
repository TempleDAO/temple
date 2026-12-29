import { type Address, erc20Abi } from 'viem';
import type { ChainId } from 'constants/config/types';
import type { Amount } from 'utils/amount';
import type { Token } from 'utils/token';
import type { PublicClient } from 'utils/viem/types';

export interface TokensProviderApi {
  fetchBalance: (account: string, token: Token) => Promise<Amount>;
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
});
