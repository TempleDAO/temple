import { ethers } from 'hardhat';
import { ComplianceCheck__factory } from '../../../../../typechain';
import { runAsyncMain } from '../../../helpers';
import { createSafeTransaction } from '../../../safe-tx-builder';
import { CONTRACTS } from '../contract-addresses/mainnet';
import { DEFAULT_SETTINGS } from '../default-settings';
import { address, configuredFactory, exportBatch, productionImplementation, requireCode, requireMainnet, validateSchedule, verifyTokens } from './helpers';

async function validateAuction() {
  const roles = DEFAULT_SETTINGS.GRANARY;
  const terms = roles.AUCTION;
  validateSchedule(terms, (await ethers.provider.getBlock('latest')).timestamp);
  
  if (!terms.PRICE.eq(ethers.utils.parseUnits('0.0466', 18))) throw new Error('TGLD auction price must remain 0.0466 USDC');
  if (terms.MIN_DEPOSIT_TGLD.trim() === '') throw new Error('Set the agreed minimum deposit; use "0" only if explicitly agreed');
  const minDeposit = ethers.utils.parseUnits(terms.MIN_DEPOSIT_TGLD, 18);
  if (minDeposit.lt(0)) throw new Error('Minimum deposit cannot be negative');
  const compliance = ComplianceCheck__factory.connect(await requireCode(CONTRACTS.GRANARY.COMPLIANCE_CHECK, 'compliance'), ethers.provider);
  if ((await compliance.executor()).toLowerCase() !== address(roles.COMPLIANCE_EXECUTOR, 'compliance executor').toLowerCase()) throw new Error('Unexpected compliance executor');
  if (!await compliance.isFlagger(address(roles.FLAGGER, 'flagger'))) throw new Error('Configure the production flagger first');
  return {
    ...await verifyTokens(), price: terms.PRICE,
    depositStart: terms.DEPOSIT_START, depositEnd: terms.DEPOSIT_END, fulfillmentEnd: terms.FULFILLMENT_END,
    minDeposit, funder: address(terms.FUNDER, 'funder'),
    proceedsRecipient: address(terms.PROCEEDS_RECIPIENT, 'proceeds recipient'), complianceCheck: compliance.address,
  };
}

async function main() {
  await requireMainnet();
  const factory = await configuredFactory();
  const implementation = await productionImplementation(CONTRACTS.GRANARY.FIXED_PRICE_AUCTION_IMPLEMENTATION);

  if ((await factory.implementation()).toLowerCase() !== implementation.address.toLowerCase()) throw new Error('Factory implementation differs from configured implementation');
  const roles = DEFAULT_SETTINGS.GRANARY;
  const terms = roles.AUCTION;
  const config = await validateAuction();
  const encoded = await implementation.encodeConfig(config);

  await factory.callStatic.createAuction(encoded, { from: roles.EXECUTOR });
  console.log('Auction terms', config);
  console.log('Budget (not automatically funded):', ethers.utils.formatUnits(terms.FIRST_AUCTION_BUDGET, 6), 'USDC');
  await exportBatch('Create TGLD / USDC auction', roles.EXECUTOR, [createSafeTransaction(factory.address, 'createAuction', [{ argType: 'bytes', name: 'config', value: encoded }])]);
}

runAsyncMain(main);
