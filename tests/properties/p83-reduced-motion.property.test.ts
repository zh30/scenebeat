// Feature: scenebeat-scene-visuals, Property 83: Reduced motion has no transform
// For any Scene and elapsed time with Motion_Mode `reduced`, every element has
// `dy` 0, `scale` 1, `progress` 1, and no count-up text; the layer opacity
// equals `min(1, t / 200)`; the glow intensity is 1 with `dx` 0; the frame at
// Display_Duration has layer 1 for last and non-last Scenes alike.
// **Validates: Requirements 16.1, 16.2, 16.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evaluateFrame } from '../../src/core/sceneMotion';
import { durationAndElapsedArb, visualSceneArb } from './arbitraries';
import { planFor } from './scenePlanHelpers';

describe('Property 83: reduced motion has no transform', () => {
  it('fades one layer with no movement', () => {
    fc.assert(
      fc.property(visualSceneArb, durationAndElapsedArb, fc.boolean(), (scene, { durationMs, elapsedMs }, isLast) => {
        const { layout, plan } = planFor(scene, durationMs, isLast);
        const f = evaluateFrame(plan, layout, elapsedMs, 'reduced');
        expect(f.layer).toBeCloseTo(Math.min(1, elapsedMs / 200), 12);
        expect(f.glow).toEqual({ intensity: 1, dx: 0 });
        for (const s of f.elements) expect(s).toMatchObject({ opacity: 1, dy: 0, scale: 1, progress: 1, text: null });
        expect(evaluateFrame(plan, layout, durationMs, 'reduced').layer).toBe(1);
      }),
      { numRuns: 100 },
    );
  });
});
