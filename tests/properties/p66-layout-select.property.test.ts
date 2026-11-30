// Feature: scenebeat-app-layout, Property 66: Layout selection thresholds and monotonicity
// *For any* width and height (non-negative finite numbers, plus NaN, negative
// values, and Infinity), `selectLayout` returns exactly one of `wide`, `medium`,
// `compact` without throwing, and equals the reference rule: `wide` when
// width ≥ 1280 and height ≥ 560, `medium` when 768 ≤ width < 1280 and
// height ≥ 560, `compact` otherwise; and *for any* non-negative finite size and
// non-negative increments of width and height, the result for the larger size
// ranks at least as high as the result for the smaller size in the order
// `compact` < `medium` < `wide`.
// **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { selectLayout, type LayoutMode, type ViewportSize } from '../../src/core/layoutMode';
import { anyViewportSizeArb, viewportSizeArb } from './arbitraries';

/** Reference rule written directly from the requirement thresholds. */
function referenceLayout({ width, height }: ViewportSize): LayoutMode {
  if (width >= 1280 && height >= 560) return 'wide';
  if (width >= 768 && width < 1280 && height >= 560) return 'medium';
  return 'compact';
}

const RANK: Record<LayoutMode, number> = { compact: 0, medium: 1, wide: 2 };

const incrementArb = fc.oneof(
  fc.constant(0),
  fc.integer({ min: 0, max: 2000 }),
  fc.double({ min: 0, max: 2000, noNaN: true }),
);

describe('Property 66: Layout selection thresholds and monotonicity', () => {
  it('matches the reference rule and never ranks lower for a larger size', () => {
    fc.assert(
      fc.property(
        anyViewportSizeArb,
        viewportSizeArb,
        incrementArb,
        incrementArb,
        (any, base, dw, dh) => {
          const mode = selectLayout(any);
          expect(['wide', 'medium', 'compact']).toContain(mode);
          expect(mode).toBe(referenceLayout(any));

          const smaller = selectLayout(base);
          const larger = selectLayout({ width: base.width + dw, height: base.height + dh });
          expect(RANK[larger]).toBeGreaterThanOrEqual(RANK[smaller]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
