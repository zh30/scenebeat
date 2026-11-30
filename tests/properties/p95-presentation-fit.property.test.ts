// Feature: scenebeat-presenter-mode, Property 95: Presentation fit
// For any Screen_Size with width and height from 1 to 8000 CSS px (and values
// below 1 or NaN), and any Aspect_Ratio, `fitPresentation` returns a rectangle
// whose width-to-height proportion equals the Aspect_Ratio's within 1e-9
// relative error, that lies inside the screen (treating values below 1 as 1),
// that is centred (`x = (W - width) / 2`, `y = (H - height) / 2`), and whose
// width equals the screen width or whose height equals the screen height.
// **Validates: Requirements 2.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { fitPresentation } from '../../src/core/presentationFit';
import { getAspectRatio } from '../../src/core/aspectRatio';
import { aspectRatioIdArb, screenSizeArb } from './arbitraries';

/** Screen dimension as the fit sees it: below 1 px and NaN become 1 px. */
function effective(value: number): number {
  return Number.isNaN(value) || value < 1 ? 1 : value;
}

/** Equal up to a few ULPs of floating-point rounding. */
function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b), 1);
}

describe('Property 95: Presentation fit', () => {
  it('keeps the proportion, stays inside, is centred, and touches two edges', () => {
    fc.assert(
      fc.property(screenSizeArb, aspectRatioIdArb, (screen, ratio) => {
        const W = effective(screen.width);
        const H = effective(screen.height);
        const spec = getAspectRatio(ratio);
        const r = spec.width / spec.height;

        const rect = fitPresentation(screen, ratio);

        for (const v of [rect.x, rect.y, rect.width, rect.height]) {
          expect(Number.isFinite(v)).toBe(true);
        }

        // Proportion within 1e-9 relative error.
        expect(Math.abs(rect.width / rect.height - r) / r).toBeLessThanOrEqual(1e-9);

        // Inside the screen.
        expect(rect.width).toBeGreaterThan(0);
        expect(rect.height).toBeGreaterThan(0);
        expect(rect.width).toBeLessThanOrEqual(W);
        expect(rect.height).toBeLessThanOrEqual(H);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(W);
        expect(rect.y + rect.height).toBeLessThanOrEqual(H);

        // Centred.
        expect(rect.x).toBe((W - rect.width) / 2);
        expect(rect.y).toBe((H - rect.height) / 2);

        // Largest: fills the width or the height.
        expect(nearlyEqual(rect.width, W) || nearlyEqual(rect.height, H)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
