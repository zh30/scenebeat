// Feature: scenebeat-webmcp, Property 107: Scene edits match the UI functions
// For any list of Automatic_Scenes (with repeated texts), any Scene_Overrides reconciled against
// it, any index inside or outside the list, any template, and any raw text (with line breaks,
// blanks, and the source text itself), editTemplate, editText, and resetEdit return the overrides
// that chooseTemplate, setEditedText, and resetSceneOverride return for the same Automatic_Scene,
// rank, and shown template; empty_text exactly when setEditedText reports an error, no_scene
// exactly when the index has no Scene; and changed is true exactly when the override entry for
// that Scene differs before and after, so the edited Storyboard built from the result differs
// from the one before exactly when changed is true.
// **Validates: Requirements 4.10, 4.11, 8.3, 8.4, 8.5, 8.8, 14.1**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildEditedStoryboard } from '../../src/core/editedStoryboard';
import {
  chooseTemplate,
  overrideKey,
  resetSceneOverride,
  setEditedText,
} from '../../src/core/overrides';
import { editTemplate, editText, resetEdit, type SceneEdit } from '../../src/core/sceneEdit';
import type { SceneOverride, SceneOverrides, Storyboard } from '../../src/core/types';
import { sceneEditCaseArb, type SceneEditCase } from './arbitraries';

function entryAt(overrides: SceneOverrides, key: string): SceneOverride | undefined {
  return Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : undefined;
}

/** Checks `changed` against the entry for the scene and against the edited Storyboard. */
function expectChanged(c: SceneEditCase, edit: SceneEdit & { kind: 'ok' }, key: string): void {
  const before = entryAt(c.overrides, key);
  const after = entryAt(edit.overrides, key);
  const entryDiffers =
    before === undefined || after === undefined
      ? before !== after
      : before.sourceText !== after.sourceText ||
        before.rank !== after.rank ||
        before.editedText !== after.editedText ||
        before.manualTemplate !== after.manualTemplate;
  expect(edit.changed).toBe(entryDiffers);
  const boardBefore: Storyboard = buildEditedStoryboard(c.auto, c.overrides);
  const boardAfter: Storyboard = buildEditedStoryboard(c.auto, edit.overrides);
  expect(JSON.stringify(boardAfter) !== JSON.stringify(boardBefore)).toBe(edit.changed);
}

describe('Property 107: Scene edits match the UI functions', () => {
  /**
   * **Validates: Requirements 4.10, 4.11, 8.3, 8.4, 8.5, 8.8, 14.1**
   */
  it('editTemplate, editText, and resetEdit give the UI overrides and changed flags', () => {
    fc.assert(
      fc.property(sceneEditCaseArb, (c) => {
        const ctx = { autos: c.autos, ranks: c.ranks, shown: c.shown, overrides: c.overrides };
        const auto = c.autos[c.index];
        const rank = c.ranks[c.index];
        const shown = c.shown[c.index];
        const tpl = editTemplate(ctx, c.index, c.template);
        const txt = editText(ctx, c.index, c.raw);
        const rst = resetEdit(ctx, c.index);

        if (auto === undefined || rank === undefined || shown === undefined) {
          expect(Number.isInteger(c.index) && c.index >= 0 && c.index < c.autos.length).toBe(false);
          expect(tpl).toEqual({ kind: 'no_scene' });
          expect(txt).toEqual({ kind: 'no_scene' });
          expect(rst).toEqual({ kind: 'no_scene' });
          return;
        }
        const key = overrideKey(auto.text, rank);

        // Template_Chip choice.
        expect(tpl.kind).toBe('ok');
        if (tpl.kind !== 'ok') return;
        expect(tpl.overrides).toEqual(
          chooseTemplate(c.overrides, auto, rank, shown.template, c.template),
        );
        expectChanged(c, tpl, key);

        // Text edit.
        const ui = setEditedText(c.overrides, auto, rank, c.raw);
        if (!ui.ok) {
          expect(txt).toEqual({ kind: 'empty_text' });
        } else {
          expect(txt.kind).toBe('ok');
          if (txt.kind !== 'ok') return;
          expect(txt.overrides).toEqual(ui.overrides);
          expectChanged(c, txt, key);
        }

        // Reset to automatic.
        expect(rst.kind).toBe('ok');
        if (rst.kind !== 'ok') return;
        expect(rst.overrides).toEqual(resetSceneOverride(c.overrides, key));
        expectChanged(c, rst, key);

        // Inputs are never mutated.
        expect(buildEditedStoryboard(c.auto, c.overrides).scenes).toEqual(c.shown);
      }),
      { numRuns: 100 },
    );
  });
});
