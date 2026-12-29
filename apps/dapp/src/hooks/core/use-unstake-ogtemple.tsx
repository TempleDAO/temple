import { OGTemple__factory } from 'types/typechain';

import useRequestState from 'hooks/use-request-state';
import { useWallet } from 'providers/WalletProvider';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import { useStaking } from 'providers/StakingProvider';
import type { Amount } from 'utils/amount';
import { getAppConfig } from 'constants/config';

const { contracts, tokens } = getAppConfig();
const { templeStaking } = contracts;

export const useUnstakeOGTemple = (onSuccess: () => Promise<void>) => {
  const { wallet, signer, ensureAllowance } = useWallet();
  const { unstake } = useStaking();

  const unstakeRequest = async (amount: Amount) => {
    if (!wallet || !signer) {
      console.error(
        'Missing wallet or signer when trying to unstake OGTemple.'
      );
      return;
    }

    const stakingContract = templeStaking.contractFactory.connect(
      templeStaking.address,
      signer
    );
    const ogTempleAddress = await stakingContract.OG_TEMPLE();
    const ogTempleToken = new OGTemple__factory(signer).attach(ogTempleAddress);

    await ensureAllowance(
      TICKER_SYMBOL.OG_TEMPLE_TOKEN,
      ogTempleToken,
      templeStaking.address,
      tokens.ogTempleToken.biFromBr(amount)
    );

    await unstake(amount);

    // the button stays disabled until the new balance is in
    await onSuccess();
  };

  return useRequestState(unstakeRequest);
};
