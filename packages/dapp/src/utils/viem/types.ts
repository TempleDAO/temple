import type { Chain, PublicClient as ViemPublicClient, Transport } from 'viem';

export type PublicClient = ViemPublicClient<Transport, Chain>;
