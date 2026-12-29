import { useState, createContext, useContext, PropsWithChildren } from 'react';
import { BigRational } from '@mountainpath9/big-rational';
import { Signer } from 'ethers';
import type { Amount } from 'utils/amount';
import { useWallet } from 'providers/WalletProvider';
import { useNotification } from 'providers/NotificationProvider';
import { NoWalletAddressError } from 'providers/errors';
import { asyncNoop } from 'utils/helpers';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import { getAppConfig } from 'constants/config';
import { StakingService, LockedEntry } from 'providers/types';
import { OGTemple__factory } from 'types/typechain';

const { contracts, tokens } = getAppConfig();
const { lockedOgTemple, templeStaking } = contracts;
const { ogTempleToken } = tokens;

const INITIAL_STATE: StakingService = {
  lockedEntries: [],
  unstake: asyncNoop,
  updateLockedEntries: asyncNoop,
  claimOgTemple: asyncNoop,
};

const StakingContext = createContext<StakingService>(INITIAL_STATE);

export const StakingProvider = (props: PropsWithChildren) => {
  const [lockedEntries, setLockedEntries] = useState<Array<LockedEntry>>(
    INITIAL_STATE.lockedEntries
  );

  const { wallet, signer } = useWallet();
  const { openNotification } = useNotification();

  const getLockedEntries = async (
    walletAddress: string,
    signerState: Signer
  ) => {
    if (!walletAddress) {
      throw new NoWalletAddressError();
    }
    if (!lockedOgTemple.address) return [];

    const lockedOgTempleContract = lockedOgTemple.contractFactory.connect(
      lockedOgTemple.address,
      signerState
    );

    const lockedNum = (
      await lockedOgTempleContract.numLocks(walletAddress)
    ).toNumber();
    const lockedEntriesPromises = [];
    for (let i = 0; i < lockedNum; i++) {
      lockedEntriesPromises.push(
        lockedOgTempleContract.locked(walletAddress, i)
      );
    }

    const lockedEntries = await Promise.all(lockedEntriesPromises);
    const lockedEntriesVals: Array<LockedEntry> = lockedEntries.map((entry) => {
      return {
        // chain timestamp is in second => we need milli
        lockedUntilTimestamp: entry.LockedUntilTimestamp.toNumber() * 1000,
        balanceOGTemple: ogTempleToken.brFromBi(
          entry.BalanceOGTemple.toBigInt()
        ),
      };
    });

    return lockedEntriesVals;
  };

  const updateLockedEntries = async () => {
    if (!wallet || !signer) {
      return;
    }
    const lockedEntries = await getLockedEntries(wallet, signer);
    setLockedEntries(lockedEntries);
  };

  const unstake = async (amount: Amount) => {
    if (wallet && signer) {
      const stakingContract = templeStaking.contractFactory.connect(
        templeStaking.address,
        signer
      );

      const OGTContract = new OGTemple__factory(signer).attach(
        ogTempleToken.address
      );

      try {
        const ogTempleBalance = ogTempleToken.brFromBi(
          (await OGTContract.balanceOf(wallet)).toBigInt()
        );
        // ensure user input is not greater than user balance. if greater use all user balance.
        const offering = BigRational.min(amount, ogTempleBalance);

        const unstakeTXN = await stakingContract.unstake(
          ogTempleToken.biFromBr(offering),
          {
            gasLimit: 300000,
          }
        );

        await unstakeTXN.wait();
        // Show feedback to user
        openNotification({
          title: 'Unstake successful',
          hash: unstakeTXN.hash,
        });
      } catch (e) {
        /* TODO: Set a notification transaction has failed */
        console.info(`error: ${JSON.stringify(e, null, 2)}`);
      }
    }
  };

  const claimOgTemple = async (lockedEntryIndex: number) => {
    if (wallet && signer) {
      const lockedOgTempleContract = lockedOgTemple.contractFactory.connect(
        lockedOgTemple.address,
        signer
      );

      const withdrawTXN = await lockedOgTempleContract.withdraw(
        lockedEntryIndex,
        {
          gasLimit: 100000,
        }
      );

      await withdrawTXN.wait();

      openNotification({
        title: `${TICKER_SYMBOL.OG_TEMPLE_TOKEN} claimed`,
        hash: withdrawTXN.hash,
      });
    }
  };

  return (
    <StakingContext.Provider
      value={{
        lockedEntries,
        unstake,
        updateLockedEntries,
        claimOgTemple,
      }}
    >
      {props.children}
    </StakingContext.Provider>
  );
};

export const useStaking = () => useContext(StakingContext);
