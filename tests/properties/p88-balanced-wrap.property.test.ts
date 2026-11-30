// Feature: scenebeat-scene-visuals, Property 88: Balanced wrap is minimal
// For any block that wraps into two or more lines, wrapping at 1 px less than
// the width chosen by Balanced_Wrap produces more lines (when that width still
// fits the widest unbreakable group).
// **Validates: Requirements 11.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { balancedWidth, breakLines, toGroups } from '../../src/core/lineBreak';
import { fontSizePxArb, mixedTextArb, monotoneMeasureFn } from './arbitraries';

describe('Property 88: balanced wrap is minimal', () => {
  it('one px narrower gives more lines', () => {
    fc.assert(
      fc.property(
        mixedTextArb,
        fontSizePxArb,
        monotoneMeasureFn,
        fc.double({ min: 2, max: 30, noNaN: true }),
        (c, size, measure, ems) => {
          const font = { sizePx: size, weight: 400 as const };
          const maxWidth = ems * size;
          const plain = breakLines(c.text, font, measure, { maxWidth });
          const balanced = breakLines(c.text, font, measure, { maxWidth, balanced: true });
          expect(balanced.length).toBe(plain.length);
          if (plain.length < 2) return;
          const w = balancedWidth(c.text, font, measure, maxWidth);
          expect(w).toBeLessThanOrEqual(maxWidth);
          const widest = Math.max(...toGroups(c.text).map((g) => measure(g.trimEnd(), font)));
          if (w === maxWidth || w - 1 < widest) return;
          expect(breakLines(c.text, font, measure, { maxWidth: w - 1 }).length).toBeGreaterThan(plain.length);
        },
      ),
      { numRuns: 100 },
    );
  });
});
