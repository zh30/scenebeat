// Feature: scenebeat-scene-list, Property 74: Choosing the shown template is a no-op
// For any transcript with Scene_Overrides (storyboardWithOverrides), any Scene position in it,
// and any Scene_Template t, with `current` the template of that Scene in
// applyOverrides(autos, overrides): when t === current, chooseTemplate(overrides, auto, rank,
// current, t) returns the same overrides object (toBe); otherwise it deep-equals
// setManualTemplate(overrides, auto, rank, t), and applying the result gives that Scene the
// template t with templateSource: 'manual', including when t equals the Template_Assigner
// result for its Effective_Text.
// **Validates: Requirements 3.5, 3.6**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { assignTemplate } from '../../src/core/assignTemplate';
import { applyOverrides, chooseTemplate, setManualTemplate } from '../../src/core/overrides';
import type { Scene, SceneOverrides, SceneTemplate } from '../../src/core/types';
import { liveKeyPairs, sceneTemplate, storyboardWithOverrides } from './arbitraries';

interface Case {
  autos: Scene[];
  index: number;
  rank: number;
  overrides: SceneOverrides;
  current: SceneTemplate;
  chosen: SceneTemplate;
}

const choiceCase: fc.Arbitrary<Case> = storyboardWithOverrides
  .filter(({ auto }) => auto.scenes.length > 0)
  .chain(({ auto, overrides }) => {
    const autos = auto.scenes;
    const pairs = liveKeyPairs(autos);
    const shown = applyOverrides(autos, overrides);
    return fc.integer({ min: 0, max: autos.length - 1 }).chain((index) => {
      const current = shown[index].template;
      const assigned = assignTemplate(shown[index].text).template;
      return fc
        .oneof(fc.constant(current), fc.constant(assigned), sceneTemplate)
        .map((chosen) => ({ autos, index, rank: pairs[index][1], overrides, current, chosen }));
    });
  });

describe('Property 74: Choosing the shown template is a no-op', () => {
  /**
   * **Validates: Requirements 3.5, 3.6**
   */
  it('same template keeps the overrides object; any other records a manual template', () => {
    fc.assert(
      fc.property(choiceCase, ({ autos, index, rank, overrides, current, chosen }) => {
        const auto = autos[index];
        const result = chooseTemplate(overrides, auto, rank, current, chosen);
        if (chosen === current) {
          expect(result).toBe(overrides);
          return;
        }
        expect(result).toEqual(setManualTemplate(overrides, auto, rank, chosen));
        const scene = applyOverrides(autos, result)[index];
        expect(scene.template).toBe(chosen);
        expect(scene.templateSource).toBe('manual');
      }),
      { numRuns: 100 },
    );
  });
});
