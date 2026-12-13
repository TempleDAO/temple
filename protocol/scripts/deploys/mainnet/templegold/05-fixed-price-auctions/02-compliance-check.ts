import '@nomiclabs/hardhat-ethers';
import { ComplianceCheck__factory } from '../../../../../typechain';
import { deployAndMine, runAsyncMain } from '../../../helpers';
import { getDeployContext } from '../deploy-context';
import { requireMainnet, address } from './helpers';
import { DEFAULT_SETTINGS } from '../default-settings';

async function main() {
  await requireMainnet();
  const { owner } = await getDeployContext(__dirname);
  const factory = new ComplianceCheck__factory(owner);
  await deployAndMine(
    'COMPLIANCE_CHECK',
    factory,
    factory.deploy,
    address(DEFAULT_SETTINGS.GRANARY.COMPLIANCE_EXECUTOR, 'GRANARY.COMPLIANCE_EXECUTOR')
  );
}

runAsyncMain(main);
