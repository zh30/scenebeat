// Feature: scenebeat-webmcp, Property 109: Results are plain, closed, and free of transcript text
// For any App_Snapshot (scene texts that contain a unique marker string, any states)
// and any outcome of any tool, every Tool_Result from the Result_Shaper contains only
// `null`, booleans, finite numbers, strings, arrays, and plain objects, equals itself
// after `JSON.parse(JSON.stringify(result))`, has exactly the field names listed for
// that tool and outcome, has an error `message` of at most 150 characters from the
// fixed message table, and contains the marker string only in the result of
// `get_storyboard`.
// **Validates: Requirements 4.8, 4.9, 15.1, 15.2**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatExportFilename, formatSubtitleFilename } from '../../src/core/exportFilename';
import { validateStoryboard } from '../../src/core/validate';
import {
  ERROR_MESSAGES,
  changedResult,
  getSettingsResult,
  getStatusResult,
  getStoryboardResult,
  invalidInput,
  outOfRange,
  playbackResult,
  presentationResult,
  ratioResult,
  sceneEditResult,
  storyboardFileResult,
  subtitleResult,
  toolError,
  transcriptResult,
  validationFailedResult,
  videoStartedResult,
  type ToolResult,
} from '../../src/core/webmcpResults';
import type { ErrorCode } from '../../src/core/webmcpTools';
import { appSnapshotCaseArb, pageLimitArb, WEBMCP_MARKER } from './arbitraries';

const ERROR_CODES = Object.keys(ERROR_MESSAGES) as ErrorCode[];
const INVALID_INPUT_MESSAGE =
  /^(The input must be a JSON object with only the fields listed for this tool\.|The input field "[A-Za-z0-9_$]{1,30}" is missing, not allowed, or has a value of the wrong type or out of bounds\.)$/;

/** Throws unless `v` holds only null, booleans, finite numbers, strings, arrays, and plain objects. */
function assertPlain(v: unknown, path: string): void {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`${path}: non-finite number`);
    return;
  }
  if (Array.isArray(v)) {
    if (Object.getPrototypeOf(v) !== Array.prototype) throw new Error(`${path}: exotic array`);
    v.forEach((item, i) => assertPlain(item, `${path}[${i}]`));
    return;
  }
  if (typeof v === 'object') {
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) throw new Error(`${path}: not a plain object`);
    if (Object.getOwnPropertySymbols(v).length > 0) throw new Error(`${path}: symbol keys`);
    for (const [k, item] of Object.entries(v)) assertPlain(item, `${path}.${k}`);
    return;
  }
  throw new Error(`${path}: ${typeof v} is not JSON-plain`);
}

interface Case {
  tool: string;
  result: ToolResult;
  keys: string[];
  /** Only get_storyboard may carry Scene text. */
  mayHoldMarker: boolean;
}

const errorKeys = (code: ErrorCode): string[] =>
  code === 'out_of_range'
    ? ['ok', 'error', 'scene_count']
    : code === 'validation_failed'
      ? ['ok', 'error', 'problems']
      : ['ok', 'error'];

describe('Property 109: Results are plain, closed, and free of transcript text', () => {
  it('every Tool_Result is plain JSON with exactly its fields, and only get_storyboard holds Scene text', () => {
    fc.assert(
      fc.property(
        appSnapshotCaseArb,
        fc.nat({ max: 40 }),
        pageLimitArb,
        fc.boolean(),
        fc.oneof(fc.double(), fc.integer({ min: 0, max: 300 })),
        fc.integer({ min: 0, max: 4_102_444_800_000 }),
        fc.oneof(fc.string({ maxLength: 60 }), fc.constant(`text${WEBMCP_MARKER}`), fc.constant('')),
        ({ snapshot, marker }, start, limit, changed, seconds, time, field) => {
          const date = new Date(time);
          const n = snapshot.scenes.length;
          const scene = n > 0 ? snapshot.scenes[Math.min(start, n - 1)] : null;
          // Real validator problems for a broken storyboard that holds the marked texts.
          const problems = validateStoryboard({
            version: '1.1',
            createdAt: date.toISOString(),
            sceneCount: n + 1,
            scenes: snapshot.scenes.map((s, i) => ({
              index: i + 1,
              text: s.text,
              template: s.template,
              templateSource: s.templateSource,
              durationMs: 1,
              data: {},
            })),
          });

          const cases: Case[] = [
            {
              tool: 'get_storyboard',
              result: getStoryboardResult(snapshot, start, limit),
              keys: ['ok', 'scene_count', 'start', 'scenes', 'next_start'],
              mayHoldMarker: true,
            },
            {
              tool: 'get_settings',
              result: getSettingsResult(snapshot),
              keys: ['ok', 'aspect_ratio', 'export_format', 'subtitle_format', 'video'],
              mayHoldMarker: false,
            },
            {
              tool: 'get_status',
              result: getStatusResult(snapshot),
              keys: ['ok', 'scene_count', 'current_index', 'playing', 'presentation', 'render', 'confirmation_open', 'editing'],
              mayHoldMarker: false,
            },
            ...(['replaced', 'unchanged'] as const).map((status) => ({
              tool: 'set_transcript',
              result: transcriptResult(status, n),
              keys: ['ok', 'changed', 'status', 'scene_count'],
              mayHoldMarker: false,
            })),
            ...(scene === null
              ? []
              : [
                  {
                    tool: 'set_scene_text',
                    result: sceneEditResult(changed, scene),
                    keys: ['ok', 'changed', 'index', 'template', 'template_source', 'duration_ms', 'edited'],
                    mayHoldMarker: false,
                  },
                ]),
            {
              tool: 'set_aspect_ratio',
              result: ratioResult(changed, snapshot.aspectRatio),
              keys: ['ok', 'changed', 'aspect_ratio'],
              mayHoldMarker: false,
            },
            {
              tool: 'select_scene',
              result: playbackResult(changed, snapshot),
              keys: ['ok', 'changed', 'current_index', 'playing'],
              mayHoldMarker: false,
            },
            {
              tool: 'start_presentation',
              result: presentationResult(changed ? 'fullscreen' : 'overlay', changed ? 'manual' : 'auto', snapshot.currentIndex),
              keys: ['ok', 'changed', 'surface', 'advance', 'current_index'],
              mayHoldMarker: false,
            },
            { tool: 'stop_presentation', result: changedResult(changed), keys: ['ok', 'changed'], mayHoldMarker: false },
            {
              tool: 'export_subtitles',
              result: subtitleResult(formatSubtitleFilename(date, snapshot.subtitleFormat), snapshot.subtitleFormat, n),
              keys: ['ok', 'changed', 'file_name', 'format', 'cue_count'],
              mayHoldMarker: false,
            },
            {
              tool: 'export_storyboard_json',
              result: storyboardFileResult(formatExportFilename(date), n),
              keys: ['ok', 'changed', 'file_name', 'scene_count'],
              mayHoldMarker: false,
            },
            {
              tool: 'start_video_export',
              result: videoStartedResult(snapshot.aspectRatio, seconds),
              keys: ['ok', 'changed', 'status', 'aspect_ratio', 'expected_seconds'],
              mayHoldMarker: false,
            },
            ...ERROR_CODES.filter((c) => c !== 'out_of_range' && c !== 'validation_failed').map((code) => ({
              tool: `error:${code}`,
              result: toolError(code),
              keys: errorKeys(code),
              mayHoldMarker: false,
            })),
            { tool: 'error:out_of_range', result: outOfRange(n), keys: errorKeys('out_of_range'), mayHoldMarker: false },
            {
              tool: 'error:validation_failed',
              result: validationFailedResult(problems),
              keys: errorKeys('validation_failed'),
              mayHoldMarker: false,
            },
            { tool: 'error:invalid_input', result: invalidInput(field), keys: ['ok', 'error'], mayHoldMarker: false },
          ];

          for (const c of cases) {
            assertPlain(c.result, c.tool);
            const json = JSON.stringify(c.result);
            expect(JSON.parse(json), c.tool).toEqual(c.result);
            expect(Object.keys(c.result), c.tool).toEqual(c.keys);
            expect(c.result.ok, c.tool).toBe(c.tool.startsWith('error:') ? false : true);
            if (!c.mayHoldMarker) expect(json.includes(marker), c.tool).toBe(false);

            if (c.result.ok === false) {
              const error = c.result.error;
              expect(Object.keys(error), c.tool).toEqual(['code', 'message']);
              expect(error.message.length, c.tool).toBeLessThanOrEqual(150);
              // invalid_input may name the offending field; every other message is the table entry.
              const fixed = error.message === ERROR_MESSAGES[error.code];
              if (error.code === 'invalid_input' && !fixed) expect(error.message, c.tool).toMatch(INVALID_INPUT_MESSAGE);
              else expect(fixed, c.tool).toBe(true);
            }
          }

          // Nested shapes of the read results and the problem list.
          const page = cases[0].result;
          for (const s of page.scenes as Record<string, unknown>[]) {
            expect(Object.keys(s)).toEqual(['index', 'text', 'template', 'template_source', 'duration_ms', 'edited']);
          }
          const settings = cases[1].result;
          expect(Object.keys(settings.video as object)).toEqual(['supported', 'container']);
          const status = cases[2].result;
          const render = status.render as Record<string, unknown>;
          expect(Object.keys(render)).toEqual(
            render.phase === 'idle' ? ['phase', 'last_notice'] : ['phase', 'percent', 'scene_number', 'scene_total'],
          );
          if (status.presentation !== null) {
            expect(Object.keys(status.presentation as object)).toEqual(['surface', 'advance']);
          }
          const failed = cases.find((c) => c.tool === 'error:validation_failed')!.result;
          const listed = failed.problems as Record<string, unknown>[];
          expect(listed.length).toBe(Math.min(5, problems.length));
          for (const p of listed) {
            expect(Object.keys(p)).toEqual(['path', 'message']);
            expect((p.message as string).length).toBeLessThanOrEqual(150);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
