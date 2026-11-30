import { useMemo } from 'react';
import type { AspectRatioId } from '../core/aspectRatio';
import { layoutScene, type MeasureText, type SceneLayout } from '../core/sceneLayout';
import { buildMotionPlan } from '../core/sceneMotion';
import { detectVariant } from '../core/sceneVariant';
import type { Scene, Storyboard } from '../core/types';
import type { PaintSource } from '../video/scenePainter';

/** What a canvas stage needs to paint the current Scene. */
export interface StageSource {
  /** The current Scene, or `undefined` when the storyboard is empty. */
  scene: Scene | undefined;
  /** Clamped zero-based index of the current Scene (0 when empty). */
  current: number;
  /** Number of Scenes in the storyboard. */
  total: number;
  /** Layout and paint source; `source` is null when the motion plan failed, the whole value null when the layout failed. */
  built: { layout: SceneLayout; source: PaintSource | null } | null;
  /** Identity of the current Scene; changes when the Scene or the storyboard is rebuilt. */
  sceneId: string;
}

/**
 * Shared stage source for the Player and the Presentation_Surface
 * (presenter-mode Requirements 3.1, 10.4): one code path for the index clamp,
 * the variant, layout, and motion plan, and the `sceneId`, so both stages
 * paint equal frames for equal inputs.
 */
export function useStageSource(
  storyboard: Storyboard,
  index: number,
  ratio: AspectRatioId,
  measure: MeasureText,
): StageSource {
  const total = storyboard.scenes.length;
  const isEmpty = total === 0;
  const current = isEmpty ? 0 : Math.min(Math.max(0, index), total - 1);
  const scene = isEmpty ? undefined : storyboard.scenes[current];

  const isLast = !isEmpty && current === total - 1;
  // Variant, layout, and motion plan once per scene and ratio (Requirements 6.6, 19.4);
  // a failure shows the Fallback_View for that scene.
  const built = useMemo((): { layout: SceneLayout; source: PaintSource | null } | null => {
    if (!scene) return null;
    try {
      const variant = detectVariant(scene);
      const layout = layoutScene(scene, variant, ratio, measure);
      try {
        const plan = buildMotionPlan(layout, variant, scene.index, scene.durationMs, isLast);
        return { layout, source: { layout, plan, template: scene.template } };
      } catch {
        return { layout, source: null };
      }
    } catch {
      return null;
    }
  }, [scene, ratio, measure, isLast]);
  const sceneId = scene ? `${current}|${scene.template}|${scene.durationMs}|${storyboard.createdAt}|${scene.text}` : '';

  return { scene, current, total, built, sceneId };
}
