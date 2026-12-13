import { ethers, network } from 'hardhat';
import fs from 'fs';
import path from 'path';
import { Contract } from 'ethers';
import { createSafeBatch, SafeTransaction } from '../../../safe-tx-builder';
import { FixedPriceAuction__factory, FixedPriceAuctionFactory__factory } from '../../../../../typechain';
import { CONTRACTS } from '../contract-addresses/mainnet';
import { DEFAULT_SETTINGS } from '../default-settings';

/** Refuse testnet endpoints and deployment-directory/network mismatches. */
export async function requireMainnet() {
  if (network.name !== 'mainnet' || (await ethers.provider.getNetwork()).chainId !== 1) {
    throw new Error('Use the mainnet network with Ethereum chain ID 1');
  }
}

export function address(value: string, name: string): string {
  if (!ethers.utils.isAddress(value) || value === ethers.constants.AddressZero) throw new Error(`Set ${name} to the agreed nonzero address`);
  return ethers.utils.getAddress(value);
}

export async function requireCode(value: string, name: string) {
  const checked = address(value, name);
  if (await ethers.provider.getCode(checked) === '0x') throw new Error(`${name} has no deployed code`);
  return checked;
}

/** Read and verify production constants; this does not attest to the implementation's full behavior. */
export async function productionImplementation(value: string) {
  const implementation = FixedPriceAuction__factory.connect(await requireCode(value, 'implementation'), ethers.provider);
  if (!(await implementation.MIN_DEPOSIT_START_DELAY()).eq(86400)
    || !(await implementation.MIN_DEPOSIT_WINDOW()).eq(86400)
    || !(await implementation.CLAIM_PAUSE_EXPIRY()).eq(30 * 86400)) {
    throw new Error('Expected production timing constants: 1 day / 1 day / 30 days; do not use FixedPriceAuctionMock');
  }
  return implementation;
}

export async function configuredFactory() {
  const factory = FixedPriceAuctionFactory__factory.connect(await requireCode(CONTRACTS.GRANARY.FIXED_PRICE_AUCTION_FACTORY, 'factory'), ethers.provider);
  const roles = DEFAULT_SETTINGS.GRANARY;
  if ((await factory.executor()).toLowerCase() !== address(roles.EXECUTOR, 'GRANARY.EXECUTOR').toLowerCase()
    || (await factory.rescuer()).toLowerCase() !== address(roles.RESCUER, 'GRANARY.RESCUER').toLowerCase()) {
    throw new Error('Factory executor/rescuer differ from the agreed settings');
  }
  if (await factory.inRescueMode()) throw new Error('Factory is in rescue mode');
  return factory;
}

export async function verifyTokens() {
  const bidToken = await requireCode(CONTRACTS.TEMPLE_GOLD.TEMPLE_GOLD, 'TGLD');
  const fillToken = await requireCode(CONTRACTS.EXTERNAL.CIRCLE.USDC, 'USDC');
  const abi = ['function decimals() view returns (uint8)'];
  if (await new Contract(bidToken, abi, ethers.provider).decimals() !== 18
    || await new Contract(fillToken, abi, ethers.provider).decimals() !== 6) {
    throw new Error('Expected TGLD with 18 decimals and USDC with 6 decimals');
  }
  return { bidToken, fillToken };
}

/** Validate explicit UTC timestamps and leave room for Safe signing and transaction inclusion. */
export function validateSchedule(settings: typeof DEFAULT_SETTINGS.GRANARY.AUCTION, now: number) {
  const { DEPOSIT_START: start, DEPOSIT_END: end, FULFILLMENT_END: finish } = settings;
  if (![start, end, finish].every(value => Number.isSafeInteger(value) && value > 0 && value < 2 ** 40)) {
    throw new Error('Set all three auction timestamps to valid Unix seconds');
  }
  if (start <= now + 86400) throw new Error('Deposit start must be more than one day ahead; allow extra time for Safe approvals');
  if (end - start < 86400 || finish <= end) throw new Error('Deposit must last at least one day, followed by a positive Fulfillment window');
}

/** Export a reviewable Safe batch; never signs, submits, or overwrites an existing batch. */
export async function exportBatch(name: string, safe: string, transactions: SafeTransaction[]) {
  const sender = await requireCode(safe, 'executing Safe');
  const output = process.env.GRANARY_SAFE_OUTPUT;
  if (!output) throw new Error('Set GRANARY_SAFE_OUTPUT to a new JSON output path');
  const file = path.resolve(output);
  if (fs.existsSync(file)) throw new Error('Output already exists; use a new filename');
  if (!transactions.length) { console.log('No transactions required'); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const batch = createSafeBatch(1, transactions);
  batch.meta = { name, createdFromSafeAddress: sender };
  fs.writeFileSync(file, JSON.stringify(batch, null, 2), { flag: 'wx' });
  console.log(`Prepared ${name} for Safe ${sender}: ${file}. Nothing submitted.`);
}

/** Check a selected factory clone before preparing any auction-specific action. */
export async function selectedAuction() {
  const factory = await configuredFactory();
  const value = address(CONTRACTS.GRANARY.FIXED_PRICE_AUCTION, 'selected auction');
  if (!await factory.isAuction(value)) throw new Error('Selected auction was not created by the configured factory');
  const auction = FixedPriceAuction__factory.connect(value, ethers.provider);
  const config = await auction.getConfig();
  const { bidToken, fillToken } = await verifyTokens();
  const terms = DEFAULT_SETTINGS.GRANARY.AUCTION;
  if (config.bidToken.toLowerCase() !== bidToken.toLowerCase() || config.fillToken.toLowerCase() !== fillToken.toLowerCase()
    || !config.price.eq(ethers.utils.parseUnits('0.0466', 18))
    || config.funder.toLowerCase() !== address(terms.FUNDER, 'funder').toLowerCase()
    || config.proceedsRecipient.toLowerCase() !== address(terms.PROCEEDS_RECIPIENT, 'proceeds recipient').toLowerCase()) {
    throw new Error('Selected auction does not match the agreed TGLD/USDC terms');
  }
  if (await auction.complianceDisabled()
    || config.complianceCheck.toLowerCase() !== address(CONTRACTS.GRANARY.COMPLIANCE_CHECK, 'compliance').toLowerCase()) {
    throw new Error('Selected auction compliance is disabled or points to a different list');
  }
  return { auction, config };
}
