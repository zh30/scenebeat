// Feature: scenebeat-webmcp, Property 106: Gate table
// For any tool name and any gate view (`rendering`, `presenting`, `confirmationOpen`,
// `editing` booleans and a scene count of 0 to 30), `gateTool` returns the first of
// `rendering`, `presenting`, `confirmation_pending`, `editing`, `no_scenes` that applies
// to that tool according to a reference table of criteria 5.1 to 5.6, and `null` when
// none applies; the Read_Tools, `stop_presentation`, and `cancel_video_export` return
// `null` for every view.
// **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.9**
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { gateTool } from '../../src/core/webmcpGate';
import type { BlockCode, GateView } from '../../src/core/webmcpGate';
import { gateViewArb, toolNameArb } from './arbitraries';

// Reference table, written from requirements.md (not imported from webmcpTools).

/** Criterion 5.1: the Read_Tools, stop_presentation, and cancel_video_export. */
const ALWAYS_ALLOWED_REF: ReadonlySet<string> = new Set([
  'get_storyboard',
  'get_settings',
  'get_status',
  'stop_presentation',
  'cancel_video_export',
]);

/** Criterion 5.5. */
const EDITING_REF: ReadonlySet<string> = new Set([
  'set_transcript',
  'load_sample',
  'clear_transcript',
  'set_scene_template',
  'set_scene_text',
  'reset_scene',
  'set_aspect_ratio',
  'select_scene',
  'play',
  'start_presentation',
]);

/** Criterion 5.6. */
const NO_SCENES_REF: ReadonlySet<string> = new Set([
  'set_scene_template',
  'set_scene_text',
  'reset_scene',
  'select_scene',
  'play',
  'start_presentation',
  'export_subtitles',
  'export_storyboard_json',
  'start_video_export',
]);

/** Criterion 5.7: the first applicable condition in the fixed order. */
function referenceGate(name: string, v: GateView): BlockCode | null {
  if (ALWAYS_ALLOWED_REF.has(name)) return null;
  const applies: [BlockCode, boolean][] = [
    ['rendering', v.rendering],
    ['presenting', v.presenting],
    ['confirmation_pending', v.confirmationOpen],
    ['editing', v.editing && EDITING_REF.has(name)],
    ['no_scenes', v.sceneCount === 0 && NO_SCENES_REF.has(name)],
  ];
  const first = applies.find(([, holds]) => holds);
  return first ? first[0] : null;
}

describe('Property 106: Gate table', () => {
  it('gateTool matches the reference table of criteria 5.1 to 5.7', () => {
    fc.assert(
      fc.property(toolNameArb, gateViewArb, (name, view) => {
        expect(gateTool(name, view)).toBe(referenceGate(name, view));
        if (ALWAYS_ALLOWED_REF.has(name)) expect(gateTool(name, view)).toBeNull();
      }),
      { numRuns: 100 },
    );
  });
});
