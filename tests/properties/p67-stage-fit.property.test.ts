// Feature: scenebeat-app-layout, Property 67: Stage fit invariant.
// For any Stage_Region width and height of at least 1 CSS pixel and any of the
// four Aspect_Ratios for which `min(width, height × r) / r ≥ 120` (where `r` is
// the ratio's width over height), `fitStage` returns `raised: false`, a width at
// most the region width, a height at most the region height,
// `|width − height × r| ≤ 1`, and either `width ≥ regionWidth − 1` or
// `height ≥ regionHeight − 1`.
// **Validates: Requirements 7.1, 7.2**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { getAspectRatio } from '../../src/core/aspectRatio';
import { fitStage } from '../../src/core/stageFit';
import { aspectRatioIdArb, regionSizeArb } from './arbitraries';

function ratioOf(id: Parameters<typeof getAspectRatio>[0]): number {
  const spec = getAspectRatio(id);
  return spec.width / spec.height;
}

const fittingInputArb = fc
  .tuple(regionSizeArb, aspectRatioIdArb)
  .filter(([region, id]) => {
    const r = ratioOf(id);
    return Math.min(region.width, region.height * r) / r >= 120;
  });

describe('Property 67: Stage fit invariant', () => {
  it('fills the region on one axis with the exact proportion and no raise', () => {
    fc.assert(
      fc.property(fittingInputArb, ([region, id]) => {
        const r = ratioOf(id);
        const fit = fitStage(region, id);

        expect(fit.raised).toBe(false);
        expect(fit.width).toBeLessThanOrEqual(region.width);
        expect(fit.height).toBeLessThanOrEqual(region.height);
        expect(Math.abs(fit.width - fit.height * r)).toBeLessThanOrEqual(1);
        expect(fit.width >= region.width - 1 || fit.height >= region.height - 1).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
