import { chooseTemplate, overrideKey, resetSceneOverride, setEditedText } from './overrides';
import type { Scene, SceneOverride, SceneOverrides, SceneTemplate } from './types';

/** What a scene edit needs: the Automatic_Scenes, their ranks, the shown scenes, and the overrides. */
export interface SceneEditContext {
  /** Automatic_Scenes. */
  autos: readonly Scene[];
  /** occurrenceRanks of the automatic texts. */
  ranks: readonly number[];
  /** Edited Storyboard scenes. */
  shown: readonly Scene[];
  overrides: SceneOverrides;
}

export type SceneEdit =
  | { kind: 'no_scene' }
  | { kind: 'empty_text' }
  | { kind: 'ok'; overrides: SceneOverrides; changed: boolean };

const NO_SCENE: SceneEdit = { kind: 'no_scene' };

/** The Automatic_Scene at `index` and its Occurrence_Rank, or undefined when there is none. */
function target(c: SceneEditContext, index: number): { auto: Scene; rank: number } | undefined {
  const auto = c.autos[index];
  const rank = c.ranks[index];
  if (auto === undefined || rank === undefined) return undefined;
  return { auto, rank };
}

function entryAt(overrides: SceneOverrides, key: string): SceneOverride | undefined {
  return Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : undefined;
}

function sameEntry(a: SceneOverride | undefined, b: SceneOverride | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return (
    a.sourceText === b.sourceText &&
    a.rank === b.rank &&
    a.editedText === b.editedText &&
    a.manualTemplate === b.manualTemplate
  );
}

/** Template choice from the Template_Chip (chooseTemplate against the shown template). */
export function editTemplate(c: SceneEditContext, index: number, template: SceneTemplate): SceneEdit {
  const t = target(c, index);
  const shown = c.shown[index];
  if (t === undefined || shown === undefined) return NO_SCENE;
  const next = chooseTemplate(c.overrides, t.auto, t.rank, shown.template, template);
  return { kind: 'ok', overrides: next, changed: next !== c.overrides };
}

/** Text edit (setEditedText); `changed` compares the entry for the scene before and after. */
export function editText(c: SceneEditContext, index: number, raw: string): SceneEdit {
  const t = target(c, index);
  if (t === undefined) return NO_SCENE;
  const result = setEditedText(c.overrides, t.auto, t.rank, raw);
  if (!result.ok) return { kind: 'empty_text' };
  const key = overrideKey(t.auto.text, t.rank);
  const changed = !sameEntry(entryAt(c.overrides, key), entryAt(result.overrides, key));
  return { kind: 'ok', overrides: result.overrides, changed };
}

/** Reset to automatic (resetSceneOverride at the scene's key). */
export function resetEdit(c: SceneEditContext, index: number): SceneEdit {
  const t = target(c, index);
  if (t === undefined) return NO_SCENE;
  const next = resetSceneOverride(c.overrides, overrideKey(t.auto.text, t.rank));
  return { kind: 'ok', overrides: next, changed: next !== c.overrides };
}
