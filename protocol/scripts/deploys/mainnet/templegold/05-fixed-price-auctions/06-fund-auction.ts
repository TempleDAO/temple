import { ethers } from 'hardhat';
import { Contract } from 'ethers';
import { runAsyncMain } from '../../../helpers';
import { createSafeTransaction, SafeTransaction } from '../../../safe-tx-builder';
import { DEFAULT_SETTINGS } from '../default-settings';
import { exportBatch, requireMainnet, selectedAuction } from './helpers';

async function validateFunding() {
  await requireMainnet();
  const { auction, config } = await selectedAuction();
  if (await auction.phase() !== 2 || await auction.paused()) throw new Error('Funding requires unpaused Fulfillment');
  if (!(await auction.funding()).isZero()) throw new Error('Already funded: this script prepares the first budget only');
  const amount = DEFAULT_SETTINGS.GRANARY.AUCTION.FIRST_AUCTION_BUDGET;
  if (!amount.eq(ethers.utils.parseUnits('1000000', 6))) throw new Error('Expected the agreed first-auction budget of 1,000,000 USDC');
  const token = new Contract(config.fillToken, ['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)'], ethers.provider);
  if ((await token.balanceOf(config.funder)).lt(amount)) throw new Error('Funder needs 1,000,000 USDC');
  return { auction, config, amount, token };
}

async function main() {
  const { auction, config, amount, token } = await validateFunding(); 
  const transactions: SafeTransaction[] = [];
  const approval = (value: string) => createSafeTransaction(config.fillToken, 'approve', [
    { argType: 'address', name: 'spender', value: auction.address }, { argType: 'uint256', name: 'amount', value },
  ]);
  if (!(await token.allowance(config.funder, auction.address)).isZero()) transactions.push(approval('0'));
  transactions.push(approval(amount.toString()));
  transactions.push(createSafeTransaction(auction.address, 'fund', [{ argType: 'uint256', name: 'amount', value: amount.toString() }]));
  await exportBatch('First auction: approve and fund 1,000,000 USDC', config.funder, transactions);
}

runAsyncMain(main);
