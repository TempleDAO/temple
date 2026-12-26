import { ethers } from 'ethers';
import { isRevert } from './ethers';

export const SPICE_BAZAAR_TOS_URL = 'https://templedao.link/granary-disclaimer';

// EIP-1271 magic value: bytes4(keccak256("isValidSignature(bytes32,bytes)"))
const EIP1271_MAGIC_VALUE = '0x1626ba7e';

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
export const isSpiceBazaarTosSignatureValid = (
  walletAddress: string,
  timestamp: string,
  signature: string
): boolean => {
  try {
    const message = buildSpiceBazaarTosMessage(walletAddress, timestamp);
    const recovered = ethers.utils.verifyMessage(message, signature);
    return recovered.toLowerCase() === walletAddress.toLowerCase();
  } catch {
    return false;
  }
};

/**
 * Validates signature using EIP-1271 for smart contract wallets (e.g., multisigs).
 * Calls isValidSignature on the contract to verify the signature.
 */
const isEIP1271SignatureValid = async (
  walletAddress: string,
  messageHash: string,
  signature: string,
  provider: ethers.providers.Provider
): Promise<boolean> => {
  try {
    const eip1271Abi = [
      'function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)',
    ];
    const contract = new ethers.Contract(walletAddress, eip1271Abi, provider);
    const result = await contract.isValidSignature(messageHash, signature);
    return result === EIP1271_MAGIC_VALUE;
  } catch {
    return false;
  }
};

// A Safe's owners sign a message off-chain in Safe's service, by chain.
export const SAFE_CHAINS: Record<number, string> = {
  1: 'eth',
  11155111: 'sep',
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

/**
 * A Safe's signing threshold; undefined for any other wallet. A failed read
 * throws, so a Safe can't be taken for an ordinary wallet.
 */
export const getSafeThreshold = async (
  walletAddress: string,
  provider: ethers.providers.Provider
): Promise<number | undefined> => {
  if ((await provider.getCode(walletAddress)) === '0x') return undefined;
  try {
    const safe = new ethers.Contract(
      walletAddress,
      ['function getThreshold() view returns (uint256)'],
      provider
    );
    return ((await safe.getThreshold()) as ethers.BigNumber).toNumber();
  } catch (err) {
    if (isRevert(err)) return undefined;
    throw err;
  }
};

/** The Safe app page for a Safe, where its owners sign. */
export const getSafeAppUrl = (walletAddress: string, chainId: number) => {
  const chain = SAFE_CHAINS[chainId];
  return chain
    ? `https://app.safe.global/home?safe=${chain}:${ethers.utils.getAddress(
        walletAddress
      )}`
    : undefined;
};

/**
 * How far a Safe's owners have got signing the terms message: its full
 * signature once they're done, else how many have signed. Undefined when
 * neither the chain nor Safe's service answered.
 */
export const checkSafeTosSignature = async (
  walletAddress: string,
  timestamp: string,
  threshold: number,
  provider: ethers.providers.Provider
): Promise<{ signature?: string; signed: number } | undefined> => {
  const hash = ethers.utils.hashMessage(
    buildSpiceBazaarTosMessage(walletAddress, timestamp)
  );
  // on-chain: the owners executed a transaction signing the message. Asked of
  // a Safe only, so a contract that says yes to anything can't skip the terms.
  if (await isEIP1271SignatureValid(walletAddress, hash, '0x', provider))
    return { signature: '0x', signed: threshold };
  // off-chain: the owners signed it in Safe's service
  const { chainId } = await provider.getNetwork();
  const chain = SAFE_CHAINS[chainId];
  if (!chain) return undefined;
  const safeHash = ethers.utils._TypedDataEncoder.hash(
    { chainId, verifyingContract: walletAddress },
    { SafeMessage: [{ name: 'message', type: 'bytes' }] },
    { message: hash }
  );
  try {
    const resp = await fetch(
      `https://api.safe.global/tx-service/${chain}/api/v1/messages/${safeHash}/`
    );
    if (resp.status === 404) return { signed: 0 };
    if (!resp.ok) return undefined;
    const body = await resp.json();
    if (String(body?.safe).toLowerCase() !== walletAddress.toLowerCase())
      return undefined;
    const signed = Array.isArray(body.confirmations)
      ? body.confirmations.length
      : 0;
    const signature = body.preparedSignature;
    // the Safe itself must accept it before it counts
    if (
      typeof signature === 'string' &&
      signed >= threshold &&
      (await isEIP1271SignatureValid(walletAddress, hash, signature, provider))
    )
      return { signature, signed };
    return { signed };
  } catch {
    return undefined;
  }
};

/**
 * Async signature validation that supports both EOA and smart contract wallets.
 * For EOA wallets, uses standard ecrecover.
 * For smart contract wallets (multisigs), uses EIP-1271 isValidSignature.
 */
export const isSpiceBazaarTosSignatureValidAsync = async (
  walletAddress: string,
  timestamp: string,
  signature: string,
  provider: ethers.providers.Provider
): Promise<{ isValid: boolean; isContractWallet: boolean }> => {
  // First try EOA validation (standard ecrecover)
  if (isSpiceBazaarTosSignatureValid(walletAddress, timestamp, signature)) {
    return { isValid: true, isContractWallet: false };
  }

  // Check if the wallet is a smart contract
  const code = await provider.getCode(walletAddress);
  const isContract = code !== '0x';

  if (!isContract) {
    // Not a contract, and EOA validation failed
    return { isValid: false, isContractWallet: false };
  }

  // Try EIP-1271 validation for smart contract wallets
  const message = buildSpiceBazaarTosMessage(walletAddress, timestamp);
  const messageHash = ethers.utils.hashMessage(message);
  const isValid = await isEIP1271SignatureValid(
    walletAddress,
    messageHash,
    signature,
    provider
  );

  return { isValid, isContractWallet: true };
};
