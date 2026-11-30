// Feature: scenebeat-scene-visuals, Property 82: Seamless scene boundaries
// For any non-last Scene and Display_Duration, the frame at elapsed 0 and the
// frame at the Display_Duration both have glow intensity 0 and opacity 0 on
// every element.
// **Validates: Requirements 12.9**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evaluateFrame } from '../../src/core/sceneMotion';
import { sceneDurationArb, visualSceneArb } from './arbitraries';
import { planFor } from './scenePlanHelpers';

describe('Property 82: seamless scene boundaries', () => {
  it('starts and ends non-last scenes empty', () => {
    fc.assert(
      fc.property(visualSceneArb, sceneDurationArb, (scene, d) => {
        const { layout, plan } = planFor(scene, d, false);
        for (const t of [0, d]) {
          const f = evaluateFrame(plan, layout, t, 'full');
          expect(f.glow.intensity).toBe(0);
          for (const s of f.elements) expect(s.opacity).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
