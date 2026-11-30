// Feature: scenebeat-app-layout, Property 71: Reveal offset brings the target into view.
// For any Scroll_Region box (height ≥ 1, `scrollHeight ≥ height`, `scrollTop` in
// `[0, scrollHeight − height]`) and any target box that lies within the region's
// content, `revealScrollTop` returns a value in `[0, scrollHeight − height]`; after
// scrolling to it, the target lies fully inside the region's visible range when
// `target.height ≤ region.height − 2 × padding`, and the target's top edge lies
// inside the visible range otherwise; and when the target was already fully inside
// the padded visible range, the result equals the current `scrollTop`.
// **Validates: Requirements 10.1, 10.3, 10.4**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { revealScrollTop } from '../../src/core/reveal';
import { scrollGeometryArb } from './arbitraries';

describe('Property 71: Reveal offset brings the target into view', () => {
  it('returns an in-range scrollTop that shows the target, and does not move a visible target', () => {
    fc.assert(
      fc.property(scrollGeometryArb, fc.integer({ min: 0, max: 16 }), ({ region, target }, padding) => {
        const result = revealScrollTop(region, target, padding);
        const max = region.scrollHeight - region.height;

        // In range.
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(max);

        // Target top and bottom in content coordinates.
        const y = target.top - region.top + region.scrollTop;
        const bottom = y + target.height;

        // Visible range after scrolling.
        const visibleTop = result;
        const visibleBottom = result + region.height;

        if (target.height <= region.height - 2 * padding) {
          expect(y).toBeGreaterThanOrEqual(visibleTop);
          expect(bottom).toBeLessThanOrEqual(visibleBottom);
        } else {
          expect(y).toBeGreaterThanOrEqual(visibleTop);
          expect(y).toBeLessThanOrEqual(visibleBottom);
        }

        // Already inside the padded visible range: no move.
        const alreadyVisible =
          y >= region.scrollTop + padding &&
          bottom <= region.scrollTop + region.height - padding;
        if (alreadyVisible) {
          expect(result).toBe(region.scrollTop);
        }
      }),
      { numRuns: 100 },
    );
  });
});
