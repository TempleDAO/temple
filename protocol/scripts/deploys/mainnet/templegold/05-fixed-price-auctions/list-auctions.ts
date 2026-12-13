import '@nomiclabs/hardhat-ethers';
import { ethers } from 'hardhat';
import fs from 'fs';
import path from 'path';
import { FixedPriceAuctionFactory__factory } from '../../../../../typechain';
import { CONTRACTS } from '../contract-addresses/mainnet';

// Deployment block of the factory configured in mainnet.ts; update if that deployment changes.
const FACTORY_DEPLOYMENT_BLOCK = CONTRACTS.GRANARY.FACTORY_DEPLOYMENT_BLOCK;
const CONFIG_TYPE = 'tuple(address bidToken,address fillToken,uint256 price,uint64 depositStart,uint64 depositEnd,uint64 fulfillmentEnd,uint256 minDeposit,address funder,address proceedsRecipient,address complianceCheck)';

function integer(name: string, fallback: number, minimum: number): number {
  const raw = process.env[name];
  const value = raw === undefined ? fallback : Number(raw);
  if (raw === '' || !Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`${name} must be an integer >= ${minimum}`);
  }
  return value;
}

async function main() {
  const provider = ethers.provider;
  if ((await provider.getNetwork()).chainId !== 1) throw new Error('Ethereum mainnet only');
  const factoryAddress = ethers.utils.getAddress(process.env.FPA_AUCTIONS_FACTORY || CONTRACTS.GRANARY.FIXED_PRICE_AUCTION_FACTORY);
  if (await provider.getCode(factoryAddress) === '0x') throw new Error('Factory address has no code');
  const knownFactory = factoryAddress.toLowerCase() === CONTRACTS.GRANARY.FIXED_PRICE_AUCTION_FACTORY.toLowerCase();
  if (!knownFactory && process.env.FPA_AUCTIONS_FROM_BLOCK === undefined) {
    throw new Error('Set FPA_AUCTIONS_FROM_BLOCK to the alternate factory deployment block');
  }
  const fromBlock = integer('FPA_AUCTIONS_FROM_BLOCK', FACTORY_DEPLOYMENT_BLOCK, 1);
  const confirmations = integer('FPA_AUCTIONS_CONFIRMATIONS', 12, 0);
  const head = await provider.getBlockNumber();
  const toBlock = integer('FPA_AUCTIONS_TO_BLOCK', head - confirmations, 0);
  if (toBlock > head - confirmations) throw new Error('End block must have the requested confirmation depth');
  if (fromBlock > toBlock) throw new Error('Start block exceeds end block');
  const chunkSize = integer('FPA_AUCTIONS_CHUNK_SIZE', 10000, 1);
  const endBlock = await provider.getBlock(toBlock);
  if (!endBlock?.hash) throw new Error('Unable to read scan end block');
  const output = process.env.FPA_AUCTIONS_OUTPUT ? path.resolve(process.env.FPA_AUCTIONS_OUTPUT) : undefined;
  if (output && fs.existsSync(output)) throw new Error('Output already exists; choose a new path');

  const factory = FixedPriceAuctionFactory__factory.connect(factoryAddress, provider);
  const filter = factory.filters.AuctionCreated();
  const records: any[] = [];
  const seen = new Set<string>();
  // Local aliases are display labels, not untrusted token metadata.
  const aliases = new Map([
    [CONTRACTS.CORE.TEMPLE_TOKEN.toLowerCase(), 'TEMPLE'],
    [CONTRACTS.EXTERNAL.CIRCLE.USDC.toLowerCase(), 'USDC'],
    [CONTRACTS.TEMPLE_GOLD.TEMPLE_GOLD.toLowerCase(), 'TGLD'],
  ]);
  const label = (address: string) => aliases.get(address.toLowerCase()) || address;
  console.log(`Scanning ${factoryAddress}: blocks ${fromBlock}–${toBlock}. Pair direction is bid → fill.`);
  for (let start = fromBlock; start <= toBlock; start += chunkSize) {
    const end = Math.min(start + chunkSize - 1, toBlock);
    let events;
    try {
      events = await factory.queryFilter(filter, start, end);
    } catch {
      // Never publish a partial inventory as complete, or expose credential-bearing provider errors.
      throw new Error(`Cannot read factory logs for blocks ${start}–${end}. Use an RPC retaining this history, or reduce FPA_AUCTIONS_CHUNK_SIZE. No export was written.`);
    }
    for (const event of events) {
      if (!event.args || event.removed) throw new Error('Invalid or removed creation event; rerun the scan');
      const [auction, implementation, encodedConfig] = event.args;
      const key = auction.toLowerCase();
      if (seen.has(key)) throw new Error(`Duplicate AuctionCreated address: ${auction}`);
      seen.add(key);
      const decoded = ethers.utils.defaultAbiCoder.decode([CONFIG_TYPE], encodedConfig)[0];
      const config = {
        bidToken: decoded.bidToken, fillToken: decoded.fillToken, price: decoded.price.toString(),
        depositStart: decoded.depositStart.toString(), depositEnd: decoded.depositEnd.toString(),
        fulfillmentEnd: decoded.fulfillmentEnd.toString(), minDeposit: decoded.minDeposit.toString(),
        funder: decoded.funder, proceedsRecipient: decoded.proceedsRecipient, complianceCheck: decoded.complianceCheck,
      };
      records.push({ auction, implementation, pair: `${label(config.bidToken)} → ${label(config.fillToken)}`,
        blockNumber: event.blockNumber, blockHash: event.blockHash, transactionHash: event.transactionHash,
        logIndex: event.logIndex, encodedConfig, config });
    }
    console.log(`Scanned through block ${end}: ${records.length} auction(s)`);
  }
  const blockHashes = new Map<number, string>();
  for (const record of records) {
    if (!blockHashes.has(record.blockNumber)) {
      const block = await provider.getBlock(record.blockNumber);
      if (!block?.hash) throw new Error('Unable to verify event block; rerun before exporting');
      blockHashes.set(record.blockNumber, block.hash);
    }
    if (blockHashes.get(record.blockNumber) !== record.blockHash) throw new Error('Chain reorganized during scan; rerun before exporting');
  }
  if ((await provider.getBlock(toBlock))?.hash !== endBlock.hash) throw new Error('Chain reorganized during scan; rerun before exporting');
  records.sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);
  console.table(records.map(item => ({ pair: item.pair, auction: item.auction, createdBlock: item.blockNumber })));
  console.log(`${records.length} auction(s) in the requested block range. Configs describe creation, not current phase, permissions or claims.`);
  if (output) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    // Exclusive creation prevents accidental replacement of a prior report.
    fs.writeFileSync(output, JSON.stringify({ schemaVersion: 1, chainId: 1, factory: factoryAddress,
      fromBlock, toBlock, endBlockHash: endBlock.hash, confirmations, generatedAt: new Date().toISOString(),
      auctions: records }, null, 2) + '\n', { flag: 'wx' });
    console.log(`Saved ${output}`);
  }
}

main().catch(error => {
  console.error({ code: String(error.code || 'ERROR'), reason: String(error.reason || error.message || 'Listing failed')
    .split(' (')[0].replace(/https?:\/\/[^\s]+/g, '[RPC URL]').slice(0, 500) });
  process.exitCode = 1;
});
