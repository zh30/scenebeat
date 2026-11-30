/**
 * Layout_Selector: picks the Layout_Mode from the Layout_Viewport size.
 * Pure: no DOM, no React.
 */

export type LayoutMode = 'wide' | 'medium' | 'compact';

export const MEDIUM_MIN_WIDTH = 768;
export const WIDE_MIN_WIDTH = 1280;
export const MULTI_COLUMN_MIN_HEIGHT = 560;

export interface ViewportSize {
  width: number;
  height: number;
}

/**
 * Total: any number (including NaN, negative, Infinity) maps to exactly one mode.
 * Every test is a `>=` comparison, so NaN, negative values, and -Infinity fail it
 * and fall through to `compact`.
 */
export function selectLayout(size: ViewportSize): LayoutMode {
  const { width, height } = size;
  if (!(height >= MULTI_COLUMN_MIN_HEIGHT)) return 'compact';
  if (width >= WIDE_MIN_WIDTH) return 'wide';
  if (width >= MEDIUM_MIN_WIDTH) return 'medium';
  return 'compact';
}
