import { useState, createContext, useContext, PropsWithChildren } from 'react';
import { BigNumber, Signer } from 'ethers';
import { useWallet } from 'providers/WalletProvider';
import { useNotification } from 'providers/NotificationProvider';
import { NoWalletAddressError } from 'providers/errors';
import { asyncNoop } from 'utils/helpers';
import { TICKER_SYMBOL } from 'enums/ticker-symbol';
import env from 'constants/env';
import { StakingService, LockedEntry } from 'providers/types';
import {
  OGTemple__factory,
  TempleStaking__factory,
  LockedOGTemple__factory,
} from 'types/typechain';

const INITIAL_STATE: StakingService = {
  lockedEntries: [],
  unstake: asyncNoop,
  updateLockedEntries: asyncNoop,
  claimOgTemple: asyncNoop,
};

const StakingContext = createContext<StakingService>(INITIAL_STATE);

// eslint-disable-next-line @typescript-eslint/ban-types
export const StakingProvider = (props: PropsWithChildren<{}>) => {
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
    if (!env.contracts.lockedOgTemple) return [];

    const ogLockedTemple = new LockedOGTemple__factory(signerState).attach(
      env.contracts.lockedOgTemple
    );

    const lockedNum = (await ogLockedTemple.numLocks(walletAddress)).toNumber();
    const lockedEntriesPromises = [];
    for (let i = 0; i < lockedNum; i++) {
      lockedEntriesPromises.push(ogLockedTemple.locked(walletAddress, i));
    }

    const lockedEntries = await Promise.all(lockedEntriesPromises);
    const lockedEntriesVals: Array<LockedEntry> = lockedEntries.map((entry) => {
      return {
        // chain timestamp is in second => we need milli
        lockedUntilTimestamp: entry.LockedUntilTimestamp.toNumber() * 1000,
        balanceOGTemple: entry.BalanceOGTemple,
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

  const unstake = async (amount: BigNumber) => {
    if (wallet && signer) {
      const TEMPLE_STAKING = new TempleStaking__factory(signer).attach(
        env.contracts.templeStaking
      );

      const OGTContract = new OGTemple__factory(signer).attach(
        env.contracts.ogTemple
      );

      try {
        const ogTempleBalance: BigNumber = await OGTContract.balanceOf(wallet);
        // ensure user input is not greater than user balance. if greater use all user balance.
        const offering = amount.lte(ogTempleBalance) ? amount : ogTempleBalance;

        const unstakeTXN = await TEMPLE_STAKING.unstake(offering, {
          gasLimit: Number(env.gas?.unstakeBase || 300000),
        });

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
      const lockedOGTempleContract = new LockedOGTemple__factory(signer).attach(
        env.contracts.lockedOgTemple
      );

      const withdrawTXN = await lockedOGTempleContract.withdraw(
        lockedEntryIndex,
        {
          gasLimit: env.gas?.claimOgTemple || 100000,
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
