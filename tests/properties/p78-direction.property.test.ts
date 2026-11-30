// Feature: scenebeat-scene-visuals, Property 78: Direction follows the word model
// For any text built from random Up_Words, Down_Words, comparatives followed or
// not by `than`, and filler (English and Chinese), `detectDirection` equals the
// reference model: `up` with an Up_Word and no Down_Word, `down` with a
// Down_Word and no Up_Word, otherwise `none`.
// **Validates: Requirements 2.2, 2.3, 2.4, 2.5, 2.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { detectDirection } from '../../src/core/direction';
import { directionCaseArb } from './arbitraries';

describe('Property 78: direction follows the word model', () => {
  it('equals the reference model', () => {
    fc.assert(
      fc.property(directionCaseArb, ({ tokens, text }) => {
        const up = tokens.some((t) => t.effect === 'up');
        const down = tokens.some((t) => t.effect === 'down');
        const expected = up && !down ? 'up' : down && !up ? 'down' : 'none';
        expect(detectDirection(text)).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });
});
