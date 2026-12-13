import '@nomiclabs/hardhat-ethers';
import { FixedPriceAuctionFactory__factory } from '../../../../../typechain';
import { deployAndMine, runAsyncMain } from '../../../helpers';
import { getDeployContext } from '../deploy-context';
import { requireMainnet, address, productionImplementation } from './helpers';
import { DEFAULT_SETTINGS } from '../default-settings';

async function main() {
  await requireMainnet();
  const { owner, ADDRS } = await getDeployContext(__dirname);
  const executor = address(DEFAULT_SETTINGS.GRANARY.EXECUTOR, 'GRANARY.EXECUTOR');
  const rescuer = address(DEFAULT_SETTINGS.GRANARY.RESCUER, 'GRANARY.RESCUER');

  if (executor.toLowerCase() === rescuer.toLowerCase()) throw new Error('Executor and rescuer must differ');
  await productionImplementation(ADDRS.GRANARY.FIXED_PRICE_AUCTION_IMPLEMENTATION);
  
  const factory = new FixedPriceAuctionFactory__factory(owner);
  await deployAndMine(
    'FIXED_PRICE_AUCTION_FACTORY',
    factory,
    factory.deploy,
    executor,
    rescuer,
    ADDRS.GRANARY.FIXED_PRICE_AUCTION_IMPLEMENTATION
  );
}

runAsyncMain(main);
