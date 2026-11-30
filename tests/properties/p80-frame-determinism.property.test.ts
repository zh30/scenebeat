// Feature: scenebeat-scene-visuals, Property 80: Frames are deterministic and identical for preview and export
// For any Scene, Aspect_Ratio, elapsed time, Motion_Mode, and `isLast` flag,
// two evaluations of the motion plan give equal Element_States, and two
// painter runs (a fresh painter and a painter that already painted other
// frames) on a recording context produce equal draw-call recordings after
// removing the first `setTransform` (the backing-store scale).
// **Validates: Requirements 12.1, 17.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evaluateFrame } from '../../src/core/sceneMotion';
import { createScenePainter } from '../../src/video/scenePainter';
import { createRecordingContext, withoutScale } from '../recordingContext';
import { aspectRatioIdArb, durationAndElapsedArb, motionModeArb, visualSceneArb } from './arbitraries';
import { planFor } from './scenePlanHelpers';

const tile = { createTile: () => ({}) as CanvasImageSource };

describe('Property 80: frames are deterministic and identical for preview and export', () => {
  it('paints the same calls for the same Frame_Input', () => {
    fc.assert(
      fc.property(
        visualSceneArb,
        aspectRatioIdArb,
        durationAndElapsedArb,
        motionModeArb,
        fc.boolean(),
        fc.double({ min: 0.1, max: 2, noNaN: true }),
        (scene, ratio, { durationMs, elapsedMs }, mode, isLast, scale) => {
          const { layout, plan } = planFor(scene, durationMs, isLast, ratio);
          expect(evaluateFrame(plan, layout, elapsedMs, mode)).toEqual(evaluateFrame(plan, layout, elapsedMs, mode));
          const src = { layout, plan, template: scene.template };
          const fresh = createRecordingContext();
          createScenePainter(tile).paint(fresh.ctx, src, elapsedMs, mode, 1);
          const used = createScenePainter(tile);
          const warm = createRecordingContext();
          used.paint(warm.ctx, src, durationMs, 'full', 1);
          used.paint(warm.ctx, src, 0, 'reduced', 1);
          warm.reset();
          used.paint(warm.ctx, src, elapsedMs, mode, scale);
          expect(withoutScale(warm.calls)).toEqual(withoutScale(fresh.calls));
        },
      ),
      { numRuns: 100 },
    );
  });
});
