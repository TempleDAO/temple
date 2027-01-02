import type { Address } from 'viem';

/** An address in lower case, so two can be compared with ===. */
export type LCAddress = Address & { __brand: 'LCAddress' };

export function lcAddress(address: Address): LCAddress {
  return address.toLowerCase() as LCAddress;
}
