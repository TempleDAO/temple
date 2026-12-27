import { ethers } from 'hardhat';
import { Contract } from 'ethers';
import { ComplianceCheck__factory } from '../../../../../typechain';
import { runAsyncMain } from '../../../helpers';
import { createSafeTransaction } from '../../../safe-tx-builder';
import { CONTRACTS } from '../contract-addresses/mainnet';
import { DEFAULT_SETTINGS } from '../default-settings';
import { address, exportBatch, requireCode, requireMainnet, selectedAuction } from './helpers';

async function setupFlagger() {
  const compliance = ComplianceCheck__factory.connect(await requireCode(CONTRACTS.GRANARY.COMPLIANCE_CHECK, 'compliance'), ethers.provider);
  const executor = address(DEFAULT_SETTINGS.GRANARY.COMPLIANCE_EXECUTOR, 'compliance executor');
  
  if ((await compliance.executor()).toLowerCase() !== executor.toLowerCase()) throw new Error('Unexpected compliance executor');
  const flagger = address(DEFAULT_SETTINGS.GRANARY.FLAGGER, 'flagger');
  if (await compliance.isFlagger(flagger)) { console.log('Flagger already authorized'); return; }
  await exportBatch('Authorize Overlord flagger', executor, [createSafeTransaction(compliance.address, 'setFlagger', [
    { argType: 'address', name: 'account', value: flagger }, { argType: 'bool', name: 'value', value: 'true' },
  ])]);
}

async function authorizeTgld() {
  const { auction, config } = await selectedAuction();
  const token = new Contract(config.bidToken, ['function owner() view returns (address)', 'function authorized(address) view returns (bool)'], ethers.provider);

  if (await token.authorized(auction.address)) { console.log('Auction already authorized for TGLD transfers'); return; }
  const adminAddress = await requireCode(CONTRACTS.TEMPLE_GOLD.TEMPLE_GOLD_ADMIN, 'TempleGoldAdmin');
  if ((await token.owner()).toLowerCase() !== adminAddress.toLowerCase()) throw new Error('TGLD owner differs from configured TempleGoldAdmin');
  const admin = new Contract(adminAddress, ['function executor() view returns (address)', 'function inRescueMode() view returns (bool)'], ethers.provider);
  if (await admin.inRescueMode()) throw new Error('TempleGoldAdmin is in rescue mode');
  await exportBatch('Authorize auction TGLD transfers', await admin.executor(), [createSafeTransaction(adminAddress, 'authorizeContract', [
    { argType: 'address', name: '_contract', value: auction.address }, { argType: 'bool', name: '_whitelist', value: 'true' },
  ])]);
}

async function main() {
  await requireMainnet();

  switch (process.env.POST_DEPLOY_ACTION) {
    case 'setup-flagger':
      await setupFlagger();
      break;
    case 'authorize-tgld':
      await authorizeTgld();
      break;
    default:
      throw new Error('Set POST_DEPLOY_ACTION=setup-flagger or authorize-tgld');
  }
}

runAsyncMain(main);
