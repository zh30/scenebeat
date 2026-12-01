/**
 * Scroll arithmetic of the Article_Region in the Help_Dialog: where to scroll
 * for a Contents_Link, which section is under the top of the region, and the
 * target of a scroll key pressed while focus is outside the region.
 * Pure: no DOM, no React, no I/O; every function is total.
 */

export interface RegionMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

/** Step of ArrowDown and ArrowUp, and the overlap kept by a page step. */
const LINE_STEP = 40;

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function maxScrollTop(m: RegionMetrics): number {
  return Math.max(0, finite(m.scrollHeight) - finite(m.clientHeight));
}

function clampScroll(value: number, m: RegionMetrics): number {
  return Math.min(maxScrollTop(m), Math.max(0, finite(value)));
}

/**
 * Clamped scrollTop that puts a heading at `headingOffset` (px from the
 * region's content top) `gap` px below the region top (criterion 5.2).
 */
export function sectionScrollTop(headingOffset: number, gap: number, m: RegionMetrics): number {
  return clampScroll(finite(headingOffset) - finite(gap), m);
}

/**
 * Index of the last heading whose offset ≤ scrollTop + threshold; 0 when
 * none; -1 for an empty list.
 */
export function activeSectionIndex(
  headingOffsets: readonly number[],
  scrollTop: number,
  threshold: number,
): number {
  if (headingOffsets.length === 0) return -1;
  const line = finite(scrollTop) + finite(threshold);
  let active = 0;
  for (let i = 0; i < headingOffsets.length; i += 1) {
    if (headingOffsets[i] <= line) active = i;
  }
  return active;
}

export interface ScrollKey {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * New scrollTop for a scroll key pressed while focus is outside the
 * Article_Region: ArrowDown/ArrowUp ± 40, PageDown/PageUp and
 * Space/Shift+Space ± (clientHeight − 40), Home 0, End
 * scrollHeight − clientHeight; null for other keys or with Alt/Ctrl/Meta.
 * Clamped.
 */
export function scrollKeyTarget(k: ScrollKey, m: RegionMetrics): number | null {
  if (k.altKey || k.ctrlKey || k.metaKey) return null;
  const top = finite(m.scrollTop);
  const page = Math.max(0, finite(m.clientHeight) - LINE_STEP);
  switch (k.key) {
    case 'ArrowDown':
      return clampScroll(top + LINE_STEP, m);
    case 'ArrowUp':
      return clampScroll(top - LINE_STEP, m);
    case 'PageDown':
      return clampScroll(top + page, m);
    case 'PageUp':
      return clampScroll(top - page, m);
    case ' ':
    case 'Spacebar':
      return clampScroll(k.shiftKey ? top - page : top + page, m);
    case 'Home':
      return 0;
    case 'End':
      return maxScrollTop(m);
    default:
      return null;
  }
}
