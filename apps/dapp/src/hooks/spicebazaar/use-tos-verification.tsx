/**
 * Hook to verify if a wallet has signed the Spice Bazaar Terms of Service
 */
import {
  getSpiceBazaarTosStorageKey,
  isSpiceBazaarTosSignatureValid,
} from 'utils/spiceBazaarTos';
import { VIEW_AS } from 'utils/wallet/view-as';

export const useTOSVerification = () => {
  /**
   * Checks if the given wallet address has a valid TOS signature
   * @param walletAddress - The wallet address to check (will be lowercased)
   * @returns true if TOS is signed and valid for this wallet, false otherwise
   */
  const isTOSSigned = async (
    walletAddress: string | undefined
  ): Promise<boolean> => {
    if (!walletAddress) return false;
    // It can't sign, and nothing it sends goes out: let it see what follows.
    if (VIEW_AS) return true;

    const normalizedWallet = walletAddress.toLowerCase();
    const tosData =
      window.localStorage[getSpiceBazaarTosStorageKey(normalizedWallet)];

    if (!tosData) return false;

    try {
      const parsed = JSON.parse(tosData);
      // Verify the stored wallet matches current wallet
      const storedWallet =
        typeof parsed.walletAddress === 'string' ? parsed.walletAddress : '';

      if (!storedWallet || storedWallet.toLowerCase() !== normalizedWallet) {
        return false;
      }

      if (!parsed.signature || !parsed.timestamp) {
        return false;
      }

      // For contract wallets (multisigs), we validated via EIP-1271 at sign time.
      // Trust the stored validation since we can't re-verify without a provider.
      if (parsed.isContractWallet === true) {
        return true;
      }

      // For EOA wallets, verify the signature using ecrecover
      return (
        (await isSpiceBazaarTosSignatureValid(
          storedWallet,
          parsed.timestamp,
          parsed.signature
        )) ||
        (await isSpiceBazaarTosSignatureValid(
          walletAddress,
          parsed.timestamp,
          parsed.signature
        ))
      );
    } catch {
      // Invalid data, treat as not signed
      return false;
    }
  };

  return { isTOSSigned };
};
