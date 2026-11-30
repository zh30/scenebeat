import { getAspectRatio, type AspectRatioId } from './aspectRatio.ts';

/** Size of the Presentation_Surface (the screen in fullscreen), in CSS px. */
export interface ScreenSize {
  width: number;
  height: number;
}

/** Placement of the Presentation_Stage inside the screen, in CSS px, not rounded. */
export interface PresentationRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Values below 1 px (and NaN) are treated as 1 px. */
function atLeastOne(value: number): number {
  return value >= 1 ? value : 1;
}

/**
 * Presentation_Fit (Req 2.4, 12.3): the largest box with the ratio's proportion
 * inside the screen, centred. Unlike `fitStage` there is no Min_Stage_Height and
 * no rounding, so the proportion stays exact.
 */
export function fitPresentation(screen: ScreenSize, ratio: AspectRatioId): PresentationRect {
  const screenWidth = atLeastOne(screen.width);
  const screenHeight = atLeastOne(screen.height);
  const spec = getAspectRatio(ratio);
  const r = spec.width / spec.height;

  const width = Math.min(screenWidth, screenHeight * r);
  // `(H × r) / r` can round one ULP above H; clamp so the stage never overflows.
  const height = Math.min(width / r, screenHeight);
  return {
    x: (screenWidth - width) / 2,
    y: (screenHeight - height) / 2,
    width,
    height,
  };
}
