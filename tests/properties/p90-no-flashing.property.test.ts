// Feature: scenebeat-scene-visuals, Property 90: No flashing
// For any Scene and Display_Duration, sampling the motion every 1000/60 ms
// shows no element whose opacity goes from at most 0.2 to at least 0.8 and
// back to at most 0.2 more than once in any 1000 ms window, and no periodic
// term has a period under 2000 ms.
// **Validates: Requirements 15.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evaluateFrame, HALO_PERIOD_MS } from '../../src/core/sceneMotion';
import { sceneDurationArb, visualSceneArb } from './arbitraries';
import { planFor } from './scenePlanHelpers';

describe('Property 90: no flashing', () => {
  it('has at most one flash per element and no fast periodic motion', () => {
    expect(HALO_PERIOD_MS).toBeGreaterThanOrEqual(2000);
    fc.assert(
      fc.property(visualSceneArb, sceneDurationArb, fc.boolean(), (scene, d, isLast) => {
        const { layout, plan } = planFor(scene, d, isLast);
        const step = 1000 / 60;
        const series: number[][] = layout.elements.map(() => []);
        const glow: number[] = [];
        for (let t = 0; t <= d; t += step) {
          const f = evaluateFrame(plan, layout, t, 'full');
          f.elements.forEach((s, i) => series[i].push(s.opacity));
          glow.push(f.glow.intensity);
        }
        const flashes = (xs: number[]) => {
          let state: 'low' | 'high' | null = null;
          let count = 0;
          for (const x of xs) {
            if (x <= 0.2) {
              if (state === 'high') count += 1;
              state = 'low';
            } else if (x >= 0.8 && state === 'low') state = 'high';
          }
          return count;
        };
        for (const xs of [...series, glow]) expect(flashes(xs)).toBeLessThanOrEqual(1);
      }),
      { numRuns: 100 },
    );
  });
});
