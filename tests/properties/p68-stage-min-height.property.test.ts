// Feature: scenebeat-app-layout, Property 68: For any Stage_Region width and height of at least 1 CSS pixel and any Aspect_Ratio for which `min(width, height × r) / r < 120`, `fitStage` returns `raised: true`, a width equal to `min(regionWidth, 120 × r)` (within 1e-9 relative error), a height equal to that width divided by `r`, and therefore a height of exactly 120 whenever `120 × r ≤ regionWidth`.
// **Validates: Requirements 7.3**
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ASPECT_RATIOS, getAspectRatio, type AspectRatioId } from '../../src/core/aspectRatio';
import { MIN_STAGE_HEIGHT, fitStage } from '../../src/core/stageFit';

const ratioOf = (id: AspectRatioId): number => {
  const spec = getAspectRatio(id);
  return spec.width / spec.height;
};

const ratioIdArb: fc.Arbitrary<AspectRatioId> = fc.constantFrom(
  ...ASPECT_RATIOS.map((a) => a.id),
);

const anySide = fc.double({ min: 1, max: 5000, noNaN: true });

// Bounds stay a little below the 120 px threshold so floating-point rounding of
// `height × r / r` cannot land exactly on 120.
const BELOW = MIN_STAGE_HEIGHT - 0.01;

/** Regions too short (height < 120) or too narrow (width < 120 × r) for the ratio. */
const smallRegionArb = ratioIdArb.chain((ratio) => {
  const r = ratioOf(ratio);
  const shortRegion = fc.record({
    width: anySide,
    height: fc.double({ min: 1, max: BELOW, noNaN: true }),
  });
  const narrowRegion = fc.record({
    width: fc.double({ min: 1, max: BELOW * r, noNaN: true }),
    height: anySide,
  });
  return fc.record({ ratio: fc.constant(ratio), region: fc.oneof(shortRegion, narrowRegion) });
});

const close = (actual: number, expected: number): boolean =>
  Math.abs(actual - expected) <= 1e-9 * Math.abs(expected);

describe('Property 68: Minimum stage height', () => {
  it('raises the Stage_Frame to 120 px, capped to the region width', () => {
    fc.assert(
      fc.property(smallRegionArb, ({ ratio, region }) => {
        const r = ratioOf(ratio);
        // Generated inputs satisfy the precondition by construction.
        expect(Math.min(region.width, region.height * r) / r).toBeLessThan(MIN_STAGE_HEIGHT);

        const fit = fitStage(region, ratio);
        const expectedWidth = Math.min(region.width, MIN_STAGE_HEIGHT * r);

        expect(fit.raised).toBe(true);
        expect(close(fit.width, expectedWidth)).toBe(true);
        expect(fit.height).toBe(fit.width / r);
        if (MIN_STAGE_HEIGHT * r <= region.width) {
          expect(fit.height).toBe(MIN_STAGE_HEIGHT);
        }
      }),
      { numRuns: 100 },
    );
  });
});
