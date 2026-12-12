import { checkSignerBalance } from './check-signer-balance';
import { BigRational } from '@mountainpath9/big-rational';
import { KvPersistedValue } from '@/utils/kv';
import {
  TaskContext,
  TaskResult,
  taskSuccess,
  taskSuccessSilent,
} from '@mountainpath9/overlord-core';

export const taskIdPrefix = 'tlgdchecksignersethbalance-';

export interface Params {
  signersWithPrevBalance: Array<SignerWithPrevBalance>;
  chainId: number;
  lastRunTime: KvPersistedValue<Date>;
  minBalance: BigRational;
  checkPeriodMs: number;
  lastCheckTime: KvPersistedValue<Date>;
}

export interface SignerWithPrevBalance {
  signer: string;
  prevBalance: KvPersistedValue<BigRational>;
}

export async function checkSignersEthBalance(
  ctx: TaskContext,
  params: Params
): Promise<TaskResult> {
  const signers = params.signersWithPrevBalance;
  const results: TaskResult[] = [];
  for (let _signer of signers) {
    results.push(
      await checkSignerBalance(ctx, {
        signerId: _signer.signer,
        chainId: params.chainId,
        minBalance: params.minBalance,
        prevBalance: _signer.prevBalance,
      })
    );
  }

  // A run that posted is kept, so the post's dashboard link works; a silent run is deleted.
  return results.some((r) => r.kind === 'success')
    ? taskSuccess()
    : taskSuccessSilent();
}
