import { type Address, erc20Abi } from 'viem';
import type { ChainId, TokenConfig } from 'constants/config/types';
import { type Amount, fromUnits } from 'utils/amount';
import type { PublicClient } from 'utils/viem/types';

export interface TokensProviderApi {
  fetchBalance: (
    account: string,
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
});
