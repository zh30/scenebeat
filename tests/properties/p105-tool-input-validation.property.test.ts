// Feature: scenebeat-webmcp, Property 105: Input validation model
// For any tool name and any value (objects with generated fields of the right and
// wrong types, extra and prototype keys, fractions, `NaN`, infinities, numeric
// strings, booleans, strings of 0 to 200,001 code units, enum values inside and
// outside their sets, `null`, arrays, scalars, `undefined`, and JSON strings of such
// objects, valid and malformed), `validateInput` does not throw, and returns
// `ok: true` with a typed input exactly when a reference implementation of the field
// rules accepts the value; otherwise it returns `ok: false` with a `field` of at most
// 30 characters made only of `[A-Za-z0-9_$]`; for accepted input, the returned object
// contains every required field and no key outside the tool's fields, and defaults
// are applied for `start`, `limit`, and `advance`.
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { validateInput } from '../../src/core/webmcpInput';
import type { ToolName } from '../../src/core/webmcpTools';
import { toolInputCaseArb } from './arbitraries';

// ---- Reference field rules (criteria 3.1 to 3.3, 4.4, 4.5), written out by hand ----

type RefField =
  | { name: string; kind: 'integer'; min: number; max?: number; required: boolean; default?: number }
  | { name: string; kind: 'string'; maxLength: number; required: boolean }
  | { name: string; kind: 'enum'; values: readonly string[]; required: boolean; default?: string };

const TEMPLATES = ['quote', 'timeline', 'big-number', 'keyword-highlight'];
const RATIOS = ['16:9', '9:16', '1:1', '4:5'];
const index: RefField = { name: 'index', kind: 'integer', min: 0, required: true };
const expectedText: RefField = { name: 'expected_text', kind: 'string', maxLength: 2000, required: false };

const REFERENCE: Record<ToolName, readonly RefField[]> = {
  get_storyboard: [
    { name: 'start', kind: 'integer', min: 0, required: false, default: 0 },
    { name: 'limit', kind: 'integer', min: 1, max: 25, required: false, default: 10 },
  ],
  get_settings: [],
  get_status: [],
  set_transcript: [{ name: 'text', kind: 'string', maxLength: 200_000, required: true }],
  load_sample: [],
  clear_transcript: [],
  set_scene_template: [index, { name: 'template', kind: 'enum', values: TEMPLATES, required: true }, expectedText],
  set_scene_text: [index, { name: 'text', kind: 'string', maxLength: 2000, required: true }, expectedText],
  reset_scene: [index, expectedText],
  set_aspect_ratio: [{ name: 'ratio', kind: 'enum', values: RATIOS, required: true }],
  select_scene: [index],
  play: [],
  pause: [],
  start_presentation: [
    { name: 'advance', kind: 'enum', values: ['manual', 'auto'], required: false, default: 'manual' },
  ],
  stop_presentation: [],
  export_subtitles: [{ name: 'format', kind: 'enum', values: ['srt', 'vtt'], required: false }],
  export_storyboard_json: [],
  start_video_export: [],
  cancel_video_export: [],
};

type RefResult = { ok: true; input: Record<string, unknown> } | { ok: false; field: string };

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

function isObjectLike(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function accepts(f: RefField, v: unknown): boolean {
  if (f.kind === 'integer') {
    if (typeof v !== 'number' || !Number.isInteger(v)) return false;
    if (Math.abs(v) > Number.MAX_SAFE_INTEGER) return false;
    return v >= f.min && (f.max === undefined || v <= f.max);
  }
  if (f.kind === 'string') return typeof v === 'string' && v.length <= f.maxLength;
  return typeof v === 'string' && f.values.includes(v);
}

function reference(name: ToolName, raw: unknown): RefResult {
  let source: unknown = raw;
  if (raw === undefined) source = {};
  else if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      return { ok: false, field: '$' };
    }
  }
  if (!isObjectLike(source)) return { ok: false, field: '$' };

  const fields = REFERENCE[name];
  const names = fields.map((f) => f.name);
  for (const key of Object.keys(source)) {
    if (!names.includes(key)) return { ok: false, field: key.replace(/[^A-Za-z0-9_]/g, '').slice(0, 30) };
  }
  const input: Record<string, unknown> = {};
  for (const f of fields) {
    if (!own(source, f.name)) {
      if (f.required) return { ok: false, field: f.name };
      if (f.kind !== 'string' && f.default !== undefined) input[f.name] = f.default;
      continue;
    }
    const v = source[f.name];
    if (!accepts(f, v)) return { ok: false, field: f.name };
    input[f.name] = v;
  }
  return { ok: true, input };
}

describe('Property 105: Input validation model', () => {
  it('validateInput agrees with the reference field rules and never throws', () => {
    fc.assert(
      fc.property(toolInputCaseArb, ({ name, raw }) => {
        let result: ReturnType<typeof validateInput>;
        expect(() => {
          result = validateInput(name, raw);
        }).not.toThrow();
        const actual = result!;
        const expected = reference(name, raw);

        expect(actual.ok).toBe(expected.ok);
        if (!actual.ok) {
          expect(actual.field.length).toBeLessThanOrEqual(30);
          expect(actual.field).toMatch(/^[A-Za-z0-9_$]*$/);
          expect(actual.field).toBe((expected as { field: string }).field);
          return;
        }

        const want = (expected as { input: Record<string, unknown> }).input;
        const input = actual.input as Record<string, unknown>;
        const fields = REFERENCE[name];
        // A fresh object, never the agent's own.
        expect(input).not.toBe(raw);
        expect(Object.keys(input).sort()).toEqual(Object.keys(want).sort());
        for (const key of Object.keys(input)) {
          expect(fields.some((f) => f.name === key)).toBe(true);
          expect(Object.is(input[key], want[key])).toBe(true);
        }
        for (const f of fields) {
          if (f.required) expect(own(input, f.name)).toBe(true);
        }
        if (name === 'get_storyboard') {
          expect(typeof input.start).toBe('number');
          expect(typeof input.limit).toBe('number');
        }
        if (name === 'start_presentation') expect(['manual', 'auto']).toContain(input.advance);
      }),
      { numRuns: 100 },
    );
  });
});
