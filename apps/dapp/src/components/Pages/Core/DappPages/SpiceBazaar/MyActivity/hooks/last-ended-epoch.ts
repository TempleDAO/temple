import { DaiGoldAuction, SpiceAuction } from 'types/typechain';

/**
 * The epoch advances only when the next auction is started or funded, so the
 * current epoch can be one that has already ended.
 */
export const lastEndedEpoch = async (
  auction: Pick<DaiGoldAuction | SpiceAuction, 'currentEpoch' | 'getEpochInfo'>
): Promise<number> => {
  const currentEpoch = Number(await auction.currentEpoch());
  if (currentEpoch === 0) return 0;

  const { endTime } = await auction.getEpochInfo(currentEpoch);
  const hasEnded = Number(endTime) * 1000 <= Date.now();
  return hasEnded ? currentEpoch : currentEpoch - 1;
};
