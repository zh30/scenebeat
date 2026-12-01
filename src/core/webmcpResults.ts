/**
 * Result_Shaper of the WebMCP Agent_Tools (scenebeat-webmcp, Requirements 4.8,
 * 4.9, 6, 7 to 12, 15.1, 15.2).
 *
 * Pure: builds every Tool_Result as fresh plain JSON data (`null`, booleans,
 * finite numbers, strings, arrays, plain objects) with `ok` as the first key and
 * exactly the fields of the design's tool results table. Only `get_storyboard`
 * carries transcript or Scene text; error messages come from a fixed table.
 */
import type { AspectRatioId } from './aspectRatio';
import type { ValidationError } from './types';
import type { AppSnapshot, SnapshotScene } from './webmcpSnapshot';
import { LIMITS } from './webmcpTools';
import type { ErrorCode, JsonObject } from './webmcpTools';

export type ToolSuccess = { ok: true } & JsonObject;
export type ToolError = { ok: false; error: { code: ErrorCode; message: string } } & JsonObject;
export type ToolResult = ToolSuccess | ToolError;

/** One fixed English sentence per code, at most 150 characters, never any transcript or Scene text. */
export const ERROR_MESSAGES: Readonly<Record<ErrorCode, string>> = Object.freeze({
  invalid_input: 'The input is not an object, has an unknown or missing field, or has a value of the wrong type.',
  out_of_range: 'The scene index is outside the storyboard; scene_count gives the number of scenes.',
  empty_text: 'The text must not be blank.',
  scene_changed: 'The scene text differs from expected_text; read get_storyboard again before editing.',
  no_scenes: 'There are no scenes; set a transcript first.',
  rendering: 'A video is rendering; wait until get_status reports the render phase idle, or call cancel_video_export.',
  presenting: 'A presentation is open; wait until it closes, or call stop_presentation.',
  confirmation_pending: 'A confirmation dialog is open; wait until the user answers it.',
  editing: 'The user is editing a scene; wait until get_status reports editing false.',
  video_unsupported: 'This browser cannot export video.',
  validation_failed: 'The storyboard did not pass validation; see problems.',
  user_declined: 'The user chose to keep the current transcript.',
  superseded: 'Another replace request took the place of this one before the user answered.',
  aborted: 'The call was cancelled before it finished.',
  internal_error: 'An unexpected error occurred inside the tool.',
});

const PROBLEM_LIMIT = 5;
const FIELD_NAME_LIMIT = LIMITS.nameLength;

function cut(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max);
}

/**
 * A finite number, or 0 for NaN and infinities, so a result always survives a
 * JSON round trip. `-0` becomes `0` (`+ 0`), since JSON writes it as `0`.
 */
function finite(n: number): number {
  return Number.isFinite(n) ? n + 0 : 0;
}

export function toolError(code: ErrorCode, extra?: JsonObject): ToolError {
  const result: ToolError = { ok: false, error: { code, message: ERROR_MESSAGES[code] } };
  if (extra !== undefined) {
    for (const key of Object.keys(extra)) {
      if (key === 'ok' || key === 'error') continue;
      const value = extra[key];
      if (value !== undefined) result[key] = value;
    }
  }
  return result;
}

/** `invalid_input` whose message names the offending field only (reduced to `[A-Za-z0-9_$]`, 30 characters). */
export function invalidInput(field: string): ToolError {
  const safe = cut(field.replace(/[^A-Za-z0-9_$]/g, ''), FIELD_NAME_LIMIT) || '$';
  const message =
    safe === '$'
      ? 'The input must be a JSON object with only the fields listed for this tool.'
      : `The input field "${safe}" is missing, not allowed, or has a value of the wrong type or out of bounds.`;
  return { ok: false, error: { code: 'invalid_input', message } };
}

export function sceneSummary(s: SnapshotScene): JsonObject {
  return {
    index: s.index,
    text: s.text,
    template: s.template,
    template_source: s.templateSource,
    duration_ms: s.durationMs,
    edited: s.edited,
  };
}

export function storyboardPage(
  scenes: readonly SnapshotScene[],
  start: number,
  limit: number,
): { scenes: JsonObject[]; next_start: number | null } {
  const from = Math.max(0, Math.floor(start));
  const size = Math.max(1, Math.floor(limit));
  if (from >= scenes.length) return { scenes: [], next_start: null };
  const end = Math.min(from + size, scenes.length);
  const page = scenes.slice(from, end).map(sceneSummary);
  return { scenes: page, next_start: end < scenes.length ? end : null };
}

// ---- Read_Tools -----------------------------------------------------------

export function getStoryboardResult(s: AppSnapshot, start: number, limit: number): ToolSuccess {
  const page = storyboardPage(s.scenes, start, limit);
  return {
    ok: true,
    scene_count: s.scenes.length,
    start,
    scenes: page.scenes,
    next_start: page.next_start,
  };
}

export function getSettingsResult(s: AppSnapshot): ToolSuccess {
  return {
    ok: true,
    aspect_ratio: s.aspectRatio,
    export_format: s.exportFormat,
    subtitle_format: s.subtitleFormat,
    video: s.video.supported
      ? { supported: true, container: s.video.container }
      : { supported: false, container: null },
  };
}

function currentIndexOf(s: AppSnapshot): number | null {
  return s.scenes.length > 0 ? s.currentIndex : null;
}

export function getStatusResult(s: AppSnapshot): ToolSuccess {
  const r = s.render;
  return {
    ok: true,
    scene_count: s.scenes.length,
    current_index: currentIndexOf(s),
    playing: s.playing,
    presentation:
      s.presentation === null ? null : { surface: s.presentation.surface, advance: s.presentation.advance },
    render:
      r.phase === 'idle'
        ? { phase: 'idle', last_notice: r.notice }
        : {
            phase: 'rendering',
            percent: Math.min(100, Math.max(0, finite(r.percent))),
            scene_number: finite(r.sceneNumber),
            scene_total: finite(r.sceneTotal),
          },
    confirmation_open: s.confirmationOpen,
    editing: s.editing,
  };
}

// ---- Write_Tools ----------------------------------------------------------

export function transcriptResult(status: 'replaced' | 'unchanged', sceneCount: number): ToolSuccess {
  return { ok: true, changed: status === 'replaced', status, scene_count: sceneCount };
}

/** No text: only the scene's position, template, source, duration, and edited flag. */
export function sceneEditResult(changed: boolean, scene: SnapshotScene): ToolSuccess {
  return {
    ok: true,
    changed,
    index: scene.index,
    template: scene.template,
    template_source: scene.templateSource,
    duration_ms: scene.durationMs,
    edited: scene.edited,
  };
}

export function ratioResult(changed: boolean, ratio: AspectRatioId): ToolSuccess {
  return { ok: true, changed, aspect_ratio: ratio };
}

/** select_scene, play, pause. */
export function playbackResult(changed: boolean, s: AppSnapshot): ToolSuccess {
  return { ok: true, changed, current_index: currentIndexOf(s), playing: s.playing };
}

export function presentationResult(
  surface: 'fullscreen' | 'overlay',
  advance: 'manual' | 'auto',
  index: number,
): ToolSuccess {
  return { ok: true, changed: true, surface, advance, current_index: index };
}

/** stop_presentation, cancel_video_export. */
export function changedResult(changed: boolean): ToolSuccess {
  return { ok: true, changed };
}

export function subtitleResult(fileName: string, format: 'srt' | 'vtt', cueCount: number): ToolSuccess {
  return { ok: true, changed: true, file_name: fileName, format, cue_count: cueCount };
}

export function storyboardFileResult(fileName: string, sceneCount: number): ToolSuccess {
  return { ok: true, changed: true, file_name: fileName, scene_count: sceneCount };
}

export function videoStartedResult(ratio: AspectRatioId, expectedSeconds: number): ToolSuccess {
  return {
    ok: true,
    changed: true,
    status: 'started',
    aspect_ratio: ratio,
    expected_seconds: finite(expectedSeconds),
  };
}

/** `validation_failed` with the first 5 problems, each message cut to 150 characters. */
export function validationFailedResult(problems: readonly ValidationError[]): ToolError {
  return toolError('validation_failed', {
    problems: problems.slice(0, PROBLEM_LIMIT).map((p) => ({
      path: p.path,
      message: cut(p.message, LIMITS.errorMessage),
    })),
  });
}

export function outOfRange(sceneCount: number): ToolError {
  return toolError('out_of_range', { scene_count: sceneCount });
}
