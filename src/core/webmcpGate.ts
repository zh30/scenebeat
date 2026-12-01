// Tool_Gate: which Agent_Tools the current app state blocks (Requirement 5). Pure.
import type { AppSnapshot } from './webmcpSnapshot';
import { BLOCKED_TOOLS, EDITING_BLOCKED_TOOLS, NO_SCENES_BLOCKED_TOOLS, TOOL_NAMES } from './webmcpTools';
import type { ToolName } from './webmcpTools';

export type BlockCode = 'rendering' | 'presenting' | 'confirmation_pending' | 'editing' | 'no_scenes';

/** The parts of an App_Snapshot the gate reads. */
export interface GateView {
  rendering: boolean;
  presenting: boolean;
  confirmationOpen: boolean;
  editing: boolean;
  sceneCount: number;
}

/** Criterion 5.1: the Read_Tools, stop_presentation, and cancel_video_export (every tool without NOTE_BLOCKED). */
export const ALWAYS_ALLOWED: ReadonlySet<ToolName> = new Set<ToolName>(
  TOOL_NAMES.filter((name) => !BLOCKED_TOOLS.includes(name)),
);

/** Criterion 5.5 (the tools that carry NOTE_EDITING). */
export const EDITING_BLOCKED: ReadonlySet<ToolName> = new Set<ToolName>(EDITING_BLOCKED_TOOLS);

/** Criterion 5.6 (the tools that carry NOTE_NO_SCENES). */
export const NO_SCENES_BLOCKED: ReadonlySet<ToolName> = new Set<ToolName>(NO_SCENES_BLOCKED_TOOLS);

export function gateView(s: AppSnapshot): GateView {
  return {
    rendering: s.render.phase === 'rendering',
    presenting: s.presentation !== null,
    confirmationOpen: s.confirmationOpen,
    editing: s.editing,
    sceneCount: s.scenes.length,
  };
}

/** First blocking condition in the order rendering, presenting, confirmation_pending, editing, no_scenes, else null (criterion 5.7). */
export function gateTool(name: ToolName, v: GateView): BlockCode | null {
  if (ALWAYS_ALLOWED.has(name)) return null;
  if (v.rendering) return 'rendering';
  if (v.presenting) return 'presenting';
  if (v.confirmationOpen) return 'confirmation_pending';
  if (v.editing && EDITING_BLOCKED.has(name)) return 'editing';
  if (v.sceneCount === 0 && NO_SCENES_BLOCKED.has(name)) return 'no_scenes';
  return null;
}
