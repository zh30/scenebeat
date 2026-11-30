/** Space kept between a revealed target and the edges of its Scroll_Region, in CSS px. */
export const REVEAL_PADDING = 8;

/** A Scroll_Region: its box in viewport coordinates plus its scroll state. */
export interface RegionBox {
  top: number;
  height: number;
  scrollTop: number;
  scrollHeight: number;
}

/** The element to reveal, in viewport coordinates. */
export interface TargetBox {
  top: number;
  height: number;
}

/**
 * New `scrollTop` for the region so the target is visible (Req 10.1, 10.3, 10.4).
 * A target taller than the padded visible range shows its top edge, with the
 * padding reduced to at most the region height. A target
 * already inside the padded visible range keeps the current `scrollTop`.
 * The result is clamped to `[0, scrollHeight − height]`.
 */
export function revealScrollTop(
  region: RegionBox,
  target: TargetBox,
  padding: number = REVEAL_PADDING,
): number {
  // Target top in content coordinates.
  const y = target.top - region.top + region.scrollTop;
  const max = Math.max(0, region.scrollHeight - region.height);

  let want: number;
  if (target.height > region.height - 2 * padding) {
    // Shrink the padding to the region height so the top edge stays in view.
    want = y - Math.min(padding, region.height);
  } else if (y < region.scrollTop + padding) {
    want = y - padding;
  } else if (y + target.height > region.scrollTop + region.height - padding) {
    want = y + target.height - region.height + padding;
  } else {
    want = region.scrollTop;
  }
  return Math.min(max, Math.max(0, want));
}
