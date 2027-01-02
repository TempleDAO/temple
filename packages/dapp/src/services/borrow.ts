import { BigRational } from '@mountainpath9/big-rational';
import type { Address, TransactionReceipt } from 'viem';
import { templeCircuitBreakerAllUsersPerPeriodAbi } from '@temple/contracts/abis/TempleCircuitBreakerAllUsersPerPeriod';
import { templeLineOfCreditAbi } from '@temple/contracts/abis/TempleLineOfCredit';
import { treasuryReservesVaultAbi } from '@temple/contracts/abis/TreasuryReservesVault';
import type { AppConfig, ChainId } from 'constants/config/types';
import { type Amount, brFromWei } from 'utils/amount';
import { baseUnits, type Token } from 'utils/token';
import {
  type OnSafeWait,
  type Send,
  sendCall,
  type Sender,
} from 'utils/viem/send';
import type { PublicClient } from 'utils/viem/types';

export interface BorrowProviderApi {
  /** An account's TEMPLE collateral and DAI debt. */
  fetchPosition: (account: string) => Promise<{
    collateral: Amount;
    currentDebt: Amount;
    maxBorrow: Amount;
    loanToValueRatio: Amount;
  }>;
  fetchTerms: () => Promise<{
    // a yearly rate, as a ratio
    interestRate: Amount;
    liquidationLtv: Amount;
    debtCeiling: Amount;
    totalDebt: Amount;
    // DAI that all users together can still borrow today
    availableToBorrow: Amount;
    // TEMPLE that all users together can still withdraw today
    availableToWithdraw: Amount;
  }>;
}

export const createBorrowProviderApi = (
  { contracts, strategies, tokens }: AppConfig,
  getClient: (chainId: ChainId) => PublicClient
): BorrowProviderApi => {
  const { chainId } = contracts.tlc;
  const { daiToken, templeToken } = tokens;
  const tlc = {
    address: contracts.tlc.address as Address,
    abi: templeLineOfCreditAbi,
  } as const;
  const trv = {
    address: contracts.trv.address as Address,
    abi: treasuryReservesVaultAbi,
  } as const;
  const dai = daiToken.address as Address;
  const strategy = strategies.tlcStrategy as Address;

  // What a circuit breaker still lets through in its current period.
  const fetchRemaining = async (address: string, token: Token) => {
    const client = getClient(chainId);
    const breaker = {
      address: address as Address,
      abi: templeCircuitBreakerAllUsersPerPeriodAbi,
    } as const;
    const [cap, used] = await Promise.all([
      client.readContract({ ...breaker, functionName: 'cap' }),
      client.readContract({ ...breaker, functionName: 'currentUtilisation' }),
    ]);
    return token.brFromBi(cap - used);
  };

  return {
    async fetchPosition(account) {
      const position = await getClient(chainId).readContract({
        ...tlc,
        functionName: 'accountPosition',
        args: [account as Address],
      });
      return {
        collateral: templeToken.brFromBi(position.collateral),
        currentDebt: daiToken.brFromBi(position.currentDebt),
        maxBorrow: daiToken.brFromBi(position.maxBorrow),
        loanToValueRatio: brFromWei(position.loanToValueRatio),
      };
    },

    async fetchTerms() {
      const client = getClient(chainId);
      const [debt, ceiling, cash, underCeiling, details, daiLeft, templeLeft] =
        await Promise.all([
          client.readContract({ ...tlc, functionName: 'totalDebtPosition' }),
          client.readContract({
            ...trv,
            functionName: 'strategyDebtCeiling',
            args: [strategy, dai],
          }),
          client.readContract({
            ...trv,
            functionName: 'totalAvailable',
            args: [dai],
          }),
          client.readContract({
            ...trv,
            functionName: 'availableForStrategyToBorrow',
            args: [strategy, dai],
          }),
          client.readContract({ ...tlc, functionName: 'debtTokenDetails' }),
          fetchRemaining(contracts.daiCircuitBreaker.address, daiToken),
          fetchRemaining(contracts.templeCircuitBreaker.address, templeToken),
        ]);
      const [terms, state] = details;
      return {
        interestRate: brFromWei(state.interestRate),
        liquidationLtv: brFromWei(terms.maxLtvRatio),
        debtCeiling: daiToken.brFromBi(ceiling),
        totalDebt: daiToken.brFromBi(debt.totalDebt),
        // the least of the treasury's cash, the line of credit's own ceiling
        // and the daily limit
        availableToBorrow: BigRational.min(
          BigRational.min(
            daiToken.brFromBi(cash),
            daiToken.brFromBi(underCeiling)
          ),
          daiLeft
        ),
        availableToWithdraw: templeLeft,
      };
    },
  };
};

// The line of credit calls the treasury and the circuit breakers, whose errors
// come back through it.
const borrowAbi = [
  ...templeLineOfCreditAbi,
  ...treasuryReservesVaultAbi.filter((f) => f.type === 'error'),
  ...templeCircuitBreakerAllUsersPerPeriodAbi.filter((f) => f.type === 'error'),
] as const;

export interface BorrowSignerApi {
  supply: Send<{ amount: Amount }>;
  withdraw: Send<{ amount: Amount }>;
  borrow: Send<{ amount: Amount }>;
  repay: Send<{ amount: Amount }>;
  /** Repays the whole debt, with the interest up to that block. */
  repayAll: (onSafeWait: OnSafeWait) => Promise<TransactionReceipt>;
}

export const createBorrowSignerApi = (
  { contracts, tokens }: AppConfig,
  sender: Sender
): BorrowSignerApi => {
  const { account } = sender.walletClient;
  const { daiToken, templeToken } = tokens;
  const tlc = {
    address: contracts.tlc.address as Address,
    abi: borrowAbi,
  } as const;

  return {
    supply: ({ amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...tlc,
          functionName: 'addCollateral',
          args: [baseUnits(templeToken, amount), account.address],
        },
        onSafeWait
      ),
    withdraw: ({ amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...tlc,
          functionName: 'removeCollateral',
          args: [baseUnits(templeToken, amount), account.address],
        },
        onSafeWait
      ),
    borrow: ({ amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...tlc,
          functionName: 'borrow',
          args: [baseUnits(daiToken, amount), account.address],
        },
        onSafeWait
      ),
    repay: ({ amount }, onSafeWait) =>
      sendCall(
        sender,
        {
          ...tlc,
          functionName: 'repay',
          args: [baseUnits(daiToken, amount), account.address],
        },
        onSafeWait
      ),
    repayAll: (onSafeWait) =>
      sendCall(
        sender,
        { ...tlc, functionName: 'repayAll', args: [account.address] },
        onSafeWait
      ),
  };
};
