import { CONTRACTS as MAINNET_CONTRACTS } from '@/config/contract_addresses/mainnet';
import { CONTRACTS as SEPOLIA_CONTRACTS } from '@/config/contract_addresses/sepolia';
import type { GranaryContracts } from '@/config/contract_addresses/types';
import { StringVariable } from '@mountainpath9/overlord-core';
import type { Chain } from 'viem';
import { mainnet, sepolia } from 'viem/chains';

/**
 * One Granary deployment. Its Overlord variables are prefixed with `network`,
 * so deployments in one runner never share settings or cursors.
 */
export interface GranaryDeployment {
  /** Short name used in task IDs and config variable names. */
  network: string;
  /** The chain, including its block explorer for transaction links. */
  chain: Chain;
  /** Subgraph indexing this deployment, pinned to a version with every field the tasks read. */
  subgraphUrl: string;
  /** Origin of the app the announcements link to, without a trailing slash. */
  appUrl: string;
  contracts: GranaryContracts;
  vars: ReturnType<typeof granaryVariables>;
}

function granaryVariables(network: string) {
  const name = (suffix: string) => `granary_${network}_${suffix}`;

  return {
    webhookUrl: new StringVariable({
      name: name('notifications_webhook_url'),
      description: `Discord webhook for Granary announcements on ${network}. Leave unset to disable them.`,
      isSecret: true,
    }),
    moonwatcherRoleId: new StringVariable({
      name: name('moonwatcher_role_id'),
      description: `Discord role to mention on each ${network} auction announcement.`,
    }),
    wisherRoleId: new StringVariable({
      name: name('wisher_role_id'),
      description: `Discord role to mention on each ${network} Wishing Well announcement.`,
    }),
  };
}

/** Defines a deployment and its network-prefixed config variables. */
export function defineGranaryDeployment(
  config: Omit<GranaryDeployment, 'vars'>
): GranaryDeployment {
  return { ...config, vars: granaryVariables(config.network) };
}

export const GRANARY_SEPOLIA = defineGranaryDeployment({
  network: 'sepolia',
  chain: sepolia,
  subgraphUrl:
    'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-sepolia/v0.6.1/gn',
  appUrl: 'https://pr-1322-preview.templedao.link',
  contracts: SEPOLIA_CONTRACTS.GRANARY,
});

export const GRANARY_MAINNET = defineGranaryDeployment({
  network: 'mainnet',
  chain: mainnet,
  subgraphUrl:
    'https://api.goldsky.com/api/public/project_cmgzm4q1q009c5np2angrczxw/subgraphs/spice-bazaar-mainnet/prod06/gn',
  appUrl: 'https://templedao.link',
  contracts: MAINNET_CONTRACTS.GRANARY,
});

/** Deployments the production runner serves. */
export const GRANARY_DEPLOYMENTS: readonly GranaryDeployment[] = [
  GRANARY_SEPOLIA,
  GRANARY_MAINNET,
];
