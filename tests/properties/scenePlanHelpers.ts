// Shared helpers for the scene-visuals motion properties (not a test file).
import type { AspectRatioId } from '../../src/core/aspectRatio';
import { layoutScene } from '../../src/core/sceneLayout';
import { buildMotionPlan } from '../../src/core/sceneMotion';
import { detectVariant } from '../../src/core/sceneVariant';
import type { Scene } from '../../src/core/types';
import { fallbackMeasure } from '../../src/video/measure';

export function planFor(scene: Scene, durationMs: number, isLast: boolean, ratio: AspectRatioId = '16:9') {
  const s = { ...scene, durationMs };
  const variant = detectVariant(s);
  const layout = layoutScene(s, variant, ratio, fallbackMeasure);
  return { scene: s, variant, layout, plan: buildMotionPlan(layout, variant, s.index, durationMs, isLast) };
}
