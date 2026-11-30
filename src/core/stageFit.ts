import { getAspectRatio, type AspectRatioId } from './aspectRatio.ts';

/** Smallest height the Stage_Frame is given, in CSS px (Min_Stage_Height). */
export const MIN_STAGE_HEIGHT = 120;

/** Measured size of the Stage_Region, in CSS px. */
export interface RegionSize {
  width: number;
  height: number;
}

export interface StageFit {
  /** CSS px, not rounded. */
  width: number;
  /** CSS px, not rounded. */
  height: number;
  /** True when the largest fitting height was below MIN_STAGE_HEIGHT (Req 7.3). */
  raised: boolean;
}

/** Values below 1 px (and NaN) are treated as 1 px. */
function atLeastOne(value: number): number {
  return value >= 1 ? value : 1;
}

/**
 * Size of the Stage_Frame for a Stage_Region and an Aspect_Ratio (Req 7.1 to 7.3).
 * Returns the largest box with the ratio's proportion inside the region; when that
 * box is shorter than MIN_STAGE_HEIGHT, raises it to that height, capped to the
 * region width, and reports `raised: true`. Values are not rounded, so the
 * proportion stays exact.
 */
export function fitStage(region: RegionSize, ratio: AspectRatioId): StageFit {
  const regionWidth = atLeastOne(region.width);
  const regionHeight = atLeastOne(region.height);
  const spec = getAspectRatio(ratio);
  const r = spec.width / spec.height;

  const fitWidth = Math.min(regionWidth, regionHeight * r);
  const fitHeight = fitWidth / r;
  if (fitHeight >= MIN_STAGE_HEIGHT) {
    // `(H × r) / r` can round one ULP above H; clamp so the frame never overflows.
    return { width: fitWidth, height: Math.min(fitHeight, regionHeight), raised: false };
  }

  const raisedWidth = Math.min(regionWidth, MIN_STAGE_HEIGHT * r);
  return { width: raisedWidth, height: raisedWidth / r, raised: true };
}
