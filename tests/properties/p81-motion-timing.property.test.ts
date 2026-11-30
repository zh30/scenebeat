// Feature: scenebeat-scene-visuals, Property 81: Motion timing budget
// For any Scene and Display_Duration in [2000, 8000], in `full` mode: the first
// entrance starts at 0 ms and every non-reveal start is at most 700 ms;
// consecutive starts of one sequence differ by 60 to 140 ms or are equal;
// entrance durations are 300 to 600 ms (240 to 400 ms for keyword reveals);
// every entrance ends by the Settle_Time; every element is at its final state
// from the Settle_Time to the Exit_Start; entrances use only Ease_Out_Curves;
// scale starts at 0.9 or more and offsets at 40 px or less; overshoot only on
// the mark and the marker; the exit lies in the last 240 ms of non-last
// Scenes only; main text lines reach opacity 0.9 by `min(900, settle)` ms; the
// Count_Up, when present, starts with the value entrance and ends by the Settle_Time.
// **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 13.1, 13.7, 14.1, 14.2, 15.1, 15.2, 15.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evaluateFrame } from '../../src/core/sceneMotion';
import { sceneDurationArb, visualSceneArb } from './arbitraries';
import { planFor } from './scenePlanHelpers';

const EASE_OUT = new Set(['expoOut', 'quartOut', 'popOut']);

describe('Property 81: motion timing budget', () => {
  it('holds for every scene and duration', () => {
    fc.assert(
      fc.property(visualSceneArb, sceneDurationArb, fc.boolean(), fc.integer({ min: 0, max: 100 }), (scene, d, isLast, frac) => {
        const { layout, plan } = planFor(scene, d, isLast);
        const S = plan.settleMs;
        const seq = plan.entries.filter((e) => !e.reveal);
        if (seq.length > 0) expect(seq[0].startMs).toBe(0);
        seq.forEach((e, i) => {
          expect(e.startMs).toBeLessThanOrEqual(700);
          if (i > 0) {
            const diff = e.startMs - seq[i - 1].startMs;
            expect(diff === 0 || (diff >= 60 && diff <= 140)).toBe(true);
          }
          expect(e.durMs).toBeGreaterThanOrEqual(300);
          expect(e.durMs).toBeLessThanOrEqual(600);
        });
        for (const e of plan.entries) {
          if (e.reveal) {
            expect(e.durMs).toBeGreaterThanOrEqual(240);
            expect(e.durMs).toBeLessThanOrEqual(400);
          }
          expect(e.startMs + e.durMs).toBeLessThanOrEqual(S + 1e-9);
          expect(EASE_OUT.has(e.ease)).toBe(true);
          expect(e.fromScale).toBeGreaterThanOrEqual(0.9);
          expect(Math.abs(e.fromDy)).toBeLessThanOrEqual(40);
          if (e.ease === 'popOut') expect(e.kind).toBe('pop');
        }
        if (isLast) expect(plan.exitStartMs).toBeNull();
        else expect(plan.exitStartMs).toBe(d - 240);
        // Hold: final state from S to the Exit_Start.
        const holdEnd = plan.exitStartMs ?? d;
        const t = S + ((holdEnd - S) * frac) / 100;
        const f = evaluateFrame(plan, layout, t, 'full');
        f.elements.forEach((s) => {
          expect(s.opacity).toBeCloseTo(1, 9);
          expect(s.dy).toBeCloseTo(0, 9);
          expect(s.scale).toBeCloseTo(1, 9);
          expect(s.progress).toBeCloseTo(1, 9);
          expect(s.text).toBeNull();
        });
        // Main text reaches 0.9 by min(900, S).
        const early = evaluateFrame(plan, layout, Math.min(900, S), 'full');
        layout.elements.forEach((el, i) => {
          if (el.type === 'value' || (el.type === 'text' && ['hero', 'quote', 'statement'].includes(el.role))) {
            expect(early.elements[i].opacity).toBeGreaterThanOrEqual(0.9);
          }
        });
        if (plan.countUp) {
          expect(plan.countUp.startMs).toBe(plan.entries[plan.countUp.elementIndex].startMs);
          expect(plan.countUp.startMs + plan.countUp.durMs).toBeLessThanOrEqual(S + 1e-9);
        }
        // Glow drift stays within 3% of the width.
        expect(Math.abs(evaluateFrame(plan, layout, d, 'full').glow.dx)).toBeLessThanOrEqual(0.03 * layout.width + 1e-9);
      }),
      { numRuns: 100 },
    );
  });
});
