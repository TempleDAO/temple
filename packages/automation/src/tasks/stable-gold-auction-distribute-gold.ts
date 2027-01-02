import { BigRational } from '@mountainpath9/big-rational';
import { KvPersistedValue } from '@/utils/kv';
import {
  TaskContext,
  TaskResult,
  taskSuccess,
  taskSuccessSilent,
} from '@mountainpath9/overlord-core';
import {
  createTransactionManager,
  getPublicClient,
  getWalletClient,
} from '@mountainpath9/overlord-viem';
import { chainFromId, getMainnetSubmissionParams } from '@/config';
import { postDefconNotification } from '@/utils/discord';
import { etherscanTransactionUrl } from '@/utils/etherscan';
import { getMsSinceLastDistribution } from '@/utils/distribute';
import { Address, encodeFunctionData, getContract } from 'viem';
import { iTempleGoldAbi } from '@temple/contracts/abis/ITempleGold';

export const taskIdPrefix = 'tlgddaigoldauction-distribute-gold-a-';

export interface Params {
  signerId: string;
  chainId: number;
  contracts: { auction: Address; templeGold: Address; staking: Address };
  lastRunTime: KvPersistedValue<Date>;
  maxGasPrice: BigRational;
  checkPeriodMs: number;
  lastCheckTime: KvPersistedValue<Date>;
}

export async function distributeGold(
  ctx: TaskContext,
  params: Params
): Promise<TaskResult> {
  const chain = chainFromId(params.chainId);
  const pclient = await getPublicClient(ctx, chain);
  const wclient = await getWalletClient(ctx, chain, params.signerId);
  const transactionManager = await createTransactionManager(ctx, wclient, {
    ...(await getMainnetSubmissionParams(ctx)),
  });

  const templeGold = getContract({
    address: params.contracts.templeGold,
    abi: iTempleGoldAbi,
    client: pclient,
  });

  // check last distribution
  const now = new Date();
  const ms = await getMsSinceLastDistribution(params.lastRunTime, now);
  if (ms && ms < params.checkPeriodMs) {
    ctx.logger.info(`skipping as checked recently`);
    return taskSuccessSilent();
  }

  const estimate = await pclient.estimateFeesPerGas();
  const gasPrice = BigRational.fromBigIntWithDecimals(
    estimate.maxFeePerGas || 0n,
    9n
  );
  if (gasPrice.gt(params.maxGasPrice)) {
    ctx.logger.info(
      `skipping due to high gas price (${gasPrice.toDecimalString(5)} > ${params.maxGasPrice.toDecimalString(5)})`
    );
    return taskSuccessSilent();
  }

  ctx.logger.info(
    `Gold amount before ${await templeGold.read.balanceOf([params.contracts.auction])}`
  );
  const mintAmount = await templeGold.read.getMintAmount();
  ctx.logger.info(`Mint amount: ${mintAmount}`);

  const data = encodeFunctionData({
    abi: iTempleGoldAbi,
    functionName: 'mint',
  });
  const tx = { data, to: params.contracts.templeGold };
  const txr = await transactionManager.submitAndWait(tx);
  ctx.logger.info(`Mint amount: ${await templeGold.read.getMintAmount()}`);
  ctx.logger.info(
    `Gold auction tgld amount after ${await templeGold.read.balanceOf([params.contracts.auction])}`
  );

  await params.lastRunTime.set(now);

  const message = `_transaction_: <${etherscanTransactionUrl(params.chainId, txr.transactionHash)}>`;
  if (await postDefconNotification('defcon5', message, ctx)) {
    ctx.logger.info(`Stable Gold distribution gold discord notification sent`);
  }

  return taskSuccess();
}
