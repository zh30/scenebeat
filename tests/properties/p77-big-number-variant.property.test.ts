// Feature: scenebeat-scene-visuals, Property 77: Big-number variant precedence
// For any value generated from the currency, percent, multiplier,
// scaled-count, and plain families and any surrounding text, the detected
// variant equals the reference model of criteria 1.2 to 1.6 applied in the
// order currency, percent, multiplier, scaled-count, plain.
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { detectVariant } from '../../src/core/sceneVariant';
import { BIG_NUMBER_FAMILY_VARIANT, bigNumberCaseArb } from './arbitraries';

describe('Property 77: big-number variant precedence', () => {
  it('matches the family reference model', () => {
    fc.assert(
      fc.property(bigNumberCaseArb, (c) => {
        const v = detectVariant({ index: 0, text: c.text, template: 'big-number', durationMs: 3000, data: { value: c.value } });
        expect(v.template).toBe('big-number');
        if (v.template === 'big-number') {
          expect(v.variant).toBe(BIG_NUMBER_FAMILY_VARIANT[c.family]);
          expect(v.parts.prefix + v.parts.number + v.parts.suffix).toBe(c.value);
          expect(v.suffixText).toBe(c.family === 'multiplier-text' ? '×' : v.parts.suffix);
        }
      }),
      { numRuns: 100 },
    );
  });
});
