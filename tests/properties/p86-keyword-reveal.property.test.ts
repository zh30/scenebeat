// Feature: scenebeat-scene-visuals, Property 86: Keyword reveal order and timing
// For any keyword-highlight Scene and Display_Duration, reveals follow the
// first-occurrence order of the keywords that occur in the text, the first
// starts at 250 ms or later, consecutive starts are 140 to 300 ms apart, and
// the last reveal ends by the Settle_Time.
// **Validates: Requirements 5.5, 13.5, 13.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { EmphasisElement } from '../../src/core/sceneLayout';
import { keywordSceneArb, sceneDurationArb } from './arbitraries';
import { planFor } from './scenePlanHelpers';

describe('Property 86: keyword reveal order and timing', () => {
  it('reveals keywords in order inside the entrance', () => {
    fc.assert(
      fc.property(keywordSceneArb, sceneDurationArb, (c, d) => {
        const { variant, layout, plan } = planFor(c.scene, d, false);
        if (variant.template !== 'keyword-highlight') return;
        const firsts = [...variant.keywords].map((k) => c.scene.text.indexOf(k));
        expect([...firsts].sort((a, b) => a - b)).toEqual(firsts);
        expect(new Set(variant.keywords)).toEqual(new Set(c.occurring));
        const reveals = layout.elements
          .map((el, i) => ({ el, e: plan.entries[i] }))
          .filter((x): x is { el: EmphasisElement; e: (typeof plan.entries)[number] } => x.el.type === 'emphasis');
        expect(reveals.map((r) => r.el.keyword)).toEqual(reveals.map((_, i) => i));
        reveals.forEach((r, i) => {
          expect(r.e.startMs).toBeGreaterThanOrEqual(250);
          if (i > 0) {
            const gap = r.e.startMs - reveals[i - 1].e.startMs;
            expect(gap).toBeGreaterThanOrEqual(140);
            expect(gap).toBeLessThanOrEqual(300);
          }
          expect(r.e.startMs + r.e.durMs).toBeLessThanOrEqual(plan.settleMs + 1e-9);
        });
      }),
      { numRuns: 100 },
    );
  });
});
