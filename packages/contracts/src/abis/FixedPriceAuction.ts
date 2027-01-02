import { commonEventsAndErrorsAbi } from './CommonEventsAndErrors';
import { iFixedPriceAuctionAbi } from './IFixedPriceAuction';

/**
 * The interface, plus the CommonEventsAndErrors library errors that the
 * contract also throws. An interface ABI never includes those, and without them
 * their reverts can't be decoded.
 */
export const fixedPriceAuctionAbi = [
  ...iFixedPriceAuctionAbi,
  ...commonEventsAndErrorsAbi,
] as const;
