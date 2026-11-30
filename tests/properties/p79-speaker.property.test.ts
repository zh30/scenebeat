// Feature: scenebeat-scene-visuals, Property 79: Speaker round trip
// For any accepted Speaker `S`, verb `V`, modifier `M`, and quote `Q`, the
// texts `S V, "Q"`, `"Q," S V.`, and `S<M>V：「Q」` yield Speaker `S`; for any
// pronoun in place of `S`, no Speaker is returned; a returned Speaker is always
// a substring of the Effective_Text outside the quotation.
// **Validates: Requirements 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { findQuote } from '../../src/core/assignTemplate';
import { findSpeaker } from '../../src/core/speaker';
import { speakerCaseArb } from './arbitraries';

describe('Property 79: speaker round trip', () => {
  it('returns the generated Speaker, or null for pronouns', () => {
    fc.assert(
      fc.property(speakerCaseArb, (c) => {
        const q = findQuote(c.text);
        expect(q).not.toBeNull();
        if (q === null) return;
        const speaker = findSpeaker(c.text, q);
        expect(speaker).toBe(c.expected);
        if (speaker !== null) {
          const outside = c.text.slice(0, q.start) + '\u0000' + c.text.slice(q.end);
          expect(outside.includes(speaker)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});
