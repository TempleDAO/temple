import { type Hex, recoverMessageAddress } from 'viem';

export const SPICE_BAZAAR_TOS_URL = 'https://templedao.link/granary-disclaimer';

export const getSpiceBazaarTosStorageKey = (walletAddress: string) =>
  `templedao.granary.tos.${walletAddress.toLowerCase()}`;

export const buildSpiceBazaarTosMessage = (
  walletAddress: string,
  timestamp: string
) =>
  `I agree to the Granary Terms & Conditions at:\n\n${SPICE_BAZAAR_TOS_URL}\n\nWallet: ${walletAddress}\nTimestamp: ${timestamp}`;

/**
 * Validates signature for EOA wallets using ecrecover.
 * Returns true if the recovered address matches the wallet address.
 */
export const isSpiceBazaarTosSignatureValid = async (
  walletAddress: string,
  timestamp: string,
  signature: string
): Promise<boolean> => {
  try {
    const message = buildSpiceBazaarTosMessage(walletAddress, timestamp);
    const recovered = await recoverMessageAddress({
      message,
      signature: signature as Hex,
    });
    return recovered.toLowerCase() === walletAddress.toLowerCase();
  } catch {
    return false;
  }
};

const getPendingTosKey = (walletAddress: string) =>
  `templedao.granary.tos.pending.${walletAddress.toLowerCase()}`;

/**
 * The timestamp of the message a Safe was asked to sign. Its owners may sign
 * it long after, so a retry asks for, and looks for, that same message.
 */
export const getPendingTosTimestamp = (walletAddress: string) => {
  try {
    const t = window.localStorage.getItem(getPendingTosKey(walletAddress));
    return t && !Number.isNaN(Date.parse(t)) ? t : undefined;
  } catch {
    return undefined;
  }
};

export const setPendingTosTimestamp = (
  walletAddress: string,
  timestamp: string | undefined
) => {
  try {
    const key = getPendingTosKey(walletAddress);
    if (timestamp) window.localStorage.setItem(key, timestamp);
    else window.localStorage.removeItem(key);
  } catch {
    // without storage, a retry asks for a new message
  }
};

/** Keeps a valid signature, in the shape useTOSVerification reads. */
export const storeTosSignature = (
  walletAddress: string,
  signed: { signature: string; timestamp: string; isContractWallet: boolean }
) => {
  window.localStorage[getSpiceBazaarTosStorageKey(walletAddress)] =
    JSON.stringify({ ...signed, walletAddress });
};
