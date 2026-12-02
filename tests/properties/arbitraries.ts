// Shared fast-check arbitraries for the scenebeat-edit-export properties
// (P25 and later). Not a test file: vitest only collects *.test.ts(x).
import fc from 'fast-check';
import { ASPECT_RATIOS, type AspectRatioId } from '../../src/core/aspectRatio';
import { buildStoryboard } from '../../src/core/buildStoryboard';
import { deriveData, leadingLabel } from '../../src/core/deriveData';
import { buildEditedStoryboard } from '../../src/core/editedStoryboard';
import type { InstallEvent } from '../../src/core/installPrompt';
import type { LayoutMode, ViewportSize } from '../../src/core/layoutMode';
import {
  PANELS,
  type PanelEvent,
  type PanelId,
  type PanelState,
  type SidePanelId,
} from '../../src/core/panelState';
import type { RegionBox, TargetBox } from '../../src/core/reveal';
import type { VisibilityEvent } from '../../src/core/controlVisibility';
import type { ScreenSize } from '../../src/core/presentationFit';
import {
  NEXT_KEYS,
  PREVIOUS_KEYS,
  type KeyInput,
  type NavigationCommand,
  type SurfaceKind,
} from '../../src/core/presenterKeys';
import type { AdvanceMode, PresenterEvent } from '../../src/core/presenterState';
import { initialWakeLock, wakeLockStep, type WakeLockEvent } from '../../src/core/wakeLockPolicy';
import {
  listControls,
  type ListControlsInput,
  type RowControlId,
  type RowControls,
} from '../../src/core/rowControls';
import type { RegionSize } from '../../src/core/stageFit';
import type { ViewportFitInput } from '../../src/core/viewportFit';
import type { ExportFormat, SavedWork, SubtitleFormat } from '../../src/core/savedWork';
import {
  normalizeEditedText,
  occurrenceRanks,
  overrideKey,
  reconcileOverrides,
} from '../../src/core/overrides';
import { MAX_TOKEN_LENGTH, ORIGIN_TRIAL_ENV } from '../../src/core/originTrial';
import type { DetectEnv } from '../../src/core/webmcpContext';
import type { GateView } from '../../src/core/webmcpGate';
import type { AppSnapshot, SnapshotScene } from '../../src/core/webmcpSnapshot';
import { TOOL_NAMES, toolDefinition, type FieldSpec, type ToolName } from '../../src/core/webmcpTools';
import type { TranscriptKind } from '../../src/core/webmcpTranscript';
import { SAMPLE_TRANSCRIPT } from '../../src/data/sampleTranscript';
import {
  TEMPLATES,
  type Scene,
  type SceneOverride,
  type SceneOverrides,
  type SceneTemplate,
  type Storyboard,
  type TemplateSource,
} from '../../src/core/types';
import { FORM_FACTOR_SIZE, type FormFactor } from '../../src/pwa/showcase';
import { encodePngHeader } from '../../scripts/png';
import {
  MAX_ALT_LENGTH,
  type GuideBlock,
  type GuideImageRef,
  type GuideSection,
  type Inline,
  type NoteTone,
  type RichText,
} from '../../src/core/guide';
import type { HelpGateEvent } from '../../src/core/helpGate';
import {
  MAX_GUIDE_IMAGE_BYTES,
  MAX_GUIDE_SET_BYTES,
  MAX_GUIDE_SIDE,
  type GuideImageSpec,
} from '../../scripts/guideImageRules';
import type { CaptureSize } from '../../scripts/screenshots/composition';
import {
  LAYOUTS,
  type Anchor,
  type CaptureSlot,
  type CompositionLayout,
  type Rect,
  type TextStyle,
} from '../../scripts/screenshots/layouts';

// ---------------------------------------------------------------------------
// Transcripts (copied from p19 and p21, not imported from those files)
// ---------------------------------------------------------------------------

// Characters that drive every template rule and the splitter (from p19).
const transcriptChar = fc.constantFrom(
  'a', 'e', 'n', 'r', 't', 'W', ' ', ' ', ' ',
  '中', '文', '我', '们', '年', '月', '日', '万', '亿', '倍',
  '0', '1', '2', '5', '9', '%', '$', '¥',
  '.', '!', '?', '。', '！', '？', '；', '…', '\n',
  '"', '“', '”', '「', '」', '『', '』',
);

// Fragments that trigger every template rule plus terminators, closers,
// whitespace, and line breaks (from p21).
const transcriptFragment = fc.constantFrom(
  'Revenue', 'grew', 'the', 'and', 'important', 'podcast', 'creator', 'I',
  '我们', '今天', '讨论', '内容创作', '视频', '的',
  '"Stay hungry"', '“be bold”', '「保持好奇」', '『未来』', '""', '「」',
  '2025', '1999', '2025年', '3月5日', '2026-10-31', '10/31', 'March 5', 'first', 'Then', 'after that',
  '首先', '然后', '接着', '最后', '之后',
  '45%', '$1,200', '¥300', '€9.99', '£5', '100元', '三万', '3倍', '十亿', '3.5', '42',
  '.', '!', '?', '?!', '。', '！', '？', '；', '……', '"', '”', '」', ')', '）',
  ' ', ' ', '  ', '\t', '\u3000', '\n', '\r\n',
);

/** Transcripts built from template-triggering fragments and characters. */
export const featureTranscript: fc.Arbitrary<string> = fc
  .array(fc.oneof(transcriptChar, transcriptFragment), { maxLength: 120 })
  .map((parts) => parts.join(''));

/** Any transcript: feature-rich text or arbitrary graphemes. */
export const transcript: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: featureTranscript },
  { weight: 1, arbitrary: fc.string({ unit: 'grapheme', maxLength: 300 }) },
);

/** Dates whose toISOString() is a standard 4-digit-year timestamp. */
export const createdAt: fc.Arbitrary<Date> = fc.date({
  min: new Date('1970-01-01T00:00:00.000Z'),
  max: new Date('2999-12-31T23:59:59.999Z'),
  noInvalidDate: true,
});

// ---------------------------------------------------------------------------
// Edited text (raw input to the Scene_Editor)
// ---------------------------------------------------------------------------

const editedFragment = fc.constantFrom(
  'Revenue', 'grew', 'by', 'the', 'first', 'then', '2025', '45%', '$120', '3倍',
  '我们', '今天', '首先', '最后', '内容创作', '三万',
  '“Hello”', '「好」', '"quoted"',
  '.', '!', '?', '。', '！', '？', '；', '…',
  '\n', '\r\n', '\r',
  '😀', '🎬', '👨‍👩‍👧',
  '&', '<', '>', '&amp;', '&lt;', '<b>', '-->',
  ' ', ' ', '  ', '\t',
);

/**
 * Raw edited text: may contain Sentence_Terminators, line breaks, CJK, emoji,
 * and `& < >`. May also be empty or whitespace-only (normalizes to empty).
 */
export const editedText: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: fc.array(editedFragment, { maxLength: 30 }).map((p) => p.join('')) },
  { weight: 1, arbitrary: fc.string({ unit: 'grapheme', maxLength: 80 }) },
);

/** Edited text that is non-empty after line-break replacement and trimming. */
export const nonEmptyEditedText: fc.Arbitrary<string> = editedText.filter(
  (s) => s.replace(/\r\n|\r|\n/g, ' ').trim() !== '',
);

// ---------------------------------------------------------------------------
// Display_Duration lists
// ---------------------------------------------------------------------------

/** One Display_Duration: an integer in [2000, 8000] ms. */
export const displayDuration: fc.Arbitrary<number> = fc.integer({ min: 2000, max: 8000 });

/** A list of Display_Durations (possibly empty). */
export const displayDurations = (
  opts: { minLength?: number; maxLength?: number } = {},
): fc.Arbitrary<number[]> =>
  fc.array(displayDuration, { minLength: opts.minLength ?? 0, maxLength: opts.maxLength ?? 40 });

// ---------------------------------------------------------------------------
// Measure-function family for layout properties
// ---------------------------------------------------------------------------

/**
 * Structural copy of the design's FontSpec (src/core/sceneLayout.ts does not
 * exist yet); assignable to it once it does.
 */
export interface MeasureFont {
  sizePx: number;
  weight: number;
}

export type MeasureFn = (text: string, font: MeasureFont) => number;

/**
 * Measure functions of the form `(cp, font) => factor(cp) * font.sizePx`,
 * summed over code points, with per-code-point factors in [0.3, 1.2].
 * The factor is a deterministic hash of the code point, mixed with a
 * generated seed, so each generated function is pure.
 */
export const measureFn: fc.Arbitrary<MeasureFn> = fc
  .record({
    seed: fc.integer({ min: 0, max: 0x7fffffff }),
    min: fc.double({ min: 0.3, max: 1.2, noNaN: true }),
    max: fc.double({ min: 0.3, max: 1.2, noNaN: true }),
  })
  .map(({ seed, min, max }) => {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const factor = (cp: number): number => {
      let h = (cp ^ seed) >>> 0;
      h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
      h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
      h = (h ^ (h >>> 16)) >>> 0;
      return lo + (hi - lo) * (h / 0xffffffff);
    };
    const fn: MeasureFn = (text, font) => {
      let w = 0;
      for (const ch of text) w += factor(ch.codePointAt(0)!) * font.sizePx;
      return w;
    };
    return fn;
  });

// ---------------------------------------------------------------------------
// Scene_Overrides
// ---------------------------------------------------------------------------

/** Any Scene_Template, including the scene's automatic one. */
export const sceneTemplate: fc.Arbitrary<SceneTemplate> = fc.constantFrom(...TEMPLATES);

/**
 * One override for `(sourceText, rank)` that satisfies the override invariants:
 * at least one field present; `editedText`, when present, is normalized,
 * non-empty, and differs from `sourceText`. Edited texts come from
 * `nonEmptyEditedText` (so they may contain terminators, CJK, emoji, `& < >`);
 * manual templates may equal the automatic template.
 */
export const sceneOverride = (sourceText: string, rank: number): fc.Arbitrary<SceneOverride> =>
  fc
    .record(
      {
        editedText: nonEmptyEditedText.map(normalizeEditedText),
        manualTemplate: sceneTemplate,
      },
      { requiredKeys: [] },
    )
    .map((fields) => {
      const ov: SceneOverride = { sourceText, rank };
      if (fields.editedText !== undefined && fields.editedText !== sourceText) {
        ov.editedText = fields.editedText;
      }
      if (fields.manualTemplate !== undefined) ov.manualTemplate = fields.manualTemplate;
      return ov;
    })
    .filter((ov) => ov.editedText !== undefined || ov.manualTemplate !== undefined);

/** `(sourceText, rank)` pairs of the given Automatic_Scenes, in scene order. */
export function liveKeyPairs(scenes: readonly Scene[]): Array<[string, number]> {
  const ranks = occurrenceRanks(scenes.map((s) => s.text));
  return scenes.map((s, i) => [s.text, ranks[i]]);
}

/**
 * `(sourceText, rank)` pairs that match no Automatic_Scene: a live text with a
 * rank past its last occurrence, or an unrelated text.
 */
const unrelatedPair = (scenes: readonly Scene[]): fc.Arbitrary<[string, number]> => {
  const live = new Set(liveKeyPairs(scenes).map(([t, r]) => overrideKey(t, r)));
  const counts = new Map<string, number>();
  for (const s of scenes) counts.set(s.text, (counts.get(s.text) ?? 0) + 1);
  const texts = [...counts.keys()];
  const options: fc.Arbitrary<[string, number]>[] = [
    fc.tuple(
      fc.oneof(featureTranscript, fc.string({ unit: 'grapheme', maxLength: 40 })),
      fc.integer({ min: 0, max: 3 }),
    ),
  ];
  if (texts.length > 0) {
    options.push(
      fc
        .tuple(fc.constantFrom(...texts), fc.integer({ min: 0, max: 3 }))
        .map(([t, extra]): [string, number] => [t, counts.get(t)! + extra]),
    );
  }
  return fc.oneof(...options).filter(([t, r]) => !live.has(overrideKey(t, r)));
};

/**
 * A Scene_Overrides map for the given Automatic_Scenes, keyed by
 * `overrideKey(sourceText, rank)`. Keys come from a subset of the scenes'
 * `(text, rank)` pairs plus up to `maxUnrelated` pairs that match no scene.
 */
export const overridesFor = (
  scenes: readonly Scene[],
  opts: { maxUnrelated?: number } = {},
): fc.Arbitrary<SceneOverrides> => {
  const pairs = liveKeyPairs(scenes);
  const livePicks = fc.subarray(pairs);
  const unrelated = fc.array(unrelatedPair(scenes), { maxLength: opts.maxUnrelated ?? 3 });
  return fc
    .tuple(livePicks, unrelated)
    .chain(([live, extra]) => {
      const all = [...live, ...extra];
      return fc.tuple(...all.map(([t, r]) => sceneOverride(t, r)));
    })
    .map((list) => {
      const result: Record<string, SceneOverride> = {};
      for (const ov of list) result[overrideKey(ov.sourceText, ov.rank)] = ov;
      return result;
    });
};

/** Fixed creation time so generated storyboards are deterministic. */
export const FIXED_CREATED_AT = new Date('2026-10-31T12:00:00.000Z');

export interface StoryboardWithOverrides {
  text: string;
  auto: Storyboard;
  overrides: SceneOverrides;
}

/** A transcript, its automatic storyboard (version 1.0), and an override set for it. */
export const storyboardWithOverrides: fc.Arbitrary<StoryboardWithOverrides> = transcript.chain(
  (text) => {
    const auto = buildStoryboard(text, FIXED_CREATED_AT);
    return overridesFor(auto.scenes).map((overrides) => ({ text, auto, overrides }));
  },
);

// ---------------------------------------------------------------------------
// scenebeat-pwa generators (P52 and later)
// ---------------------------------------------------------------------------

const URL_SAFE_SEGMENT_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_~';

/**
 * One URL-safe path segment (1 to 12 characters). Dots are excluded so a
 * segment can never be `.` or `..`, which URL resolution would collapse.
 */
const urlSafeSegment: fc.Arbitrary<string> = fc
  .array(fc.constantFrom(...URL_SAFE_SEGMENT_CHARS.split('')), { minLength: 1, maxLength: 12 })
  .map((chars) => chars.join(''));

/**
 * A Deployment_Base: `/`, `/scenebeat/`, or one to four URL-safe segments.
 * Always starts and ends with `/`.
 */
export const deploymentBaseArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant('/'),
  fc.constant('/scenebeat/'),
  fc
    .array(urlSafeSegment, { minLength: 1, maxLength: 4 })
    .map((segments) => `/${segments.join('/')}/`),
);

// ---------------------------------------------------------------------------
// Saved_Work (P52 to P58)
// ---------------------------------------------------------------------------

/** Allowed values of the three Saved_Work settings. */
export const ASPECT_RATIO_IDS: readonly AspectRatioId[] = ASPECT_RATIOS.map((r) => r.id);
export const EXPORT_FORMATS: readonly ExportFormat[] = ['video', 'subtitles', 'storyboard-json'];
export const SUBTITLE_FORMATS: readonly SubtitleFormat[] = ['srt', 'vtt'];

/**
 * Valid Saved_Work: a transcript from `transcript`, overrides from
 * `overridesFor` (keyed by `overrideKey`, each with a normalized non-empty
 * `editedText` that differs from `sourceText`, a `manualTemplate`, or both),
 * and settings from their allowed sets.
 */
export const savedWorkArb: fc.Arbitrary<SavedWork> = fc
  .tuple(
    storyboardWithOverrides,
    fc.constantFrom(...ASPECT_RATIO_IDS),
    fc.constantFrom(...EXPORT_FORMATS),
    fc.constantFrom(...SUBTITLE_FORMATS),
  )
  .map(([{ text, overrides }, aspectRatio, exportFormat, subtitleFormat]) => ({
    transcript: text,
    overrides,
    aspectRatio,
    exportFormat,
    subtitleFormat,
  }));

/** The rule of Requirement 12.7 that an invalid override entry breaks. */
export type InvalidOverrideRule =
  | 'source-text-not-string'
  | 'rank-invalid'
  | 'key-mismatch'
  | 'edited-text-invalid'
  | 'manual-template-invalid'
  | 'no-fields';

export interface InvalidOverrideEntry {
  rule: InvalidOverrideRule;
  /** Key under which the entry is stored in `overrides`. */
  key: string;
  /** JSON-serializable entry value (fields absent when `undefined`). */
  entry: unknown;
}

// Ranks of invalid entries start at 1000, far above any rank a generated
// transcript can produce, so their keys never collide with valid keys.
const invalidRank = fc.integer({ min: 1000, max: 1_000_000 });
const invalidSourceText = fc.oneof(featureTranscript, fc.string({ unit: 'grapheme', maxLength: 40 }));
const validEditedText = nonEmptyEditedText.map(normalizeEditedText);

/** One or both of a valid `editedText` and a valid `manualTemplate`. */
const validOverrideFields = fc
  .record({ editedText: validEditedText, manualTemplate: sceneTemplate }, { requiredKeys: [] })
  .filter((f) => f.editedText !== undefined || f.manualTemplate !== undefined);

const nonStringJson = fc.jsonValue().filter((v) => typeof v !== 'string');

/** JSON object with the defined fields of `fields` (undefined values omitted). */
function entryObject(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) out[k] = v;
  return out;
}

const brokenSourceText: fc.Arbitrary<InvalidOverrideEntry> = fc
  .tuple(fc.option(nonStringJson, { nil: undefined }), invalidRank, invalidSourceText, validOverrideFields)
  .map(([sourceText, rank, keyText, fields]) => ({
    rule: 'source-text-not-string' as const,
    key: overrideKey(keyText, rank),
    entry: entryObject({ sourceText, rank, ...fields }),
  }));

const badRank: fc.Arbitrary<unknown> = fc.oneof(
  fc.integer({ min: -1_000_000, max: -1 }),
  fc
    .double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true })
    .filter((d) => !Number.isInteger(d)),
  fc.string({ maxLength: 6 }),
  fc.constantFrom(null, true, false, [], {}, undefined),
);

const brokenRank: fc.Arbitrary<InvalidOverrideEntry> = fc
  .tuple(invalidSourceText, badRank, invalidRank, validOverrideFields)
  .map(([sourceText, rank, keyRank, fields]) => ({
    rule: 'rank-invalid' as const,
    key: overrideKey(sourceText, keyRank),
    entry: entryObject({ sourceText, rank, ...fields }),
  }));

const brokenKey: fc.Arbitrary<InvalidOverrideEntry> = fc
  .tuple(
    invalidSourceText,
    invalidRank,
    fc.oneof(
      fc.constant('rank+1' as const),
      fc.constant('__proto__'),
      fc.string({ maxLength: 20 }).filter((s) => !s.startsWith('[')),
    ),
    validOverrideFields,
  )
  .map(([sourceText, rank, keyKind, fields]) => ({
    rule: 'key-mismatch' as const,
    key: keyKind === 'rank+1' ? overrideKey(sourceText, rank + 1) : keyKind,
    entry: entryObject({ sourceText, rank, ...fields }),
  }));

const brokenEditedText: fc.Arbitrary<InvalidOverrideEntry> = fc
  .tuple(invalidSourceText, invalidRank, fc.oneof(fc.constant(''), nonStringJson), sceneTemplate)
  .map(([sourceText, rank, editedText, manualTemplate]) => ({
    rule: 'edited-text-invalid' as const,
    key: overrideKey(sourceText, rank),
    entry: { sourceText, rank, editedText, manualTemplate },
  }));

const brokenTemplate: fc.Arbitrary<InvalidOverrideEntry> = fc
  .tuple(
    invalidSourceText,
    invalidRank,
    fc.oneof(
      fc.constantFrom('', 'Quote', 'big_number', 'keyword', 'timeline ', 'auto'),
      fc.string({ maxLength: 12 }),
      nonStringJson,
    ).filter((t) => !(TEMPLATES as readonly unknown[]).includes(t)),
    fc.option(validEditedText, { nil: undefined }),
  )
  .map(([sourceText, rank, manualTemplate, editedText]) => ({
    rule: 'manual-template-invalid' as const,
    key: overrideKey(sourceText, rank),
    entry: entryObject({ sourceText, rank, editedText, manualTemplate }),
  }));

const brokenNoFields: fc.Arbitrary<InvalidOverrideEntry> = fc
  .tuple(invalidSourceText, invalidRank, fc.boolean())
  .map(([sourceText, rank, extra]) => ({
    rule: 'no-fields' as const,
    key: overrideKey(sourceText, rank),
    entry: extra ? { sourceText, rank, note: 'unknown field' } : { sourceText, rank },
  }));

/**
 * An override entry that breaks exactly one rule of Requirement 12.7, tagged
 * with that rule. Keys never equal the key of a valid `savedWorkArb` override
 * (invalid ranks start at 1000; mismatched keys are `rank + 1` keys,
 * `__proto__`, or strings not starting with `[`). Use `objectWithEntries` to
 * mix entries into an object, so a `__proto__` key becomes an own property.
 */
export const invalidOverrideEntryArb: fc.Arbitrary<InvalidOverrideEntry> = fc.oneof(
  brokenSourceText,
  brokenRank,
  brokenKey,
  brokenEditedText,
  brokenTemplate,
  brokenNoFields,
);

/**
 * Plain object with the given `[key, value]` pairs as own enumerable
 * properties (later pairs win). Uses `Object.defineProperty`, so `__proto__`
 * is stored as data and `JSON.stringify` writes it.
 */
export function objectWithEntries(pairs: Iterable<readonly [string, unknown]>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of pairs) {
    Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/**
 * Arbitrary JSON values outside `allowed`: near-miss strings and any JSON
 * value, never a member of `allowed`.
 */
export const outOfSetValueArb = (allowed: readonly unknown[]): fc.Arbitrary<unknown> =>
  fc
    .oneof(
      fc.constantFrom('', '16x9', '16:10', 'SRT', 'webvtt', 'Video', ' video', 'json', 'mp4'),
      fc.string({ maxLength: 12 }),
      fc.jsonValue(),
    )
    .filter((v) => !allowed.includes(v));

/** One Saved_Work change of a debounce schedule. */
export interface ScheduledChange {
  /** Delay in ms after the previous change (or the start) before this change. */
  delayMs: number;
  work: SavedWork;
}

export type ScheduleEnd = { kind: 'quiet'; ms: number } | { kind: 'hidden' };

export interface ChangeSchedule {
  changes: ScheduledChange[];
  /** After the last change: at least 500 ms of quiet time, or a hidden/pagehide event. */
  end: ScheduleEnd;
}

/** One to eight Saved_Work changes with delays from 0 to 1500 ms, then quiet time or a hidden event. */
export const changeScheduleArb: fc.Arbitrary<ChangeSchedule> = fc.record({
  changes: fc.array(
    fc.record({ delayMs: fc.integer({ min: 0, max: 1500 }), work: savedWorkArb }),
    { minLength: 1, maxLength: 8 },
  ),
  end: fc.oneof(
    fc.record({ kind: fc.constant('quiet' as const), ms: fc.integer({ min: 500, max: 2000 }) }),
    fc.constant({ kind: 'hidden' as const }),
  ),
});

// ---------------------------------------------------------------------------
// Launch parameters (P59, P60, P65)
// ---------------------------------------------------------------------------

const launchParamName = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom('action', 'title', 'text', 'url') },
  { weight: 1, arbitrary: fc.constantFrom('utm_source', 'ref', 'Action', 'TEXT', 'q', '') },
  { weight: 1, arbitrary: fc.string({ unit: 'grapheme', maxLength: 8 }) },
);

const launchParamValue = fc.oneof(
  fc.constantFrom('new', 'sample', '', 'New', ' sample', 'share'),
  fc.constantFrom('Hello world.', '2025年 we grew 3倍。', 'https://example.test/a?b=c', '  padded  '),
  fc.constantFrom('%', '%2', '%zz', '%E4', '%E4%B8', '+', 'a+b', '%20', '%25', '100%'),
  fc.string({ unit: 'grapheme', maxLength: 20 }),
);

/** How a name or value is written into the query: raw, percent-encoded, or spaces as `+`. */
const encodeAs = fc.constantFrom('raw', 'uri', 'plus');

function encodeQueryPart(s: string, how: 'raw' | 'uri' | 'plus'): string {
  if (how === 'raw') return s;
  const enc = encodeURIComponent(s);
  return how === 'plus' ? enc.replace(/%20/g, '+') : enc;
}

/**
 * Query strings mixing `action`, `title`, `text`, `url`, and random names,
 * with unicode, `+`, `%` sequences (including malformed ones), repeats, bare
 * names without `=`, and an optional leading `?`.
 */
export const launchQueryArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.boolean(),
    fc.array(
      fc.record({
        name: launchParamName,
        value: fc.option(launchParamValue, { nil: undefined }),
        nameEnc: encodeAs,
        valueEnc: encodeAs,
      }),
      { maxLength: 8 },
    ),
  )
  .map(([question, params]) => {
    const parts = params.map(({ name, value, nameEnc, valueEnc }) =>
      value === undefined
        ? encodeQueryPart(name, nameEnc)
        : `${encodeQueryPart(name, nameEnc)}=${encodeQueryPart(value, valueEnc)}`,
    );
    return (question ? '?' : '') + parts.join('&');
  });

// ---------------------------------------------------------------------------
// Install_State_Machine (P62)
// ---------------------------------------------------------------------------

export interface InstallScenario {
  initial: { standalone: boolean; iosSafari: boolean; dismissed: boolean };
  events: InstallEvent[];
}

const installEventArb: fc.Arbitrary<InstallEvent> = fc.oneof(
  fc.constant({ type: 'prompt-captured' as const }),
  fc.constant({ type: 'prompt-closed' as const }),
  fc.constant({ type: 'app-installed' as const }),
  fc.boolean().map((standalone) => ({ type: 'standalone-changed' as const, standalone })),
  fc.constant({ type: 'dismissed' as const }),
);

/** Initial platform signals plus a sequence of up to 20 Install events. */
export const installEventsArb: fc.Arbitrary<InstallScenario> = fc.record({
  initial: fc.record({ standalone: fc.boolean(), iosSafari: fc.boolean(), dismissed: fc.boolean() }),
  events: fc.array(installEventArb, { maxLength: 20 }),
});

// ---------------------------------------------------------------------------
// App layout (scenebeat-app-layout, P66 and later)
// ---------------------------------------------------------------------------

/** Layout_Viewport dimensions at and around every breakpoint (0, 559/560, 767/768, 1279/1280). */
const viewportDimensionArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(0, 559, 560, 767, 768, 1279, 1280) },
  { weight: 3, arbitrary: fc.integer({ min: 320, max: 3840 }) },
  { weight: 1, arbitrary: fc.double({ min: 0, max: 4000, noNaN: true }) },
);

/** Non-negative finite Layout_Viewport sizes, biased to the breakpoints. */
export const viewportSizeArb: fc.Arbitrary<ViewportSize> = fc.record({
  width: viewportDimensionArb,
  height: viewportDimensionArb,
});

const anyViewportDimensionArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 4, arbitrary: viewportDimensionArb },
  { weight: 1, arbitrary: fc.constantFrom(Number.NaN, Infinity, -Infinity, -1, -0) },
  { weight: 1, arbitrary: fc.double({ max: -Number.MIN_VALUE, noNaN: true }) },
);

/** Any Layout_Viewport size, including NaN, negative values, and ±Infinity. */
export const anyViewportSizeArb: fc.Arbitrary<ViewportSize> = fc.record({
  width: anyViewportDimensionArb,
  height: anyViewportDimensionArb,
});

/** Stage_Region sizes from 1 to 4000 px, with heights biased near Min_Stage_Height (120). */
export const regionSizeArb: fc.Arbitrary<RegionSize> = fc.record({
  width: fc.oneof(
    fc.integer({ min: 1, max: 4000 }),
    fc.double({ min: 1, max: 4000, noNaN: true }),
  ),
  height: fc.oneof(
    { weight: 2, arbitrary: fc.integer({ min: 1, max: 4000 }) },
    { weight: 1, arbitrary: fc.double({ min: 1, max: 4000, noNaN: true }) },
    { weight: 2, arbitrary: fc.double({ min: 60, max: 240, noNaN: true }) },
    { weight: 1, arbitrary: fc.constantFrom(119, 120, 121) },
  ),
});

/** One of the four Aspect_Ratio ids. */
export const aspectRatioIdArb: fc.Arbitrary<AspectRatioId> = fc.constantFrom(...ASPECT_RATIO_IDS);

const LAYOUT_MODES: readonly LayoutMode[] = ['wide', 'medium', 'compact'];
export const layoutModeArb: fc.Arbitrary<LayoutMode> = fc.constantFrom(...LAYOUT_MODES);
export const panelIdArb: fc.Arbitrary<PanelId> = fc.constantFrom(...PANELS);
/** The two side Panels the Side_View can show in the medium layout. */
export const sidePanelIdArb: fc.Arbitrary<SidePanelId> = fc.constantFrom(
  'transcript' as const,
  'scenes' as const,
);

/** Every Panel_State event kind, with every PanelId, launch intent, and Layout_Mode. */
export const panelEventArb: fc.Arbitrary<PanelEvent> = fc.oneof(
  sidePanelIdArb.map((panel) => ({ type: 'side-chosen' as const, panel })),
  panelIdArb.map((panel) => ({ type: 'tab-activated' as const, panel })),
  fc
    .constantFrom('new-transcript' as const, 'load-sample' as const, 'share' as const)
    .map((intent) => ({ type: 'launch-applied' as const, intent })),
  fc.constant({ type: 'scene-selected' as const }),
  panelIdArb.map((panel) => ({ type: 'focus-entered' as const, panel })),
  fc.constant({ type: 'render-progress' as const }),
  fc.constant({ type: 'render-ended' as const }),
  fc
    .record({ mode: layoutModeArb, focusedPanel: fc.option(panelIdArb, { nil: null }) })
    .map(({ mode, focusedPanel }) => ({ type: 'layout-changed' as const, mode, focusedPanel })),
);

/** Up to 40 Panel_State events. */
export const panelEventsArb: fc.Arbitrary<PanelEvent[]> = fc.array(panelEventArb, { maxLength: 40 });

/**
 * Any reachable Panel_State. `panelReducer` clears `newResult` whenever Download
 * is visible, so `newResult` is true only when `mode === 'compact'` and
 * `active !== 'download'`. `side` is either side Panel in every mode.
 */
export const panelStateArb: fc.Arbitrary<PanelState> = fc
  .record({
    mode: layoutModeArb,
    active: panelIdArb,
    side: sidePanelIdArb,
    newResult: fc.boolean(),
  })
  .map((state) => ({
    ...state,
    newResult: state.newResult && state.mode === 'compact' && state.active !== 'download',
  }));

/** Transcripts plus empty and whitespace-only strings. */
export const transcriptLikeArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: transcript },
  { weight: 1, arbitrary: fc.constant('') },
  {
    weight: 1,
    arbitrary: fc
      .array(fc.constantFrom(' ', '\t', '\n', '\r\n', '\u3000', '\u00a0'), { minLength: 1, maxLength: 10 })
      .map((parts) => parts.join('')),
  },
);

export interface ScrollGeometry {
  region: RegionBox;
  target: TargetBox;
}

/**
 * A consistent Scroll_Region (height ≥ 1, scrollHeight ≥ height, scrollTop in
 * [0, scrollHeight − height]) and a target box inside the region's content,
 * both in viewport coordinates.
 */
export const scrollGeometryArb: fc.Arbitrary<ScrollGeometry> = fc
  .record({
    top: fc.integer({ min: -2000, max: 2000 }),
    height: fc.integer({ min: 1, max: 2000 }),
    extra: fc.integer({ min: 0, max: 6000 }),
  })
  .chain(({ top, height, extra }) => {
    const scrollHeight = height + extra;
    return fc
      .record({
        scrollTop: fc.integer({ min: 0, max: extra }),
        contentY: fc.integer({ min: 0, max: scrollHeight - 1 }),
      })
      .chain(({ scrollTop, contentY }) =>
        fc.integer({ min: 1, max: scrollHeight - contentY }).map((targetHeight) => ({
          region: { top, height, scrollTop, scrollHeight },
          target: { top: top + contentY - scrollTop, height: targetHeight },
        })),
      );
  });

/** `window.visualViewport`: null, or height, offsetTop, and scale in 0.5 to 5. */
export const visualViewportArb: fc.Arbitrary<ViewportFitInput['visual']> = fc.option(
  fc.record({
    height: fc.oneof(
      fc.integer({ min: 0, max: 4000 }),
      fc.double({ min: 0, max: 4000, noNaN: true }),
    ),
    offsetTop: fc.oneof(
      fc.integer({ min: -500, max: 2000 }),
      fc.double({ min: -500, max: 2000, noNaN: true }),
    ),
    scale: fc.oneof(
      fc.constant(1),
      fc.double({ min: 0.5, max: 5, noNaN: true }),
    ),
  }),
  { nil: null },
);

// ---------------------------------------------------------------------------
// scenebeat-scene-list (P73 to P75). P74 reuses storyboardWithOverrides,
// liveKeyPairs, and sceneTemplate above.
// ---------------------------------------------------------------------------

/**
 * Open-editor index for a list of `count` rows: null, in range, or out of range
 * (negative, at or past the end, or not an integer).
 */
const editingIndexArb = (count: number): fc.Arbitrary<number | null> => {
  const options: fc.Arbitrary<number | null>[] = [
    fc.constant(null),
    fc.integer({ min: -5, max: -1 }),
    fc.integer({ min: count, max: count + 5 }),
    fc.double({ min: -2, max: count + 2, noNaN: true }).filter((n) => !Number.isInteger(n)),
  ];
  if (count > 0) options.push(fc.integer({ min: 0, max: count - 1 }));
  return fc.oneof(...options);
};

/** `listControls` input built from a scene count in `[minCount, 40]`. */
const listControlsInputFrom = (minCount: number): fc.Arbitrary<ListControlsInput> =>
  fc.integer({ min: minCount, max: 40 }).chain((sceneCount) =>
    fc.record({
      sceneCount: fc.constant(sceneCount),
      currentIndex: fc.integer({ min: -2, max: sceneCount + 2 }),
      edited: fc.array(fc.boolean(), {
        minLength: Math.max(0, sceneCount - 2),
        maxLength: sceneCount + 2,
      }),
      editingIndex: editingIndexArb(sceneCount),
      rendering: fc.boolean(),
    }),
  );

/**
 * Scene count 0 to 40; Current_Scene position −2 to count + 2; edited flags of
 * length max(0, count − 2) to count + 2; editing index null, in range, or out
 * of range; rendering flag.
 */
export const listControlsInputArb: fc.Arbitrary<ListControlsInput> = listControlsInputFrom(0);

const ROW_CONTROL_IDS: readonly RowControlId[] = ['select', 'chip', 'edit', 'reset', 'editor'];

/** The five `data-row-control` ids of a Scene_Row. */
export const rowControlIdArb: fc.Arbitrary<RowControlId> = fc.constantFrom(...ROW_CONTROL_IDS);

/**
 * One row of `listControls(input)` for an input with at least one scene. The
 * pick favours the Current_Scene's row and the open-editor row (when they exist)
 * so rows with Row_Actions or an open editor show up often.
 */
export const reachableRowControlsArb: fc.Arbitrary<RowControls> = listControlsInputFrom(1).chain(
  (input) => {
    const rows = listControls(input);
    const picks: fc.Arbitrary<number>[] = [fc.integer({ min: 0, max: rows.length - 1 })];
    const current = rows.findIndex((r) => r.current);
    const open = rows.findIndex((r) => r.editorOpen);
    if (current >= 0) picks.push(fc.constant(current));
    if (open >= 0) picks.push(fc.constant(open));
    return fc.oneof(...picks).map((i) => rows[i]);
  },
);

// ---------------------------------------------------------------------------
// scenebeat-scene-visuals (P76 to P91)
//
// Output types are local plain data: the modules under test (sceneVariant,
// direction, speaker, lineBreak, sceneMotion, previewClock) are not imported
// here. Aspect_Ratios reuse `aspectRatioIdArb`, Display_Durations reuse
// `displayDuration`, and measure functions reuse the `MeasureFn` shape above.
// Every word list below is copied from requirements.md, so property tests can
// use them as the reference model.
// ---------------------------------------------------------------------------

const joinChars = (cs: readonly string[]): string => cs.join('');
const digitArb = fc.constantFrom(...'0123456789'.split(''));

/** Groups an integer digit string every three digits from the right with `sep`. */
function groupThousands(digits: string, sep: string): string {
  const head = digits.length % 3 || 3;
  const groups = [digits.slice(0, head)];
  for (let i = head; i < digits.length; i += 3) groups.push(digits.slice(i, i + 3));
  return groups.join(sep);
}

// ----- Number_Parts (P84, P85, value families) -----------------------------

/** A Number_Part and the pieces it was built from. */
export interface NumberPartCase {
  /** The Number_Part string, e.g. `1,234.50`. */
  text: string;
  /** Integer digits without separators (1 to 15 digits; `0` or no leading zero). */
  integerDigits: string;
  /** Decimal digits after `.`, or `''`. */
  decimals: string;
  /** Thousands separator used between three-digit groups, or null (none). */
  separator: ',' | '，' | null;
}

const integerDigitsArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 1, arbitrary: fc.constant('0') },
  {
    weight: 4,
    arbitrary: fc
      .tuple(fc.constantFrom(...'123456789'.split('')), fc.array(digitArb, { maxLength: 3 }))
      .map(([h, t]) => h + joinChars(t)),
  },
  {
    weight: 4,
    arbitrary: fc
      .tuple(fc.constantFrom(...'123456789'.split('')), fc.array(digitArb, { maxLength: 14 }))
      .map(([h, t]) => h + joinChars(t)),
  },
);

/**
 * Number_Parts: 1 to 15 integer digits (no leading zero except `0` itself),
 * optional `,` or `，` thousands separators (only when there are more than
 * three integer digits, one character used throughout), optional `.` and 1 to
 * 4 decimal digits.
 */
export const numberPartArb: fc.Arbitrary<NumberPartCase> = fc
  .record({
    int: integerDigitsArb,
    sep: fc.constantFrom<',' | '，' | null>(null, ',', '，'),
    dec: fc.oneof(
      { weight: 2, arbitrary: fc.constant('') },
      { weight: 1, arbitrary: fc.array(digitArb, { minLength: 1, maxLength: 4 }).map(joinChars) },
    ),
  })
  .map(({ int, sep, dec }) => {
    const separator = sep !== null && int.length > 3 ? sep : null;
    const grouped = separator === null ? int : groupThousands(int, separator);
    return { text: grouped + (dec === '' ? '' : `.${dec}`), integerDigits: int, decimals: dec, separator };
  });

/** Number_Part strings biased to the 0 to 150 range (Percent_Bar and comparison-bar limits). */
const familyNumberArb: fc.Arbitrary<string> = fc.oneof(
  numberPartArb.map((n) => n.text),
  fc.integer({ min: 0, max: 150 }).map(String),
  fc.constantFrom('0', '1', '1.5', '2', '20', '20.5', '21', '99.9', '100', '100.5', '101'),
);

// ----- Big-number value families (P76, P77) --------------------------------

/** Intended Scene_Variant family of a generated big-number value. */
export type BigNumberFamily =
  | 'currency'
  | 'percent'
  | 'multiplier-suffix'
  | 'multiplier-text'
  | 'scaled-count'
  | 'plain'
  | 'chinese-numeral';

/** The big-number Scene_Variant each family must produce (criteria 1.2 to 1.6). */
export const BIG_NUMBER_FAMILY_VARIANT: Record<
  BigNumberFamily,
  'currency' | 'percent' | 'multiplier' | 'scaled-count' | 'plain'
> = {
  currency: 'currency',
  percent: 'percent',
  'multiplier-suffix': 'multiplier',
  'multiplier-text': 'multiplier',
  'scaled-count': 'scaled-count',
  plain: 'plain',
  'chinese-numeral': 'plain',
};

/** A big-number `value` inside an Effective_Text `before + value + after`. */
export interface BigNumberCase {
  family: BigNumberFamily;
  value: string;
  before: string;
  after: string;
  text: string;
}

export const CURRENCY_SYMBOLS = ['$', '¥', '€', '£'] as const;
export const SCALED_COUNT_SUFFIXES = ['万', '亿', '千', 'k', 'K', 'M', 'B', 'thousand', 'million', 'billion'] as const;

// Text before the value: no digits, no currency symbols, never empty-and-spaced.
const valueBefore = fc.constantFrom(
  '', 'Revenue grew ', 'We raised ', 'The price is ', 'About ', 'Costs fell by ',
  '我们的收入增长了 ', '用户少了', '成本降低了', '大约', '今年卖出了',
);
// Text after the value that never makes criterion 1.4 match.
const safeAfter = fc.constantFrom(
  '', '.', '。', '！', ' people', ' of revenue.', '的用户。', ', up from last year.', '，比去年多。',
  ' xylophones', 'xyz', ' Xbox sales.',
);
// Text after the value that makes criterion 1.4 match: x / X / × (optionally
// after one space) then a non-letter, or ` times`.
const multiplierAfter = fc.oneof(
  fc
    .tuple(
      fc.constantFrom('x', 'X', '×', ' x', ' X', ' ×'),
      fc.constantFrom(' faster', ' growth.', '.', ',', '，', '!', '。'),
    )
    .map(([m, f]) => m + f),
  fc.constantFrom('', '.', ' more', ' faster.').map((f) => ` times${f}`),
);
const optSpace = fc.constantFrom('', ' ');

const familyValue: Record<BigNumberFamily, fc.Arbitrary<string>> = {
  currency: fc.oneof(
    fc
      .tuple(
        fc.constantFrom(...CURRENCY_SYMBOLS),
        optSpace,
        familyNumberArb,
        fc.constantFrom('', '', ' million', ' billion', 'k', 'M', '万', '亿', ' thousand'),
      )
      .map(([c, s, n, u]) => c + s + n + u),
    fc
      .tuple(familyNumberArb, optSpace, fc.constantFrom('元', '万元', '亿元'))
      .map(([n, s, u]) => n + s + u),
  ),
  percent: fc.tuple(familyNumberArb, optSpace, fc.constantFrom('%', '％')).map(([n, s, u]) => n + s + u),
  'multiplier-suffix': fc.tuple(familyNumberArb, optSpace, fc.constant('倍')).map(([n, s, u]) => n + s + u),
  'multiplier-text': familyNumberArb,
  'scaled-count': fc
    .tuple(familyNumberArb, optSpace, fc.constantFrom(...SCALED_COUNT_SUFFIXES))
    .map(([n, s, u]) => n + s + u),
  plain: fc.oneof(
    familyNumberArb,
    fc.constantFrom('Revenue', '我们', 'Hello', '42 people'.split(' ')[0]),
  ),
  'chinese-numeral': fc.constantFrom('三倍', '十亿', '两万', '五%', '一百万', '三千亿', '零％'),
};

/**
 * Big-number values of every family (currency by prefix or by `元`/`万元`/`亿元`
 * suffix, percent, multiplier by `倍` suffix and by following text, scaled
 * count, plain numbers and Leading_Labels, Chinese numerals) inside surrounding
 * text. The `before` text has no digits, so the first occurrence of `value` in
 * `text` is at `before.length`. By construction the variant of criteria 1.1 to
 * 1.6 equals `BIG_NUMBER_FAMILY_VARIANT[family]`. Texts are trimmed.
 */
export const bigNumberCaseArb: fc.Arbitrary<BigNumberCase> = fc
  .constantFrom<BigNumberFamily>(
    'currency', 'percent', 'multiplier-suffix', 'multiplier-text', 'scaled-count', 'plain', 'chinese-numeral',
  )
  .chain((family) => {
    // Families checked before multiplier may be followed by any text; the
    // others must not be followed by a multiplier marker.
    const after =
      family === 'multiplier-text'
        ? multiplierAfter
        : family === 'currency' || family === 'percent' || family === 'multiplier-suffix'
          ? fc.oneof(safeAfter, multiplierAfter)
          : safeAfter;
    return fc.record({
      family: fc.constant(family),
      value: familyValue[family],
      before: valueBefore,
      after,
    });
  })
  .map((c) => ({ ...c, text: c.before + c.value + c.after }));

// ----- Direction words (P78) ------------------------------------------------

/** Up_Words: Chinese substrings (criterion 2.2). */
export const UP_WORDS_ZH = ['增长', '增加', '上涨', '上升', '提升', '提高', '翻倍', '翻番', '涨', '多了'] as const;
/** Up_Words: English whole words, ignoring case (criterion 2.2). */
export const UP_WORDS_EN = [
  'up', 'rise', 'rises', 'rose', 'risen', 'rising', 'grow', 'grows', 'grew', 'grown', 'growth',
  'increase', 'increases', 'increased', 'gain', 'gained', 'jump', 'jumped', 'surge', 'surged',
  'double', 'doubled', 'triple', 'tripled',
] as const;
/** Down_Words: Chinese substrings (criterion 2.3). */
export const DOWN_WORDS_ZH = ['下降', '减少', '下跌', '降低', '跌', '缩减', '缩水', '少了'] as const;
/** Down_Words: English whole words, ignoring case (criterion 2.3). */
export const DOWN_WORDS_EN = [
  'down', 'fall', 'falls', 'fell', 'fallen', 'drop', 'drops', 'dropped', 'decrease', 'decreases',
  'decreased', 'decline', 'declined', 'cut', 'shrink', 'shrank',
] as const;
/** Comparatives that count as Up_Words unless the next word is `than` (criterion 2.4). */
export const UP_COMPARATIVES = ['more', 'higher'] as const;
/** Comparatives that count as Down_Words unless the next word is `than` (criterion 2.4). */
export const DOWN_COMPARATIVES = ['fewer', 'less', 'lower'] as const;
/**
 * English filler: no Up_Word, Down_Word, comparative, or `than`.
 */
export const DIRECTION_FILLER_EN = [
  'revenue', 'users', 'the', 'team', 'people', 'this', 'year', 'we', 'sales', 'about', 'percent',
  'shipped', 'customers', 'now', 'it', 'by',
] as const;
/**
 * Chinese filler: shares no character with any Chinese Up_Word or Down_Word,
 * so joining tokens never creates one across a token boundary.
 */
export const DIRECTION_FILLER_ZH = ['我们', '今年', '用户', '收入', '公司', '大约', '人', '的', '产品', '去年', '比'] as const;

/** One token of a direction text and the count it adds under Requirement 2. */
export interface DirectionToken {
  text: string;
  effect: 'up' | 'down' | 'none';
}

/** A direction text and the tokens it was joined from. */
export interface DirectionCase {
  text: string;
  tokens: DirectionToken[];
}

/** Random letter case for an English token: lower, Capitalized, or UPPER. */
const englishCase = (word: string): fc.Arbitrary<string> =>
  fc.constantFrom(
    word.toLowerCase(),
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    word.toUpperCase(),
  );

const comparativeToken = (words: readonly string[], effect: 'up' | 'down'): fc.Arbitrary<DirectionToken> =>
  fc
    .tuple(fc.constantFrom(...words), fc.boolean())
    .chain(([w, than]) =>
      englishCase(than ? `${w} than` : w).map((text) => ({ text, effect: than ? ('none' as const) : effect })),
    );

/** One direction token: Up_Word, Down_Word, comparative with or without `than`, or filler (EN or ZH). */
export const directionTokenArb: fc.Arbitrary<DirectionToken> = fc.oneof(
  fc.constantFrom(...UP_WORDS_ZH).map((text) => ({ text, effect: 'up' as const })),
  fc.constantFrom(...UP_WORDS_EN).chain(englishCase).map((text) => ({ text, effect: 'up' as const })),
  fc.constantFrom(...DOWN_WORDS_ZH).map((text) => ({ text, effect: 'down' as const })),
  fc.constantFrom(...DOWN_WORDS_EN).chain(englishCase).map((text) => ({ text, effect: 'down' as const })),
  comparativeToken(UP_COMPARATIVES, 'up'),
  comparativeToken(DOWN_COMPARATIVES, 'down'),
  {
    weight: 3,
    arbitrary: fc.oneof(
      fc.constantFrom(...DIRECTION_FILLER_EN).chain(englishCase),
      fc.constantFrom(...DIRECTION_FILLER_ZH),
      fc.constantFrom('35%', '300', '2万', '$3.5'),
    ).map((text) => ({ text, effect: 'none' as const })),
  },
);

/**
 * Texts of 0 to 8 direction tokens joined by non-empty separators (space,
 * `, `, `，`, `。`), so English whole words stay whole. A comparative tagged
 * `up` or `down` is never followed by the word `than` anywhere later in the
 * text's word sequence. Reference model: `up` with an Up_Word and no
 * Down_Word, `down` with a Down_Word and no Up_Word, else `none`.
 */
export const directionCaseArb: fc.Arbitrary<DirectionCase> = fc
  .array(fc.tuple(directionTokenArb, fc.constantFrom(' ', ', ', '，', '。')), { maxLength: 8 })
  .map((pairs) => ({
    tokens: pairs.map(([t]) => t),
    text: pairs.map(([t, sep], i) => (i === 0 ? t.text : sep + t.text)).join(''),
  }));

// ----- Speaker forms (P79) --------------------------------------------------

/** English `<V>` (criterion 3.3). */
export const SPEECH_VERBS_EN = [
  'said', 'says', 'asked', 'asks', 'told us', 'wrote', 'writes', 'explained', 'added', 'replied',
] as const;
/** Chinese `<V>` (criterion 3.6). */
export const SPEECH_VERBS_ZH = ['说', '说道', '表示', '问', '问道', '写道', '指出', '强调', '提到', '回答', '感叹', '讲'] as const;
/** Fixed Chinese `<M>` (criterion 3.6). */
export const SPEECH_MODIFIERS_ZH = ['也', '还', '又', '曾', '曾经', '就', '便'] as const;
/** English pronouns that are never a Speaker (criterion 3.5). */
export const PRONOUNS_EN = ['He', 'She', 'They', 'I', 'We', 'You', 'It'] as const;
/** Chinese pronouns that are never a Speaker (criterion 3.7). */
export const PRONOUNS_ZH = ['他', '她', '它', '我', '你', '他们', '她们', '我们', '你们', '大家'] as const;

const SPEAKER_NAMES_EN = ['Lisa', 'Su', 'Tim', 'Cook', 'Ada', 'Grace', 'Hopper', 'Jensen', 'Huang', 'Marie', 'Satya'];
const SPEAKER_NOUNS_EN = ['host', 'guest', 'team', 'lead', 'product', 'manager', 'founder', 'editor'];

/**
 * Accepted English `<S>` (criterion 3.5): one to four capitalized names, or
 * `the`/`The`/`our`/`Our`/`my`/`My` plus one or two lowercase words.
 */
export const englishSpeakerArb: fc.Arbitrary<string> = fc.oneof(
  fc.array(fc.constantFrom(...SPEAKER_NAMES_EN), { minLength: 1, maxLength: 4 }).map((w) => w.join(' ')),
  fc
    .tuple(
      fc.constantFrom('the', 'The', 'our', 'Our', 'my', 'My'),
      fc.array(fc.constantFrom(...SPEAKER_NOUNS_EN), { minLength: 1, maxLength: 2 }),
    )
    .map(([d, w]) => [d, ...w].join(' ')),
);

/**
 * Accepted Chinese `<S>` (criterion 3.7): 1 to 8 code points of Han, Latin,
 * spaces, or `·`, never a pronoun. None ends with a modifier character, `着`,
 * or `地`, and none contains a speech verb, so `<S><M><V>` splits one way only.
 */
export const chineseSpeakerArb: fc.Arbitrary<string> = fc.constantFrom(
  '主持人', '张三', '李老师', '王小明', '马斯克', '埃隆·马斯克', '嘉宾', '老王', 'Lisa', 'Tim Cook', '苏姿丰',
);

/**
 * Chinese `<M>`: empty, a fixed modifier, or one Han character plus `着` or
 * `地`. Longer Han runs (`激动地`) are left out: with them `<S><M>` has more
 * than one split and the Speaker is ambiguous.
 */
export const chineseModifierArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant(''),
  fc.constantFrom(...SPEECH_MODIFIERS_ZH),
  fc.constantFrom('笑着', '急着', '叹着', '轻轻地'.slice(1)),
);

const englishQuoteArb = fc.constantFrom('We ship', 'Stay hungry', 'Keep it simple', 'Ship it now', 'Why not');
const chineseQuoteArb = fc.constantFrom('慢慢来。', '保持好奇', '我们会坚持下去', '这是第一步！', '为什么不呢？');

/** Which P79 text form a SpeakerCase uses. */
export type SpeakerForm = 'en-before' | 'en-after' | 'en-after-verb-first' | 'zh-before';

/** A quotation text with an attribution and the Speaker it must yield. */
export interface SpeakerCase {
  form: SpeakerForm;
  /** The `<S>` placed in the text (an accepted Speaker or a pronoun). */
  subject: string;
  verb: string;
  /** Chinese `<M>` (`''` for English forms). */
  modifier: string;
  /** Quoted text without delimiters. */
  quote: string;
  text: string;
  /** Expected Speaker: `subject`, or null when `subject` is a pronoun. */
  expected: string | null;
}

/**
 * Speaker texts in the P79 forms: `S V, "Q"`, `"Q," S V.`, `"Q," V S.`, and
 * `S<M>V：「Q」` (with `“”`/`『』` delimiters and `：`/`:`/`，`/`,`/no trailing
 * mark), optionally after a lead clause ending in `,` or `，`. In about one case
 * in four the subject is a pronoun and `expected` is null.
 */
export const speakerCaseArb: fc.Arbitrary<SpeakerCase> = fc.oneof(
  fc
    .record({
      form: fc.constantFrom<SpeakerForm>('en-before', 'en-after', 'en-after-verb-first'),
      pronoun: fc.boolean().map((b) => b && Math.random() < 2), // placeholder replaced below
      subject: fc.oneof(
        { weight: 3, arbitrary: englishSpeakerArb.map((s) => ({ s, accepted: true })) },
        { weight: 1, arbitrary: fc.constantFrom(...PRONOUNS_EN).map((s) => ({ s, accepted: false })) },
      ),
      verb: fc.constantFrom(...SPEECH_VERBS_EN),
      quote: englishQuoteArb,
      delims: fc.constantFrom<[string, string]>(['"', '"'], ['“', '”']),
      lead: fc.constantFrom('', '', 'After the show, ', 'In the end; '),
    })
    .map(({ form, subject, verb, quote, delims: [o, c], lead }) => {
      const text =
        form === 'en-before'
          ? `${lead}${subject.s} ${verb}, ${o}${quote}${c}`
          : form === 'en-after'
            ? `${o}${quote},${c} ${subject.s} ${verb}.`
            : `${o}${quote},${c} ${verb} ${subject.s}.`;
      return {
        form,
        subject: subject.s,
        verb,
        modifier: '',
        quote,
        text,
        expected: subject.accepted ? subject.s : null,
      };
    }),
  fc
    .record({
      subject: fc.oneof(
        { weight: 3, arbitrary: chineseSpeakerArb.map((s) => ({ s, accepted: true })) },
        { weight: 1, arbitrary: fc.constantFrom(...PRONOUNS_ZH).map((s) => ({ s, accepted: false })) },
      ),
      modifier: chineseModifierArb,
      verb: fc.constantFrom(...SPEECH_VERBS_ZH),
      quote: chineseQuoteArb,
      delims: fc.constantFrom<[string, string]>(['「', '」'], ['“', '”'], ['『', '』']),
      mark: fc.constantFrom('：', '：', ':', '，', ',', ''),
      lead: fc.constantFrom('', '', '采访的最后，', '节目里，'),
    })
    .map(({ subject, modifier, verb, quote, delims: [o, c], mark, lead }) => ({
      form: 'zh-before' as const,
      subject: subject.s,
      verb,
      modifier,
      quote,
      text: `${lead}${subject.s}${modifier}${verb}${mark}${o}${quote}${c}`,
      expected: subject.accepted ? subject.s : null,
    })),
);

// ----- Timeline labels (P76) ------------------------------------------------

/** Timeline Scene_Variant a generated label must produce (criteria 4.2 to 4.5). */
export type TimelineLabelKind = 'year' | 'date' | 'sequence' | 'plain';

/** A timeline `label` inside an Effective_Text, with its expected Variant_Details. */
export interface TimelineCase {
  kind: TimelineLabelKind;
  label: string;
  text: string;
  /** Expected Date_Parts (criterion 4.6), or null. */
  dateParts: { year: string; day: string } | null;
  /** Expected Step_Position for `sequence` (criterion 4.4), else null. */
  step: 1 | 2 | 3 | null;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December', 'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sept', 'Sep', 'Oct', 'Nov', 'Dec',
];
const yearArb = fc.integer({ min: 1000, max: 2999 }).map(String);
const monthArb = fc.integer({ min: 1, max: 12 });
const dayArb = fc.integer({ min: 1, max: 28 });
const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Sequence markers (criterion 4.4) with their Step_Position. */
export const SEQUENCE_MARKERS: ReadonlyArray<readonly [string, 1 | 2 | 3]> = [
  ['first', 1], ['then', 2], ['next', 2], ['after that', 2], ['finally', 3],
  ['首先', 1], ['然后', 2], ['接着', 2], ['之后', 2], ['最后', 3],
];

const timelineBefore = fc.constantFrom('', 'In ', 'Back in ', '我们在', '回到');
const timelineAfter = fc.constantFrom('', '.', ' we started.', '，我们开始了。', '。');

const labelOnly = (kind: TimelineLabelKind, label: fc.Arbitrary<string>) =>
  label.map((l) => ({ kind, label: l, dateParts: null, step: null }));

const timelineLabelArb: fc.Arbitrary<Omit<TimelineCase, 'text'>> = fc.oneof(
  labelOnly('year', yearArb),
  labelOnly('year', fc.integer({ min: 1, max: 2999 }).map((y) => `${y}年`)),
  // Dates with Date_Parts.
  fc
    .tuple(yearArb, monthArb, fc.option(dayArb, { nil: null }))
    .map(([y, m, d]) => {
      const day = `${m}月${d === null ? '' : `${d}日`}`;
      return { kind: 'date' as const, label: `${y}年${day}`, dateParts: { year: `${y}年`, day }, step: null };
    }),
  fc
    .tuple(fc.constantFrom(...MONTH_NAMES), dayArb, yearArb, fc.constantFrom(', ', ' '))
    .map(([mo, d, y, sep]) => ({
      kind: 'date' as const,
      label: `${mo} ${d}${sep}${y}`,
      dateParts: { year: y, day: `${mo} ${d}` },
      step: null,
    })),
  // Dates without Date_Parts.
  labelOnly('date', fc.tuple(monthArb, dayArb).map(([m, d]) => `${m}月${d}日`)),
  labelOnly('date', fc.tuple(yearArb, monthArb, dayArb).map(([y, m, d]) => `${y}-${pad2(m)}-${pad2(d)}`)),
  labelOnly('date', fc.tuple(monthArb, dayArb).map(([m, d]) => `${m}/${d}`)),
  labelOnly('date', fc.tuple(monthArb, dayArb, yearArb).map(([m, d, y]) => `${m}/${d}/${y}`)),
  labelOnly('date', fc.tuple(fc.constantFrom(...MONTH_NAMES), dayArb).map(([mo, d]) => `${mo} ${d}`)),
  // Sequence markers in any letter case.
  fc
    .constantFrom(...SEQUENCE_MARKERS)
    .chain(([marker, step]) =>
      (/[a-z]/.test(marker) ? englishCase(marker) : fc.constant(marker)).map((label) => ({
        kind: 'sequence' as const,
        label,
        dateParts: null,
        step,
      })),
    ),
);

const leadingLabelWords = fc.constantFrom(
  'Revenue', 'Hello', 'podcast', 'creators', '我们今天讨论内容创作的方法', '视频', '3000', '999', '12345',
  '“Hello”', '(Note)', 'we', 'talk',
);

/**
 * Timeline labels: four-digit years 1000 to 2999, `<digits>年` years, dates
 * with Date_Parts (`2025年3月5日`, `2025年3月`, `March 5, 2025`, `March 5 2025`),
 * dates without (`3月5日`, ISO, `M/D`, `M/D/Y`, `March 5`), sequence markers in
 * any letter case, and Leading_Labels (`plain`, from `leadingLabel` of a text
 * with no year, date, or marker; includes `3000`, `999`, `12345`). Year, date,
 * and marker labels sit inside a digit-free `before` and `after` text.
 */
export const timelineCaseArb: fc.Arbitrary<TimelineCase> = fc.oneof(
  { weight: 4, arbitrary: fc
    .tuple(timelineLabelArb, timelineBefore, timelineAfter)
    .map(([c, b, a]) => ({ ...c, text: (b + c.label + a).trim() })) },
  {
    weight: 1,
    arbitrary: fc
      .array(leadingLabelWords, { minLength: 1, maxLength: 4 })
      .map((words) => {
        const text = words.join(' ');
        return { kind: 'plain' as const, label: leadingLabel(text), text, dateParts: null, step: null };
      }),
  },
);

// ----- Keyword-highlight scenes (P76, P86) ----------------------------------

const KEYWORD_VOCAB = [
  'creators', 'podcast', 'video', 'audience', 'story', 'editing', 'rhythm', 'scene',
  '内容创作', '视频', '观众', '节奏', '故事', '剪辑',
];
// Never a substring of a text built from KEYWORD_VOCAB.
const ABSENT_KEYWORDS = ['zebra', 'quasar', '火星', '咖啡'];
const keywordEnding = fc.constantFrom('', '.', '。', '!', '?', '？', '?”', '？」', '?)', '？）', '?』');

/** A keyword-highlight Scene with keywords that do and do not occur in its text. */
export interface KeywordSceneCase {
  scene: Scene;
  /** The keywords that occur in `scene.text` (any order). */
  occurring: string[];
  /** Text ending: `question` when it ends with `?`/`？` plus optional closers. */
  variant: 'statement' | 'question';
}

/**
 * Keyword-highlight Scenes: text of 1 to 8 vocabulary words (with space or no
 * separator) plus an ending (`.`, `。`, `?`, `？`, optionally followed by
 * closing quotes or brackets); 1 to 3 keywords mixing words from the text and
 * words that never occur (sometimes all absent, Requirement 5.7).
 */
export const keywordSceneArb: fc.Arbitrary<KeywordSceneCase> = fc
  .record({
    words: fc.array(fc.constantFrom(...KEYWORD_VOCAB), { minLength: 1, maxLength: 8 }),
    sep: fc.constantFrom(' ', ''),
    ending: keywordEnding,
    durationMs: displayDuration,
  })
  .chain(({ words, sep, ending, durationMs }) => {
    const present = [...new Set(words)];
    return fc
      .tuple(
        fc.subarray(present, { maxLength: Math.min(3, present.length) }),
        fc.subarray(ABSENT_KEYWORDS, { maxLength: Math.min(3, ABSENT_KEYWORDS.length) }),
      )
      .filter(([p, a]) => p.length + a.length >= 1 && p.length + a.length <= 3)
      .chain(([p, a]) => fc.shuffledSubarray([...p, ...a], { minLength: p.length + a.length }))
      .map((keywords) => {
        const text = words.join(sep) + ending;
        const scene: Scene = {
          index: 0,
          text,
          template: 'keyword-highlight',
          templateSource: 'auto',
          durationMs,
          data: { keywords },
        };
        return {
          scene,
          occurring: keywords.filter((k) => text.includes(k)),
          variant: /[?？]/.test(ending) ? ('question' as const) : ('statement' as const),
        };
      });
  });

// ----- Validator-accepted Scenes of every template (P76, P80 to P83, P89, P90)

const sceneOf = (
  template: SceneTemplate,
  text: string,
  data: Scene['data'],
  durationMs: number,
  templateSource: 'auto' | 'manual' = 'manual',
): Scene => ({ index: 0, text, template, templateSource, durationMs, data });

/** Scenes from `buildEditedStoryboard` over generated transcripts and overrides. */
const editedStoryboardSceneArb: fc.Arbitrary<Scene> = storyboardWithOverrides
  .map(({ auto, overrides }) => buildEditedStoryboard(auto, overrides).scenes)
  .filter((scenes) => scenes.length > 0)
  .chain((scenes) => fc.constantFrom(...scenes))
  .map((s) => ({ ...s, index: 0 }));

const unrelatedSceneText: fc.Arbitrary<string> = fc
  .oneof(nonEmptyEditedText, fc.string({ unit: 'grapheme', minLength: 1, maxLength: 60 }))
  .map(normalizeEditedText)
  .filter((t) => t !== '');

/** A Manual_Template forced on unrelated text, with Data_Deriver data (fallbacks included). */
const manualSceneArb: fc.Arbitrary<Scene> = fc
  .tuple(sceneTemplate, unrelatedSceneText, displayDuration)
  .map(([template, text, d]) => sceneOf(template, text, deriveData(template, text), d));

/** Validator-accepted but unusual data: empty strings, non-occurring values, odd keywords. */
const oddDataSceneArb: fc.Arbitrary<Scene> = fc
  .tuple(sceneTemplate, unrelatedSceneText, displayDuration)
  .chain(([template, text, d]) => {
    const anyString = fc.oneof(
      fc.constantFrom('', ' ', '三倍', 'Revenue', '$', '%', '0', '00012', '1234567890123456789', '“', '年'),
      fc.string({ unit: 'grapheme', maxLength: 20 }),
    );
    const data: fc.Arbitrary<Scene['data']> =
      template === 'keyword-highlight'
        ? fc.array(anyString, { minLength: 1, maxLength: 3 }).map((keywords) => ({ keywords }))
        : template === 'big-number'
          ? anyString.map((value) => ({ value }))
          : template === 'quote'
            ? anyString.map((quote) => ({ quote }))
            : anyString.map((label) => ({ label }));
    return data.map((dt) => sceneOf(template, text, dt, d));
  });

/**
 * Scenes that the Storyboard_Validator accepts (as version `"1.1"` scenes with
 * `templateSource`; `index` is 0, so re-index when wrapping them in a
 * Storyboard), covering every template: edited-storyboard scenes, family
 * scenes (big-number values, timeline labels, speaker quotes, keyword
 * scenes), Manual_Templates on unrelated text, and unusual but valid data.
 */
export const visualSceneArb: fc.Arbitrary<Scene> = fc.oneof(
  { weight: 2, arbitrary: editedStoryboardSceneArb },
  {
    weight: 1,
    arbitrary: fc
      .tuple(bigNumberCaseArb, displayDuration)
      .map(([c, d]) => sceneOf('big-number', c.text, { value: c.value }, d, 'auto')),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(timelineCaseArb, displayDuration)
      .map(([c, d]) => sceneOf('timeline', c.text, { label: c.label }, d, 'auto')),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(speakerCaseArb, displayDuration)
      .map(([c, d]) => sceneOf('quote', c.text, { quote: c.quote }, d, 'auto')),
  },
  { weight: 1, arbitrary: keywordSceneArb.map((c) => c.scene) },
  { weight: 2, arbitrary: manualSceneArb },
  { weight: 1, arbitrary: oddDataSceneArb },
);

// ----- Line breaking (P87, P88) ---------------------------------------------

/** Line_Start_Prohibited characters (criterion 11.1). */
export const LINE_START_PROHIBITED_CHARS = [
  '，', '。', '、', '．', '：', '；', '！', '？', '）', '」', '』', '》', '〉', '】', '〕', '”', '’',
  '…', '‥', '·', 'ー', '々', ',', '.', ';', ':', '!', '?', ')', ']', '}', '%', '％',
] as const;
/** Line_End_Prohibited characters (criterion 11.2). */
export const LINE_END_PROHIBITED_CHARS = [
  '（', '「', '『', '《', '〈', '【', '〔', '“', '‘', '(', '[', '{', '$', '¥', '€', '£',
] as const;

type MixedTokenKind = 'han' | 'kana' | 'latin' | 'group' | 'start' | 'end' | 'pair' | 'space';
interface MixedToken {
  kind: MixedTokenKind;
  text: string;
}

/** A Number_Unit_Group placed in a mixed text, at UTF-16 offset `start`. */
export interface NumberUnitGroupAt {
  start: number;
  text: string;
}

/** A mixed CJK/Latin block text and the Number_Unit_Groups placed in it. */
export interface MixedTextCase {
  text: string;
  groups: NumberUnitGroupAt[];
}

/** Number_Unit_Groups (criterion 11.3): optional currency, number, optional unit. */
export const numberUnitGroupArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom('', '', '$', '¥', '€', '£'),
    fc.oneof(numberPartArb.map((n) => n.text), fc.integer({ min: 0, max: 999 }).map(String)),
    fc.constantFrom('', '%', '％', '万', '亿', '千', '倍', '元', 'x', '×'),
  )
  .map(([c, n, u]) => c + n + u);

const mixedTokenArb: fc.Arbitrary<MixedToken> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc
      .constantFrom('中', '文', '我', '们', '今', '天', '讨', '论', '视', '频', '创', '作', '的', '是', '好')
      .map((text) => ({ kind: 'han' as const, text })),
  },
  { weight: 1, arbitrary: fc.constantFrom('の', 'ア', 'カ', 'す').map((text) => ({ kind: 'kana' as const, text })) },
  {
    weight: 3,
    arbitrary: fc
      .constantFrom('SceneBeat', 'podcast', 'AI', 'video', "don't", 'e-mail', 'v1.2', 'a/b', 'user@host', 'extraordinarily')
      .map((text) => ({ kind: 'latin' as const, text })),
  },
  { weight: 2, arbitrary: numberUnitGroupArb.map((text) => ({ kind: 'group' as const, text })) },
  { weight: 3, arbitrary: fc.constantFrom(...LINE_START_PROHIBITED_CHARS).map((text) => ({ kind: 'start' as const, text })) },
  { weight: 2, arbitrary: fc.constantFrom(...LINE_END_PROHIBITED_CHARS).map((text) => ({ kind: 'end' as const, text })) },
  { weight: 1, arbitrary: fc.constantFrom('……', '——').map((text) => ({ kind: 'pair' as const, text })) },
  { weight: 2, arbitrary: fc.constantFrom(' ', ' ', '  ').map((text) => ({ kind: 'space' as const, text })) },
);

const WORDISH: ReadonlySet<MixedTokenKind> = new Set<MixedTokenKind>(['latin', 'group']);
const EXTENDS_GROUP_BEFORE = new Set(['$', '¥', '€', '£', '.', ',', '，']);
const EXTENDS_GROUP_AFTER = new Set(['%', '％', '.', ',', '，']);

/** True when `a` directly followed by `b` would merge or extend a word or Number_Unit_Group. */
function needsSpace(a: MixedToken, b: MixedToken): boolean {
  if (WORDISH.has(a.kind) && WORDISH.has(b.kind)) return true;
  if (b.kind === 'group' && EXTENDS_GROUP_BEFORE.has(a.text)) return true;
  if (a.kind === 'group' && EXTENDS_GROUP_AFTER.has(b.text)) return true;
  return false;
}

/**
 * Mixed Chinese, kana, and Latin text (1 to 60 tokens) with Latin runs that
 * have in-word punctuation, Number_Unit_Groups, Line_Start_Prohibited and
 * Line_End_Prohibited characters, `……` and `——` pairs, and spaces. A space is
 * inserted wherever adjacency would merge two runs or extend a group, so each
 * listed group is exactly one Number_Unit_Group of the text. May start or end
 * with a prohibited character or a space.
 */
export const mixedTextArb: fc.Arbitrary<MixedTextCase> = fc
  .array(mixedTokenArb, { minLength: 1, maxLength: 60 })
  .map((tokens) => {
    let text = '';
    const groups: NumberUnitGroupAt[] = [];
    tokens.forEach((tok, i) => {
      if (i > 0 && needsSpace(tokens[i - 1], tok)) text += ' ';
      if (tok.kind === 'group') groups.push({ start: text.length, text: tok.text });
      text += tok.text;
    });
    return { text, groups };
  });

// ----- Monotone measure functions (P85, P87 to P89) -------------------------

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;

/**
 * Monotone measure functions: the width of a text is the sum of positive
 * per-code-point widths, each proportional to `font.sizePx`, so adding
 * characters never makes a text narrower. Either the hashed factors of
 * `measureFn` or class widths (CJK about 1 em, Latin letters and digits 0.45
 * to 0.7 em, other characters 0.25 to 1 em).
 */
export const monotoneMeasureFn: fc.Arbitrary<MeasureFn> = fc.oneof(
  measureFn,
  fc
    .record({
      cjk: fc.double({ min: 0.9, max: 1.1, noNaN: true }),
      latin: fc.double({ min: 0.45, max: 0.7, noNaN: true }),
      other: fc.double({ min: 0.25, max: 1, noNaN: true }),
    })
    .map(({ cjk, latin, other }) => {
      const fn: MeasureFn = (text, font) => {
        let w = 0;
        for (const ch of text) {
          const f = CJK_RE.test(ch) ? cjk : /[A-Za-z0-9]/.test(ch) ? latin : other;
          w += f * font.sizePx;
        }
        return w;
      };
      return fn;
    }),
);

/** Font sizes in px for line-breaking properties (Floor_Sizes up to `hero` defaults). */
export const fontSizePxArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(26, 30, 34, 42, 44, 62, 68, 78, 88, 96, 180, 220),
  fc.integer({ min: 10, max: 240 }),
);

// ----- Durations, motion modes, elapsed times (P80 to P83, P86, P90) --------

/** Display_Durations in [2000, 8000], biased to 2000, 3500 (where 0.4 × D = 1400), and 8000. */
export const sceneDurationArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 1, arbitrary: fc.constantFrom(2000, 2001, 2400, 3499, 3500, 3501, 7999, 8000) },
  { weight: 3, arbitrary: displayDuration },
);

/** Motion_Mode (`full` for the Video_Renderer, `reduced` for a reduced-motion Player). */
export type MotionModeValue = 'full' | 'reduced';
export const motionModeArb: fc.Arbitrary<MotionModeValue> = fc.constantFrom<MotionModeValue>('full', 'reduced');

/**
 * Elapsed times in [0, durationMs], biased to 0, the Settle_Time
 * `min(1400, 0.4 × D)` and its neighbours, 200 and 250 ms, the Exit_Start
 * `D - 240` and its neighbours, `D - 1`, and `D`; plus uniform integers and doubles.
 */
export const elapsedTimeArb = (durationMs: number): fc.Arbitrary<number> => {
  const settle = Math.min(1400, 0.4 * durationMs);
  const exit = durationMs - 240;
  const marks = [0, 200, 250, settle - 1, settle, settle + 1, exit - 1, exit, exit + 1, durationMs - 1, durationMs]
    .filter((t) => t >= 0 && t <= durationMs);
  return fc.oneof(
    { weight: 2, arbitrary: fc.constantFrom(...marks) },
    { weight: 3, arbitrary: fc.integer({ min: 0, max: durationMs }) },
    { weight: 1, arbitrary: fc.double({ min: 0, max: durationMs, noNaN: true }) },
  );
};

/** A Display_Duration and an elapsed time inside it. */
export const durationAndElapsedArb: fc.Arbitrary<{ durationMs: number; elapsedMs: number }> = sceneDurationArb.chain(
  (durationMs) => elapsedTimeArb(durationMs).map((elapsedMs) => ({ durationMs, elapsedMs })),
);

// ----- Playback event sequences (P91) ---------------------------------------

/**
 * One playback event for the Preview_Clock at clock time `atMs`: play, pause,
 * a scene change (new Scene with its Display_Duration), a retime of the
 * current Scene (new Display_Duration), or an Aspect_Ratio change.
 */
export type PlaybackEventSpec =
  | { type: 'play'; atMs: number }
  | { type: 'pause'; atMs: number }
  | { type: 'scene-change'; atMs: number; durationMs: number }
  | { type: 'retime'; atMs: number; durationMs: number }
  | { type: 'ratio-change'; atMs: number; ratio: AspectRatioId };

/** The first Scene and play state at `startMs`, then events at strictly increasing times. */
export interface PlaybackScenario {
  startMs: number;
  initial: { durationMs: number; playing: boolean };
  events: PlaybackEventSpec[];
}

type PlaybackEventBody =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'scene-change'; durationMs: number }
  | { type: 'retime'; durationMs: number }
  | { type: 'ratio-change'; ratio: AspectRatioId };

const playbackEventBodyArb: fc.Arbitrary<PlaybackEventBody> = fc.oneof(
  fc.constant({ type: 'play' as const }),
  fc.constant({ type: 'pause' as const }),
  sceneDurationArb.map((durationMs) => ({ type: 'scene-change' as const, durationMs })),
  sceneDurationArb.map((durationMs) => ({ type: 'retime' as const, durationMs })),
  aspectRatioIdArb.map((ratio) => ({ type: 'ratio-change' as const, ratio })),
);

/** Gaps between events: often inside the Entrance_Phase, sometimes past a whole Scene. */
const eventGapArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 1, max: 1500 }) },
  { weight: 2, arbitrary: fc.integer({ min: 1, max: 9000 }) },
  { weight: 1, arbitrary: fc.double({ min: 0.5, max: 400, noNaN: true }) },
);

/**
 * Playback scenarios: a start time 0 to 1,000,000 ms, a first Scene (duration
 * and play state), and up to 20 play, pause, scene-change, retime, and
 * ratio-change events at strictly increasing times. Play while playing and
 * pause while paused can occur (they must leave the clock unchanged).
 */
export const playbackScenarioArb: fc.Arbitrary<PlaybackScenario> = fc
  .record({
    startMs: fc.integer({ min: 0, max: 1_000_000 }),
    initial: fc.record({ durationMs: sceneDurationArb, playing: fc.boolean() }),
    steps: fc.array(fc.tuple(eventGapArb, playbackEventBodyArb), { maxLength: 20 }),
  })
  .map(({ startMs, initial, steps }) => {
    let at = startMs;
    const events = steps.map(([gap, body]): PlaybackEventSpec => {
      at += gap;
      return { ...body, atMs: at };
    });
    return { startMs, initial, events };
  });

// ---------------------------------------------------------------------------
// scenebeat-presenter-mode (P92 to P99): key inputs, Presenter_Event,
// Visibility_Event, and Wake_Lock event sequences, Screen_Sizes, and
// Display_Duration lists with Navigation_Command sequences
// ---------------------------------------------------------------------------

/** `false` three times as often as `true`, so modifier-free keys stay common. */
const mostlyFalseArb: fc.Arbitrary<boolean> = fc.oneof(
  { weight: 3, arbitrary: fc.constant(false) },
  { weight: 1, arbitrary: fc.constant(true) },
);

/** Every Navigation_Command, including `exit`. */
export const navigationCommandArb: fc.Arbitrary<NavigationCommand> = fc.constantFrom<NavigationCommand>(
  'next',
  'previous',
  'first',
  'last',
  'exit',
);

/** The Navigation_Commands that move the index (no `exit`). */
export type MoveCommand = Exclude<NavigationCommand, 'exit'>;
export const moveCommandArb: fc.Arbitrary<MoveCommand> = fc.constantFrom<MoveCommand>('next', 'previous', 'first', 'last');

export const surfaceKindArb: fc.Arbitrary<SurfaceKind> = fc.constantFrom<SurfaceKind>('pending', 'fullscreen', 'overlay');

/** Keys with a fixed rule in the Key_Map (navigation table plus Escape, F5, Tab). */
export const PRESENTER_RULE_KEYS: readonly string[] = [
  ...NEXT_KEYS,
  ...PREVIOUS_KEYS,
  'Home',
  'End',
  'Escape',
  'F5',
  'Tab',
];

/** `KeyboardEvent.key` values: rule keys, printable characters, other named keys, and random strings. */
export const presenterKeyArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom(...PRESENTER_RULE_KEYS) },
  { weight: 2, arbitrary: fc.oneof(fc.string({ minLength: 1, maxLength: 1 }), fc.constantFrom('a', 'K', '5', '。', '字')) },
  { weight: 1, arbitrary: fc.constantFrom('Shift', 'Control', 'F1', 'F12', 'Insert', 'Delete', 'ArrowRightX', 'enter', 'escape', 'Spacebar', 'Unidentified') },
  { weight: 1, arbitrary: fc.string({ maxLength: 12 }) },
);

/** One keydown as seen by `mapPresenterKey`. */
export const keyInputArb: fc.Arbitrary<KeyInput> = fc.record({
  key: presenterKeyArb,
  repeat: mostlyFalseArb,
  ctrlKey: mostlyFalseArb,
  metaKey: mostlyFalseArb,
  altKey: mostlyFalseArb,
  shiftKey: fc.boolean(),
  onButton: fc.boolean(),
  surface: surfaceKindArb,
});

/** Scene indices around `[0, 19]`, including negatives and values past the end. */
const presenterIndexArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: 19 }) },
  { weight: 1, arbitrary: fc.integer({ min: -3, max: 24 }) },
);

type OpenEvent = Extract<PresenterEvent, { type: 'open' }>;
type SyncEvent = Extract<PresenterEvent, { type: 'sync' }>;

/** `open` with an index, a total in `[minTotal, 20]` (default 0), and Fullscreen API availability. */
export const presenterOpenEventArb = (opts: { minTotal?: number } = {}): fc.Arbitrary<OpenEvent> =>
  fc.record({
    type: fc.constant('open' as const),
    index: presenterIndexArb,
    total: fc.integer({ min: opts.minTotal ?? 0, max: 20 }),
    fullscreenAvailable: fc.boolean(),
  });

/** `sync` with a random `playbackIndex`, `playing`, `total` in `[minTotal, 20]` (default 0), and `storyboardChanged`. */
export const presenterSyncEventArb = (opts: { minTotal?: number } = {}): fc.Arbitrary<SyncEvent> =>
  fc.record({
    type: fc.constant('sync' as const),
    total: fc.integer({ min: opts.minTotal ?? 0, max: 20 }),
    storyboardChanged: mostlyFalseArb,
    playbackIndex: presenterIndexArb,
    playing: fc.boolean(),
  });

export interface PresenterEventOptions {
  /** Include `open` events (P98 interleavings). Default false. */
  open?: boolean;
  /** Include `command exit`. Default true. */
  exit?: boolean;
  /** Include `fullscreen-entered`, `fullscreen-failed`, and `fullscreen-left`. Default true. */
  fullscreen?: boolean;
  /** Lowest `total` of `sync` (and `open`) events; 1 keeps the Storyboard non-empty. Default 0. */
  minSyncTotal?: number;
}

/** One Presenter_Event: `command`, `set-mode`, `hidden`, the fullscreen events, `sync`, and optionally `open`. */
export const presenterEventArb = (opts: PresenterEventOptions = {}): fc.Arbitrary<PresenterEvent> => {
  const minTotal = opts.minSyncTotal ?? 0;
  const arbs: Array<fc.WeightedArbitrary<PresenterEvent>> = [
    {
      weight: 4,
      arbitrary: (opts.exit ?? true ? navigationCommandArb : moveCommandArb).map(
        (command): PresenterEvent => ({ type: 'command', command }),
      ),
    },
    {
      weight: 2,
      arbitrary: fc.constantFrom<AdvanceMode>('manual', 'auto').map((mode): PresenterEvent => ({ type: 'set-mode', mode })),
    },
    { weight: 1, arbitrary: fc.constant<PresenterEvent>({ type: 'hidden' }) },
    { weight: 3, arbitrary: presenterSyncEventArb({ minTotal }) },
  ];
  if (opts.fullscreen ?? true) {
    arbs.push({
      weight: 2,
      arbitrary: fc.constantFrom<PresenterEvent>(
        { type: 'fullscreen-entered' },
        { type: 'fullscreen-failed' },
        { type: 'fullscreen-left' },
      ),
    });
  }
  if (opts.open ?? false) arbs.push({ weight: 1, arbitrary: presenterOpenEventArb({ minTotal }) });
  return fc.oneof(...arbs);
};

/** Up to 40 Presenter_Events. */
export const presenterEventsArb = (opts: PresenterEventOptions = {}): fc.Arbitrary<PresenterEvent[]> =>
  fc.array(presenterEventArb(opts), { maxLength: 40 });

/** An opening `open` event (total 1 to 20) followed by up to 40 Presenter_Events. */
export interface PresenterScenario {
  open: OpenEvent;
  events: PresenterEvent[];
}

export const presenterScenarioArb = (opts: PresenterEventOptions = {}): fc.Arbitrary<PresenterScenario> =>
  fc.record({ open: presenterOpenEventArb({ minTotal: 1 }), events: presenterEventsArb(opts) });

// ----- Visibility_Event sequences (P96) -------------------------------------

/**
 * Control_Visibility timelines: an opening time, Visibility_Events whose
 * times never decrease (`atMs` is the time of each event, also for those
 * without an `at` field), and a query time at or after the last event, biased
 * to the 2000 ms Controls_Hide_Delay boundary.
 */
export interface VisibilityScenario {
  openAt: number;
  events: Array<{ atMs: number; event: VisibilityEvent }>;
  queryAt: number;
}

type VisibilityBody =
  | { type: 'activity' }
  | { type: 'reveal' }
  | { type: 'focus'; inside: boolean; keyboard: boolean }
  | { type: 'hover'; inside: boolean }
  | { type: 'navigation' };

const visibilityBodyArb: fc.Arbitrary<VisibilityBody> = fc.oneof(
  fc.constant({ type: 'activity' as const }),
  fc.constant({ type: 'reveal' as const }),
  fc.record({ type: fc.constant('focus' as const), inside: fc.boolean(), keyboard: fc.boolean() }),
  fc.record({ type: fc.constant('hover' as const), inside: fc.boolean() }),
  fc.constant({ type: 'navigation' as const }),
);

/** Non-negative gaps between Visibility_Events: 0, around the hide delay, and wider. */
const visibilityGapArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 1, arbitrary: fc.constantFrom(0, 1, 1999, 2000, 2001) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 3000 }) },
  { weight: 1, arbitrary: fc.double({ min: 0, max: 5000, noNaN: true }) },
);

export const visibilityScenarioArb: fc.Arbitrary<VisibilityScenario> = fc
  .record({
    openAt: fc.integer({ min: 0, max: 1_000_000 }),
    steps: fc.array(fc.tuple(visibilityGapArb, visibilityBodyArb), { maxLength: 30 }),
    queryGap: visibilityGapArb,
  })
  .map(({ openAt, steps, queryGap }) => {
    let at = openAt;
    const events = steps.map(([gap, body]) => {
      at += gap;
      const event: VisibilityEvent =
        body.type === 'activity' || body.type === 'reveal' ? { type: body.type, at } : body;
      return { atMs: at, event };
    });
    return { openAt, events, queryAt: at + queryGap };
  });

// ----- Wake_Lock event sequences (P97) ---------------------------------------

/** Initial page visibility and Wake_Lock events. */
export interface WakeLockScenario {
  initialVisible: boolean;
  events: WakeLockEvent[];
}

type WakeLockIntent = WakeLockEvent['type'];

/**
 * Wake_Lock scenarios: random `open`, `close`, `visible`, `hidden`, and
 * `released` events; `granted` and `rejected` stand for the browser's answer
 * to a request, so each one is kept only while a `request` effect of
 * `wakeLockStep` is still unanswered (it may arrive after `close`) and is
 * dropped otherwise.
 */
export const wakeLockScenarioArb: fc.Arbitrary<WakeLockScenario> = fc
  .record({
    initialVisible: fc.boolean(),
    // Answers are weighted up because many are dropped for lack of a pending request.
    intents: fc.array(
      fc.oneof(
        { weight: 1, arbitrary: fc.constantFrom<WakeLockIntent>('open', 'close', 'visible', 'hidden', 'released') },
        { weight: 1, arbitrary: fc.constantFrom<WakeLockIntent>('granted', 'rejected') },
      ),
      { maxLength: 40 },
    ),
  })
  .map(({ initialVisible, intents }) => {
    let state = initialWakeLock(initialVisible);
    let unanswered = 0;
    const events: WakeLockEvent[] = [];
    for (const type of intents) {
      if (type === 'granted' || type === 'rejected') {
        if (unanswered === 0) continue;
        unanswered -= 1;
      }
      const event: WakeLockEvent = { type };
      const step = wakeLockStep(state, event);
      unanswered += step.effects.filter((effect) => effect === 'request').length;
      state = step.state;
      events.push(event);
    }
    return { initialVisible, events };
  });

// ----- Screen_Sizes (P95) ----------------------------------------------------

/** One Screen_Size dimension: 1 to 8000 CSS px (integers and fractions), or below 1, or NaN. */
export const screenDimensionArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 1, max: 8000 }) },
  { weight: 2, arbitrary: fc.double({ min: 1, max: 8000, noNaN: true }) },
  { weight: 1, arbitrary: fc.constantFrom(1, 8000, 0, 0.5, -1, Number.NaN) },
  { weight: 1, arbitrary: fc.double({ min: -1000, max: 0.999, noNaN: true }) },
);

export const screenSizeArb: fc.Arbitrary<ScreenSize> = fc.record({
  width: screenDimensionArb,
  height: screenDimensionArb,
});

// ----- Manual hold scenarios (P94) -------------------------------------------

/** A Navigation_Command (no `exit`) at clock time `atMs`. */
export interface TimedCommand {
  atMs: number;
  command: MoveCommand;
}

/**
 * Display_Durations of 1 to 20 Scenes, a start index, an opening time, up to
 * 20 Navigation_Commands at strictly increasing times after it, and an end
 * time after the last command (sometimes past a whole Display_Duration).
 */
export interface ManualHoldScenario {
  durations: number[];
  startIndex: number;
  openAtMs: number;
  commands: TimedCommand[];
  endMs: number;
}

export const manualHoldScenarioArb: fc.Arbitrary<ManualHoldScenario> = fc
  .array(sceneDurationArb, { minLength: 1, maxLength: 20 })
  .chain((durations) =>
    fc.record({
      durations: fc.constant(durations),
      startIndex: fc.integer({ min: 0, max: durations.length - 1 }),
      openAtMs: fc.integer({ min: 0, max: 1_000_000 }),
      steps: fc.array(fc.tuple(eventGapArb, moveCommandArb), { maxLength: 20 }),
      endGap: fc.oneof(eventGapArb, fc.integer({ min: 8000, max: 20000 })),
    }),
  )
  .map(({ durations, startIndex, openAtMs, steps, endGap }) => {
    let at = openAtMs;
    const commands = steps.map(([gap, command]): TimedCommand => {
      at += gap;
      return { atMs: at, command };
    });
    return { durations, startIndex, openAtMs, commands, endMs: at + endGap };
  });

// ---------------------------------------------------------------------------
// scenebeat-install-showcase (P100 to P104): synthetic JPEGs and JPEG segment
// lists, screenshot entries and file maps, precache URL lists, composition
// layouts and capture sizes, and hostile request targets
// ---------------------------------------------------------------------------

// ----- Synthetic JPEGs (P100, P101) ------------------------------------------

/** One APPn (`E0` to `EF`) or DQT (`DB`) segment placed before the start of frame. */
export interface JpegSegment {
  marker: number;
  payload: Uint8Array;
}

/** Start-of-frame markers the generator uses: baseline, extended, progressive. */
export type JpegSof = 0xc0 | 0xc1 | 0xc2;

/**
 * A synthetic JPEG: `FF D8`, the segments, then a start-of-frame segment of
 * `width` x `height`, then `FF D9`. `fills[i]` extra `FF` fill bytes go before
 * segment `i`; `fills[segments.length]` before the start of frame.
 */
export interface JpegSpec {
  width: number;
  height: number;
  segments: JpegSegment[];
  fills: number[];
  sof: JpegSof;
}

/** Encoded JPEG bytes and the offset just past the width bytes of the start of frame. */
export interface SyntheticJpeg {
  bytes: Uint8Array;
  /** Any truncation to fewer than `sizeEnd` bytes cuts the size bytes. */
  sizeEnd: number;
}

/** Encodes a `JpegSpec`; the reader finds the size at the start of frame. */
export function encodeJpeg(spec: JpegSpec): SyntheticJpeg {
  const out: number[] = [0xff, 0xd8];
  const marker = (code: number, fill: number): void => {
    for (let i = 0; i < fill + 1; i += 1) out.push(0xff);
    out.push(code);
  };
  spec.segments.forEach((segment, i) => {
    marker(segment.marker, spec.fills[i] ?? 0);
    const length = segment.payload.length + 2;
    out.push(length >> 8, length & 0xff, ...segment.payload);
  });
  marker(spec.sof, spec.fills[spec.segments.length] ?? 0);
  // Length 17: precision, height, width, 3 components of 3 bytes.
  out.push(0x00, 0x11, 0x08, spec.height >> 8, spec.height & 0xff, spec.width >> 8, spec.width & 0xff);
  const sizeEnd = out.length;
  out.push(0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9);
  return { bytes: Uint8Array.from(out), sizeEnd };
}

const jpegSegmentArb: fc.Arbitrary<JpegSegment> = fc.record({
  marker: fc.oneof(fc.integer({ min: 0xe0, max: 0xef }), fc.constant(0xdb)),
  payload: fc.uint8Array({ maxLength: 64 }),
});

/** 0 to 4 APPn or DQT segments. */
export const jpegSegmentsArb: fc.Arbitrary<JpegSegment[]> = fc.array(jpegSegmentArb, { maxLength: 4 });

/** A JPEG side: 1 to 3840 px. */
export const imageSideArb: fc.Arbitrary<number> = fc.integer({ min: 1, max: 3840 });

/** A synthetic JPEG of the given (default: any 1 to 3840) size with 0 to 2 fill bytes per marker. */
export function jpegSpecArb(
  widthArb: fc.Arbitrary<number> = imageSideArb,
  heightArb: fc.Arbitrary<number> = imageSideArb,
): fc.Arbitrary<JpegSpec> {
  return fc
    .record({
      width: widthArb,
      height: heightArb,
      segments: jpegSegmentsArb,
      fills: fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 5, maxLength: 5 }),
      sof: fc.constantFrom<JpegSof>(0xc0, 0xc1, 0xc2),
    })
    .map((spec) => ({ ...spec, fills: spec.fills.slice(0, spec.segments.length + 1) }));
}

// ----- Screenshot files (P100) -----------------------------------------------

/** Bytes above which the Screenshot_Checker reports `file-size`. */
const SCREENSHOT_BYTE_LIMIT = 1_048_576;

/**
 * One screenshot file. `paddedTo` (rare) zero-pads the file to that many bytes:
 * the limit itself or past it. `other` bytes are never a readable PNG or JPEG
 * (`readImageSize` gives `unknown`).
 */
export type ScreenshotFileSpec =
  | { kind: 'png'; width: number; height: number; paddedTo: number | null }
  | { kind: 'jpeg'; jpeg: JpegSpec; paddedTo: number | null }
  | { kind: 'other'; bytes: Uint8Array };

/** The bytes of a file spec; padding is allocated here, only for padded files. */
export function screenshotFileBytes(spec: ScreenshotFileSpec): Uint8Array {
  if (spec.kind === 'other') return spec.bytes;
  const head = spec.kind === 'png' ? new Uint8Array(encodePngHeader(spec.width, spec.height)) : encodeJpeg(spec.jpeg).bytes;
  if (spec.paddedTo === null || spec.paddedTo <= head.length) return head;
  const out = new Uint8Array(spec.paddedTo);
  out.set(head);
  return out;
}

/** About 1 in 20: pad to the limit (not over) or past it. */
const paddedToArb: fc.Arbitrary<number | null> = fc.oneof(
  { weight: 19, arbitrary: fc.constant(null) },
  {
    weight: 1,
    arbitrary: fc.constantFrom(SCREENSHOT_BYTE_LIMIT, SCREENSHOT_BYTE_LIMIT + 1, SCREENSHOT_BYTE_LIMIT + 4096),
  },
);

/** Bytes that start with neither signature, or a PNG or JPEG cut before its size. */
const unreadableBytesArb: fc.Arbitrary<Uint8Array> = fc.oneof(
  fc
    .uint8Array({ maxLength: 48 })
    .filter((b) => !(b[0] === 0x89 && b[1] === 0x50) && !(b[0] === 0xff && b[1] === 0xd8)),
  fc.constantFrom(
    new Uint8Array(0),
    Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x10, 0x00, 0x10, 0x00]), // GIF89a
    Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]), // RIFF WEBP
    Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]), // JPEG with no start of frame
  ),
  fc
    .tuple(fc.integer({ min: 1, max: 3840 }), fc.integer({ min: 1, max: 3840 }), fc.integer({ min: 0, max: 23 }))
    .map(([w, h, cut]) => new Uint8Array(encodePngHeader(w, h)).slice(0, cut)),
  fc
    .tuple(jpegSpecArb(), fc.nat())
    .map(([spec, n]) => {
      const { bytes, sizeEnd } = encodeJpeg(spec);
      return bytes.slice(0, n % sizeEnd);
    }),
);

type Size2 = readonly [width: number, height: number];

/** Declared sizes per Form_Factor; within one Form_Factor some ratios differ (750x1334 vs 1080x1920). */
const SCREENSHOT_SIZES: Readonly<Record<FormFactor, readonly Size2[]>> = {
  wide: [
    [1280, 720],
    [1920, 1080],
    [640, 360],
    [2560, 1440],
    [1280, 800],
  ],
  narrow: [
    [750, 1334],
    [1080, 1920],
    [720, 1280],
    [390, 844],
  ],
};

/** Sizes that break `size-range` or `side-ratio`, plus every pool size. */
const anySizeArb: fc.Arbitrary<Size2> = fc.oneof(
  fc.constantFrom<Size2>(
    ...SCREENSHOT_SIZES.wide,
    ...SCREENSHOT_SIZES.narrow,
    [319, 320],
    [320, 320],
    [3840, 1670],
    [3841, 2000],
    [1000, 300],
    [2300, 1000],
    [2301, 1000],
    [1, 1],
  ),
  fc.tuple(fc.integer({ min: 1, max: 5000 }), fc.integer({ min: 1, max: 5000 })),
);

/** A replacement file: PNG or JPEG of any size, or unreadable bytes. */
const screenshotFileSpecArb: fc.Arbitrary<ScreenshotFileSpec> = fc.oneof(
  fc
    .tuple(anySizeArb, paddedToArb)
    .map(([[width, height], paddedTo]): ScreenshotFileSpec => ({ kind: 'png', width, height, paddedTo })),
  fc
    .tuple(anySizeArb, paddedToArb)
    .chain(([[width, height], paddedTo]) =>
      jpegSpecArb(fc.constant(width), fc.constant(height)).map(
        (jpeg): ScreenshotFileSpec => ({ kind: 'jpeg', jpeg, paddedTo }),
      ),
    ),
  unreadableBytesArb.map((bytes): ScreenshotFileSpec => ({ kind: 'other', bytes })),
);

// ----- Screenshot entries (P100) ---------------------------------------------

export type ScreenshotField = 'form_factor' | 'type' | 'label' | 'sizes' | 'src';

/** Valid alternatives and broken values per field; `undefined` removes the key. */
const SCREENSHOT_FIELD_VALUES: Readonly<Record<ScreenshotField, fc.Arbitrary<unknown>>> = {
  form_factor: fc.constantFrom<unknown>('wide', 'narrow', 'Wide', 'square', '', ' wide', undefined, null, 1),
  type: fc.constantFrom<unknown>('image/png', 'image/jpeg', 'image/webp', 'IMAGE/PNG', 'image/jpg', '', undefined, 0),
  label: fc.oneof(
    fc.constantFrom<unknown>('', '   ', '\t\n', undefined, null, 5, 'Shared label', 'Another label'),
    fc.string({ maxLength: 12 }),
  ),
  sizes: fc.oneof(
    anySizeArb.map(([w, h]): unknown => `${w}x${h}`),
    fc.constantFrom<unknown>(
      '0x1',
      '1280x0',
      '1280x720 640x360',
      '12.5x3',
      '1280X720',
      ' 1280x720',
      '01280x720',
      'x720',
      '',
      'any',
      undefined,
      null,
      1280,
    ),
  ),
  src: fc.constantFrom<unknown>(
    '/screenshots/a.png',
    '//cdn/a.png',
    'https://x/a.png',
    'data:image/png;base64,AA',
    '../a.png',
    './a/../../b.png',
    'screenshots\\a.png',
    'screenshots/a.png?x',
    'screenshots/a.png#f',
    ' screenshots/a.png',
    '',
    '.',
    './',
    'screenshots/missing.png',
    './screenshots/missing.jpg',
    undefined,
    null,
    7,
  ),
};

const screenshotFieldArb: fc.Arbitrary<ScreenshotField> = fc.constantFrom<ScreenshotField>(
  'form_factor',
  'type',
  'label',
  'sizes',
  'src',
);

/** Values that are not objects (an array is an object to the checker, so `[]` is not here). */
const nonObjectEntryArb: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(null, undefined, 'shot.png', 42, true);

/** A `screenshots` value that is not an array. */
const nonArrayScreenshotsArb: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(
  undefined,
  null,
  {},
  { src: './screenshots/a.png' },
  'screenshots',
  3,
  false,
);

/**
 * One change to a valid baseline. Indices are taken modulo the current entry
 * (or file) count; a change with nothing to point at is skipped.
 */
export type ScreenshotMutation =
  | { kind: 'field'; at: number; field: ScreenshotField; value: unknown }
  | { kind: 'file'; at: number; file: ScreenshotFileSpec | null }
  | { kind: 'share-src'; at: number; from: number; dot: boolean }
  | { kind: 'duplicate'; at: number; to: number }
  | { kind: 'insert'; to: number; value: unknown }
  | { kind: 'not-array'; value: unknown };

const screenshotMutationArb: fc.Arbitrary<ScreenshotMutation> = fc.oneof(
  {
    weight: 6,
    arbitrary: screenshotFieldArb.chain((field) =>
      fc.record({
        kind: fc.constant('field' as const),
        at: fc.nat(11),
        field: fc.constant(field),
        value: SCREENSHOT_FIELD_VALUES[field],
      }),
    ),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      kind: fc.constant('file' as const),
      at: fc.nat(11),
      file: fc.option(screenshotFileSpecArb, { nil: null, freq: 3 }),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({ kind: fc.constant('share-src' as const), at: fc.nat(11), from: fc.nat(11), dot: fc.boolean() }),
  },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('duplicate' as const), at: fc.nat(11), to: fc.nat(12) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('insert' as const), to: fc.nat(12), value: nonObjectEntryArb }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('not-array' as const), value: nonArrayScreenshotsArb }) },
);

/** One baseline entry: valid, with a matching file under `screenshots/`. */
interface BaselineEntry {
  form: FormFactor;
  format: 'png' | 'jpeg';
  dot: boolean;
  paddedTo: number | null;
  jpeg: JpegSpec;
}

/**
 * Input for `checkScreenshots`: the untrusted `entries` value, the file map
 * (paths without `./`), and the spec each file was made from.
 */
export interface ScreenshotCase {
  entries: unknown;
  files: Map<string, Uint8Array>;
  specs: Map<string, ScreenshotFileSpec>;
}

function applyScreenshotMutation(
  entries: unknown[],
  paths: string[],
  specs: Map<string, ScreenshotFileSpec>,
  m: Exclude<ScreenshotMutation, { kind: 'not-array' }>,
): void {
  const isEntry = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
  switch (m.kind) {
    case 'field': {
      const entry = entries.length === 0 ? undefined : entries[m.at % entries.length];
      if (!isEntry(entry)) return;
      if (m.value === undefined) delete entry[m.field];
      else entry[m.field] = m.value;
      return;
    }
    case 'file': {
      if (paths.length === 0) return;
      const path = paths[m.at % paths.length];
      if (m.file === null) specs.delete(path);
      else specs.set(path, m.file);
      return;
    }
    case 'share-src': {
      const entry = entries.length === 0 ? undefined : entries[m.at % entries.length];
      if (!isEntry(entry) || paths.length === 0) return;
      entry.src = `${m.dot ? './' : ''}${paths[m.from % paths.length]}`;
      return;
    }
    case 'duplicate': {
      if (entries.length === 0) return;
      const entry = entries[m.at % entries.length];
      const copy = isEntry(entry) && !Array.isArray(entry) ? { ...entry } : entry;
      entries.splice(m.to % (entries.length + 1), 0, copy);
      return;
    }
    case 'insert':
      entries.splice(m.to % (entries.length + 1), 0, m.value);
  }
}

/**
 * A valid baseline of 0 to 12 entries (one declared size per Form_Factor,
 * matching PNG or JPEG files, unique labels and srcs, about 1 in 20 files
 * padded) and 0 to 4 mutations (no mutation in about a quarter of the cases):
 * broken or alternate field values, missing, resized, reformatted, unreadable,
 * or padded files, shared srcs, duplicated entries, non-object entries, and
 * non-array `screenshots` values.
 */
export const screenshotCaseArb: fc.Arbitrary<ScreenshotCase> = fc
  .record({
    wide: fc.constantFrom(...SCREENSHOT_SIZES.wide),
    narrow: fc.constantFrom(...SCREENSHOT_SIZES.narrow),
    baseline: fc.array(
      fc.record<BaselineEntry>({
        form: fc.constantFrom<FormFactor>('wide', 'narrow'),
        format: fc.constantFrom<'png' | 'jpeg'>('png', 'jpeg'),
        dot: fc.boolean(),
        paddedTo: paddedToArb,
        jpeg: jpegSpecArb(fc.constant(1), fc.constant(1)),
      }),
      { maxLength: 12 },
    ),
    mutations: fc.oneof(
      { weight: 1, arbitrary: fc.constant<ScreenshotMutation[]>([]) },
      { weight: 3, arbitrary: fc.array(screenshotMutationArb, { minLength: 1, maxLength: 4 }) },
    ),
  })
  .map(({ wide, narrow, baseline, mutations }): ScreenshotCase => {
    const sizeOf: Record<FormFactor, Size2> = { wide, narrow };
    const specs = new Map<string, ScreenshotFileSpec>();
    const paths: string[] = [];
    const list: unknown[] = baseline.map((b, i) => {
      const [width, height] = sizeOf[b.form];
      const path = `screenshots/${b.form}-${i}.${b.format === 'png' ? 'png' : 'jpg'}`;
      paths.push(path);
      specs.set(
        path,
        b.format === 'png'
          ? { kind: 'png', width, height, paddedTo: b.paddedTo }
          : { kind: 'jpeg', jpeg: { ...b.jpeg, width, height }, paddedTo: b.paddedTo },
      );
      return {
        src: `${b.dot ? './' : ''}${path}`,
        sizes: `${width}x${height}`,
        type: `image/${b.format}`,
        form_factor: b.form,
        label: `${b.form} screenshot ${i}`,
      };
    });
    let entries: unknown = list;
    for (const m of mutations) {
      if (m.kind === 'not-array') entries = m.value;
      else applyScreenshotMutation(list, paths, specs, m);
    }
    const files = new Map<string, Uint8Array>();
    for (const [path, spec] of specs) files.set(path, screenshotFileBytes(spec));
    return { entries, files, specs };
  });

// ----- Precache URL lists (P102) ---------------------------------------------

/** App_Shell URLs of a small passing build (HTML, JS, CSS, icons). */
export const SHELL_PRECACHE_URLS: readonly string[] = Object.freeze([
  'index.html',
  'assets/index-abc.js',
  'assets/index-abc.css',
  'icons/icon-192.png',
  'icons/icon-512.png',
]);

/** URLs excluded from the App_Shell: under `screenshots/`, or `og-image.png`. */
const excludedUrlArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant('og-image.png'),
  fc.constantFrom(
    'screenshots/wide-1-transcript.png',
    'screenshots/narrow-1-preview.png',
    'screenshots/wide.png',
    'screenshots/narrow.jpg',
    'screenshots/sub/x.png',
  ),
  fc.stringMatching(/^[a-z0-9-]{1,10}\.(png|jpg)$/).map((name) => `screenshots/${name}`),
);

/** Look like excluded URLs but are not (not in the file map, so they raise nothing). */
const nearMissUrlArb: fc.Arbitrary<string> = fc.constantFrom(
  'screenshots.html',
  'og-image.png.map',
  'assets/og-image.png',
  'assets/screenshots/x.png',
  'icons/og-image.png',
);

/**
 * A precache list holding every shell URL at least once, plus 0 to 10 extra
 * shell, excluded, or near-miss URLs (repeats allowed), shuffled, each with or
 * without a leading `./`.
 */
export function precacheUrlListArb(shellUrls: readonly string[] = SHELL_PRECACHE_URLS): fc.Arbitrary<string[]> {
  const extraArb = fc.oneof(
    { weight: 2, arbitrary: fc.constantFrom(...shellUrls) },
    { weight: 4, arbitrary: excludedUrlArb },
    { weight: 1, arbitrary: nearMissUrlArb },
  );
  return fc
    .array(extraArb, { maxLength: 10 })
    .chain((extra) => {
      const urls = [...shellUrls, ...extra];
      return fc.tuple(
        fc.shuffledSubarray(urls, { minLength: urls.length, maxLength: urls.length }),
        fc.array(fc.boolean(), { minLength: urls.length, maxLength: urls.length }),
      );
    })
    .map(([urls, dots]) => urls.map((url, i) => (dots[i] ? `./${url}` : url)));
}

// ----- Composition layouts and capture sizes (P103) --------------------------

const PALETTE_HEX: readonly string[] = ['#f4f0e8', '#a8a196', '#ffffff', '#000000', '#412919', '#121110', '#777', '#ff8a3d'];

/** `#rrggbb` (any) or a palette colour, so contrast passes and fails. */
export const hexColourArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...PALETTE_HEX),
  fc.integer({ min: 0, max: 0xffffff }).map((n) => `#${n.toString(16).padStart(6, '0')}`),
);

/** A rectangle that mostly sits in a `width` x `height` image and sometimes crosses its edge. */
function rectArb(width: number, height: number): fc.Arbitrary<Rect> {
  return fc.oneof(
    fc
      .record({ x: fc.integer({ min: 0, max: width }), y: fc.integer({ min: 0, max: height }) })
      .chain(({ x, y }) =>
        fc.record({
          x: fc.constant(x),
          y: fc.constant(y),
          width: fc.integer({ min: 0, max: width - x }),
          height: fc.integer({ min: 0, max: height - y }),
        }),
      ),
    fc.record({
      x: fc.integer({ min: -64, max: width + 64 }),
      y: fc.integer({ min: -64, max: height + 64 }),
      width: fc.integer({ min: -8, max: width + 64 }),
      height: fc.integer({ min: -8, max: height + 64 }),
    }),
  );
}

/** Scales in (0, 4], including the template values and the downscale bounds at dpr 2. */
export const slotScaleArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(1, 1.06, 1.3, 2, 0.5, 0.999, 2.001, 4, 1e-3),
  fc.double({ min: 0, max: 4, noNaN: true, minExcluded: true }),
);

const anchorArb: fc.Arbitrary<Anchor> = fc.record({
  x: fc.constantFrom<Anchor['x']>('left', 'center', 'right'),
  y: fc.constantFrom<Anchor['y']>('top', 'center', 'bottom'),
});

function slotArb(width: number, height: number): fc.Arbitrary<CaptureSlot> {
  return fc.record({
    box: rectArb(width, height),
    scale: slotScaleArb,
    anchor: anchorArb,
    frame: fc.constantFrom<CaptureSlot['frame']>('window', 'phone', 'none'),
  });
}

/** Font sizes around the minimum of the Form_Factor (`min - 1`, `min`, fractions, and far off). */
function fontPxArb(min: number): fc.Arbitrary<number> {
  return fc.oneof(
    fc.constantFrom(min - 1, min - 0.5, min, min + 0.5, min + 4),
    fc.double({ min: 8, max: 120, noNaN: true }),
  );
}

function textStyleArb(min: number): fc.Arbitrary<TextStyle> {
  return fc.record({
    fontPx: fontPxArb(min),
    lineHeight: fc.double({ min: 1, max: 1.6, noNaN: true }),
    color: hexColourArb,
  });
}

/** A layout from scratch for one Form_Factor. */
const randomLayoutArb: fc.Arbitrary<CompositionLayout> = fc
  .constantFrom<FormFactor>('wide', 'narrow')
  .chain((form) => {
    const { width: W, height: H } = FORM_FACTOR_SIZE[form];
    const min = form === 'wide' ? { headline: 48, subline: 24 } : { headline: 64, subline: 32 };
    return fc.record({
      form: fc.constant(form),
      margin: fc.oneof(fc.constant(form === 'wide' ? 48 : 56), fc.integer({ min: 0, max: 100 })),
      brand: rectArb(W, H),
      text: rectArb(W, H),
      headline: textStyleArb(min.headline),
      subline: textStyleArb(min.subline),
      textBackdrop: hexColourArb,
      slots: fc.array(slotArb(W, H), { minLength: 1, maxLength: 4 }),
    });
  });

/** One change to a template layout. */
type LayoutChange =
  | { kind: 'margin'; value: number }
  | { kind: 'brand' | 'text'; dx: number; dy: number; dw: number; dh: number }
  | { kind: 'headline' | 'subline'; fontDelta: number; color: string | null }
  | { kind: 'backdrop'; color: string }
  | { kind: 'slot'; at: number; dx: number; dy: number; dw: number; dh: number; scale: number | null; anchor: Anchor }
  | { kind: 'drop-slot'; at: number }
  | { kind: 'add-slot'; slot: CaptureSlot };

const deltaArb = fc.oneof(fc.constant(0), fc.integer({ min: -80, max: 80 }), fc.constantFrom(-1, 1));

const layoutChangeArb: fc.Arbitrary<LayoutChange> = fc.oneof(
  fc.record({ kind: fc.constant('margin' as const), value: fc.integer({ min: 0, max: 100 }) }),
  fc.record({
    kind: fc.constantFrom('brand' as const, 'text' as const),
    dx: deltaArb,
    dy: deltaArb,
    dw: deltaArb,
    dh: deltaArb,
  }),
  fc.record({
    kind: fc.constantFrom('headline' as const, 'subline' as const),
    fontDelta: fc.oneof(fc.constantFrom(-1, -0.5, 0, 0.5, 8), fc.double({ min: -40, max: 40, noNaN: true })),
    color: fc.option(hexColourArb, { nil: null }),
  }),
  fc.record({ kind: fc.constant('backdrop' as const), color: hexColourArb }),
  fc.record({
    kind: fc.constant('slot' as const),
    at: fc.nat(3),
    dx: deltaArb,
    dy: deltaArb,
    dw: deltaArb,
    dh: deltaArb,
    scale: fc.option(slotScaleArb, { nil: null }),
    anchor: anchorArb,
  }),
  fc.record({ kind: fc.constant('drop-slot' as const), at: fc.nat(3) }),
  fc.record({ kind: fc.constant('add-slot' as const), slot: slotArb(1280, 1334) }),
);

const moveRect = (r: Rect, c: { dx: number; dy: number; dw: number; dh: number }): Rect => ({
  x: r.x + c.dx,
  y: r.y + c.dy,
  width: r.width + c.dw,
  height: r.height + c.dh,
});

function applyLayoutChange(layout: CompositionLayout, c: LayoutChange): CompositionLayout {
  switch (c.kind) {
    case 'margin':
      return { ...layout, margin: c.value };
    case 'brand':
    case 'text':
      return { ...layout, [c.kind]: moveRect(layout[c.kind], c) };
    case 'headline':
    case 'subline': {
      const style = layout[c.kind];
      return { ...layout, [c.kind]: { ...style, fontPx: style.fontPx + c.fontDelta, color: c.color ?? style.color } };
    }
    case 'backdrop':
      return { ...layout, textBackdrop: c.color };
    case 'slot': {
      const i = c.at % layout.slots.length;
      const slots = layout.slots.map((slot, j) =>
        j === i ? { ...slot, box: moveRect(slot.box, c), scale: c.scale ?? slot.scale, anchor: c.anchor } : slot,
      );
      return { ...layout, slots };
    }
    case 'drop-slot': {
      if (layout.slots.length <= 1) return layout;
      const i = c.at % layout.slots.length;
      return { ...layout, slots: layout.slots.filter((_, j) => j !== i) };
    }
    case 'add-slot':
      return layout.slots.length >= 4 ? layout : { ...layout, slots: [...layout.slots, c.slot] };
  }
}

/** A template layout from `LAYOUTS` with 0 to 3 changes (unchanged in about a third of the cases). */
const templateLayoutArb: fc.Arbitrary<CompositionLayout> = fc
  .record({
    base: fc.constantFrom(...Object.values(LAYOUTS)),
    changes: fc.oneof(
      fc.constant<LayoutChange[]>([]),
      fc.array(layoutChangeArb, { minLength: 1, maxLength: 3 }),
    ),
  })
  .map(({ base, changes }) => changes.reduce(applyLayoutChange, base));

/** Composition layouts with 1 to 4 slots: template layouts (changed or not) and random ones. */
export const compositionLayoutArb: fc.Arbitrary<CompositionLayout> = fc.oneof(
  { weight: 3, arbitrary: templateLayoutArb },
  { weight: 2, arbitrary: randomLayoutArb },
);

/** One App_Capture at dpr 2 for a slot: large enough to fill it (often) or any size. */
function captureForSlotArb(slot: CaptureSlot): fc.Arbitrary<CaptureSize> {
  const fill = (side: number): number => {
    const needed = Math.ceil((2 * Math.max(side, 0)) / slot.scale);
    return Number.isFinite(needed) ? Math.min(Math.max(needed, 1), 1_000_000) : 1_000_000;
  };
  return fc.oneof(
    {
      weight: 3,
      arbitrary: fc.record({
        width: fc.integer({ min: 0, max: 64 }).map((extra) => fill(slot.box.width) + extra),
        height: fc.integer({ min: 0, max: 64 }).map((extra) => fill(slot.box.height) + extra),
        dpr: fc.constant(2),
      }),
    },
    {
      weight: 1,
      arbitrary: fc.record({
        width: fc.integer({ min: 1, max: 6000 }),
        height: fc.integer({ min: 1, max: 6000 }),
        dpr: fc.constant(2),
      }),
    },
  );
}

/** Capture sizes at dpr 2 for a layout: one per slot (mostly) or a list of another length (0 to 5). */
export function captureSizesArb(layout: CompositionLayout): fc.Arbitrary<CaptureSize[]> {
  const perSlot = fc.tuple(...layout.slots.map(captureForSlotArb));
  return fc.oneof(
    { weight: 4, arbitrary: perSlot },
    {
      weight: 1,
      arbitrary: fc
        .tuple(perSlot, fc.integer({ min: 0, max: 5 }).filter((n) => n !== layout.slots.length), fc.array(
          captureForSlotArb(layout.slots[0]),
          { minLength: 5, maxLength: 5 },
        ))
        .map(([captures, n, spare]) => [...captures, ...spare].slice(0, n)),
    },
  );
}

/** A layout and its capture sizes. */
export interface CompositionCase {
  layout: CompositionLayout;
  captures: CaptureSize[];
}

export const compositionCaseArb: fc.Arbitrary<CompositionCase> = compositionLayoutArb.chain((layout) =>
  captureSizesArb(layout).map((captures) => ({ layout, captures })),
);

// ----- Request targets (P104) ------------------------------------------------

/** Root directories of the Capture_Server (absolute, POSIX). */
export const captureRootArb: fc.Arbitrary<string> = fc.constantFrom(
  '/tmp/dist',
  '/Users/me/code/scenebeat/dist',
  '/srv/app dist',
  '/dist',
  '/',
);

/** A segment that resolves to an ordinary file or directory name. */
export const ordinaryNameArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom('index.html', 'assets', 'index-abc.js', 'manifest.webmanifest', 'icons', 'icon-192.png', '.well-known'),
  fc.stringMatching(/^[a-z0-9][a-z0-9_-]{0,7}(\.[a-z]{1,4})?$/),
);

/** Segments that try to escape the root, smuggle separators, or break decoding. */
const hostileSegmentArb: fc.Arbitrary<string> = fc.constantFrom(
  '.',
  '..',
  '%2e',
  '%2e%2e',
  '%2E%2E',
  '.%2e',
  '%2e.',
  '%2f',
  '..%2f..',
  '%2F..%2Fetc',
  '%5c',
  '..%5c..',
  '%00',
  'index.html%00.js',
  '\\',
  '..\\..',
  'a\\b',
  'C:',
  'c:%5cwindows',
  'D:\\',
  '',
  '%',
  '%zz',
  '%252e%252e',
  '%c0%ae%c0%ae',
  '...',
);

/** `/` + segments, optionally followed by a query or a fragment. */
export interface RequestTargetCase {
  target: string;
  segments: string[];
  /** '' when the target has no query or fragment. */
  suffix: string;
  /** True when every segment is an ordinary name (so the target resolves to a file under the root). */
  ordinary: boolean;
}

const targetSuffixArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: fc.constant('') },
  { weight: 1, arbitrary: fc.constantFrom('?', '?v=1', '?a=..%2f..', '#top', '#/../x', '?x#y', '?/..\\..') },
);

/** Request targets from 0 to 6 segments, hostile or ordinary (all ordinary in about a third). */
export const requestTargetArb: fc.Arbitrary<RequestTargetCase> = fc
  .record({
    segments: fc.oneof(
      { weight: 1, arbitrary: fc.array(ordinaryNameArb, { maxLength: 6 }) },
      {
        weight: 2,
        arbitrary: fc.array(
          fc.oneof({ weight: 1, arbitrary: ordinaryNameArb }, { weight: 1, arbitrary: hostileSegmentArb }),
          { maxLength: 6 },
        ),
      },
    ),
    suffix: targetSuffixArb,
  })
  .map(({ segments, suffix }) => ({
    target: `/${segments.join('/')}${suffix}`,
    segments,
    suffix,
    ordinary: segments.every((s) => !s.startsWith('..') && s !== '.' && /^[A-Za-z0-9._-]+$/.test(s)),
  }));

// ---------------------------------------------------------------------------
// scenebeat-webmcp (P105 to P112)
// ---------------------------------------------------------------------------

/** Any Agent_Tool name, in catalog order. */
export const toolNameArb: fc.Arbitrary<ToolName> = fc.constantFrom(...TOOL_NAMES);

/** Cheap long strings: `n` code units of one repeated character (no random generation per unit). */
const repeatedStringArb = (lengths: readonly number[]): fc.Arbitrary<string> =>
  fc
    .tuple(fc.constantFrom(...lengths.filter((n) => n >= 0)), fc.constantFrom('a', ' ', '中', '.'))
    .map(([n, ch]) => ch.repeat(n));

/** Values that are never a number, string, or enum member of any field. */
const foreignValueArb: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(
  null,
  true,
  false,
  [],
  ['x'],
  [1],
  {},
  { value: 1 },
);

/** Integers inside and outside `[min, max]`, plus fractions, NaN, infinities, numeric strings, and booleans. */
const integerFieldValueArb = (f: Extract<FieldSpec, { kind: 'integer' }>): fc.Arbitrary<unknown> => {
  const max = f.max ?? f.min + 200;
  return fc.oneof(
    { weight: 6, arbitrary: fc.integer({ min: f.min, max }) },
    {
      weight: 1,
      arbitrary: fc.constantFrom<unknown>(
        f.min,
        f.max ?? Number.MAX_SAFE_INTEGER,
        -0,
        f.min - 1,
        (f.max ?? Number.MAX_SAFE_INTEGER) + 1,
        2 ** 53,
        -(2 ** 53),
        1e21,
      ),
    },
    {
      weight: 2,
      arbitrary: fc.oneof(
        fc.integer({ min: f.min, max }).map((n) => n + 0.5),
        fc.double({ noDefaultInfinity: false }),
        fc.constantFrom<unknown>(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.1, -0.5),
      ),
    },
    {
      weight: 2,
      arbitrary: fc.oneof(
        fc.integer({ min: f.min, max }).map((n) => String(n)),
        fc.constantFrom<unknown>('', ' 1', '1e1', '0x1', 'NaN', 'Infinity'),
        foreignValueArb,
      ),
    },
  );
};

/** Strings from 0 to `maxLength + 1` code units (the boundary lengths are cheap repeats), plus non-strings. */
const stringFieldValueArb = (f: Extract<FieldSpec, { kind: 'string' }>): fc.Arbitrary<unknown> =>
  fc.oneof(
    { weight: 6, arbitrary: editedText },
    { weight: 1, arbitrary: fc.constantFrom('', ' ', '\n', '\r\n\t', '\u3000') },
    {
      weight: 1,
      arbitrary: repeatedStringArb([0, 1, f.maxLength - 1, f.maxLength, f.maxLength + 1]),
    },
    { weight: 2, arbitrary: fc.oneof(fc.integer(), fc.constant(Number.NaN), foreignValueArb) },
  );

/** Enum members, near misses (case, padding, other enums), and non-strings. */
const enumFieldValueArb = (f: Extract<FieldSpec, { kind: 'enum' }>): fc.Arbitrary<unknown> =>
  fc.oneof(
    { weight: 6, arbitrary: fc.constantFrom(...f.values) },
    {
      weight: 2,
      arbitrary: fc.oneof(
        fc.constantFrom(...f.values).map((v) => v.toUpperCase()),
        fc.constantFrom(...f.values).map((v) => ` ${v}`),
        fc.constantFrom(...f.values).map((v) => `${v} `),
        outOfSetValueArb(f.values),
      ),
    },
    { weight: 1, arbitrary: fc.oneof(fc.integer({ min: 0, max: 3 }), foreignValueArb) },
  );

/** One generated value for a field: of the right type and in bounds most of the time. */
export const fieldValueArb = (f: FieldSpec): fc.Arbitrary<unknown> => {
  switch (f.kind) {
    case 'integer':
      return integerFieldValueArb(f);
    case 'string':
      return stringFieldValueArb(f);
    case 'enum':
      return enumFieldValueArb(f);
  }
};

/** Keys outside a tool's fields: prototype names, near misses, other tools' fields, unsafe characters. */
export const extraInputKeyArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(
    '__proto__',
    'constructor',
    'prototype',
    'toString',
    'hasOwnProperty',
    'valueOf',
    'extra',
    'Index',
    'index ',
    'TEXT',
    'start-at',
    'index\u0000',
    '<script>alert(1)</script>',
    '"; DROP TABLE',
    '中文键',
    'émoji😀',
    '$',
    '',
    'a'.repeat(64),
    'index',
    'text',
    'template',
    'ratio',
    'limit',
    'start',
    'advance',
    'format',
    'expected_text',
  ),
  fc.string({ maxLength: 40 }),
);

const ABSENT: unique symbol = Symbol('absent');

/**
 * Input objects for one tool: each field present or absent with a generated
 * value, plus (sometimes) extra keys stored as own properties (so `__proto__`
 * is data). A few objects inherit field values from their prototype or have
 * a null prototype. Extra keys may collide with the tool's own fields; the
 * later own value then wins.
 */
export const toolInputObjectArb = (name: ToolName): fc.Arbitrary<Record<string, unknown>> => {
  const fields = toolDefinition(name).fields;
  const present = fields.map((f) =>
    fc.oneof(
      { weight: f.required ? 8 : 3, arbitrary: fieldValueArb(f) },
      { weight: f.required ? 1 : 2, arbitrary: fc.constant(ABSENT) },
    ),
  );
  const extras = fc.oneof(
    { weight: 4, arbitrary: fc.constant<Array<[string, unknown]>>([]) },
    {
      weight: 1,
      arbitrary: fc.array(fc.tuple(extraInputKeyArb, fc.jsonValue({ maxDepth: 1 })), {
        minLength: 1,
        maxLength: 3,
      }),
    },
  );
  const protoKind = fc.oneof(
    { weight: 8, arbitrary: fc.constant<'plain' | 'null' | 'inherited'>('plain') },
    { weight: 1, arbitrary: fc.constantFrom<'plain' | 'null' | 'inherited'>('null', 'inherited') },
  );
  return fc.tuple(fc.tuple(...present), extras, protoKind).map(([values, extra, kind]) => {
    const own: Array<[string, unknown]> = [];
    fields.forEach((f, i) => {
      if (values[i] !== ABSENT) own.push([f.name, values[i]]);
    });
    own.push(...extra);
    const flat = objectWithEntries(own);
    if (kind === 'plain') return flat;
    if (kind === 'null') return defineEntries(Object.create(null) as Record<string, unknown>, own);
    // Inherited: every field value lives on the prototype only, so it must count as absent.
    const proto = objectWithEntries(fields.map((f, i) => [f.name, values[i] === ABSENT ? 1 : values[i]]));
    return defineEntries(Object.create(proto) as Record<string, unknown>, extra);
  });
};

/** Defines the pairs as own data properties (so `__proto__` never runs the setter). */
function defineEntries(
  target: Record<string, unknown>,
  pairs: Iterable<readonly [string, unknown]>,
): Record<string, unknown> {
  for (const [k, v] of pairs) {
    Object.defineProperty(target, k, { value: v, enumerable: true, writable: true, configurable: true });
  }
  return target;
}

/** Strings that are not JSON, or JSON of something other than a plain object. */
const malformedJsonArb: fc.Arbitrary<string> = fc.constantFrom(
  '',
  ' ',
  '{',
  '}',
  '{"index":',
  "{'index': 1}",
  '{index: 1}',
  '{"a":1,}',
  'undefined',
  'NaN',
  'null',
  'true',
  '42',
  '"text"',
  '[]',
  '[{"index":0}]',
  '{"index":0}}',
);

/** Top-level values that are not plain objects: null, arrays, scalars, functions, and `undefined`. */
const nonObjectInputArb: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(
  undefined,
  null,
  0,
  1,
  -1,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  true,
  false,
  [],
  [1, 2],
  [{ index: 0 }],
  () => ({ index: 0 }),
  Symbol.for('input'),
  10n,
);

/**
 * Raw `execute` input for one tool: generated objects, JSON strings of them
 * (valid JSON), malformed or non-object JSON strings, and non-object values
 * including `undefined`.
 */
export const toolInputArb = (name: ToolName): fc.Arbitrary<unknown> => {
  const objects = toolInputObjectArb(name);
  return fc.oneof(
    { weight: 6, arbitrary: objects },
    { weight: 2, arbitrary: objects.map((o) => JSON.stringify(o)) },
    { weight: 1, arbitrary: malformedJsonArb },
    { weight: 1, arbitrary: nonObjectInputArb },
  );
};

export interface ToolInputCase {
  name: ToolName;
  raw: unknown;
}

/** A tool name with a raw input generated for that tool (and sometimes for another tool). */
export const toolInputCaseArb: fc.Arbitrary<ToolInputCase> = fc.oneof(
  { weight: 5, arbitrary: toolNameArb.chain((name) => toolInputArb(name).map((raw) => ({ name, raw }))) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(toolNameArb, toolNameArb)
      .chain(([name, other]) => toolInputArb(other).map((raw) => ({ name, raw }))),
  },
);

/** Gate views: four booleans and a scene count of 0 to 30 (0 often). */
export const gateViewArb: fc.Arbitrary<GateView> = fc.record({
  rendering: fc.boolean(),
  presenting: fc.boolean(),
  confirmationOpen: fc.boolean(),
  editing: fc.boolean(),
  sceneCount: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 30 })),
});

// ---- Scene edits (P107) ----------------------------------------------------

/** Sentences that become one Automatic_Scene each; drawn with repetition so texts repeat. */
const REPEATABLE_SENTENCES = [
  'Revenue grew 45%.',
  'We ship today.',
  'We ship today.',
  '我们今天讨论内容创作。',
  '“Stay hungry.”',
  'First, we plan.',
  '2025年我们上线了。',
  'Hello world!',
  'Is this real?',
] as const;

/** Transcripts whose sentences often repeat (so ranks above 0 occur), or any feature transcript. */
const repeatingTranscriptArb: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 3,
    arbitrary: fc
      .tuple(
        fc.array(fc.constantFrom(...REPEATABLE_SENTENCES), { maxLength: 12 }),
        fc.constantFrom(' ', '\n', ''),
      )
      .map(([parts, sep]) => parts.join(sep)),
  },
  { weight: 1, arbitrary: featureTranscript },
);

export interface SceneEditCase {
  /** The automatic storyboard (version 1.0). */
  auto: Storyboard;
  /** Automatic_Scenes (`auto.scenes`). */
  autos: readonly Scene[];
  /** occurrenceRanks of the automatic texts. */
  ranks: readonly number[];
  /** Scenes of `buildEditedStoryboard(auto, overrides)`. */
  shown: readonly Scene[];
  /** Overrides reconciled against `autos`. */
  overrides: SceneOverrides;
  /** Inside the list most of the time, sometimes outside (negative or past the end). */
  index: number;
  template: SceneTemplate;
  /** Raw edit text: line breaks, blanks, the source text, the shown text, or free text. */
  raw: string;
}

const insertLineBreaks = (s: string): string => s.replace(/ /g, '\n').replace(/^/, '\r\n');

/** Automatic_Scene lists with repeated texts, reconciled overrides, an index, a template, and a raw text. */
export const sceneEditCaseArb: fc.Arbitrary<SceneEditCase> = repeatingTranscriptArb.chain((text) => {
  const auto = buildStoryboard(text, FIXED_CREATED_AT);
  const autos = auto.scenes;
  const ranks = occurrenceRanks(autos.map((s) => s.text));
  const n = autos.length;
  const indexArb =
    n > 0
      ? fc.oneof(
          { weight: 6, arbitrary: fc.integer({ min: 0, max: n - 1 }) },
          { weight: 1, arbitrary: fc.constantFrom(-1, n, n + 1, -7, 1000) },
        )
      : fc.constantFrom(0, -1, 1, 5);
  return fc
    .record({
      overrides: overridesFor(autos, { maxUnrelated: 2 }).map((o) => reconcileOverrides(autos, o)),
      index: indexArb,
      template: sceneTemplate,
      rawKind: fc.constantFrom(
        'free',
        'free',
        'blank',
        'source',
        'source-broken',
        'shown',
        'shown-padded',
      ),
      free: editedText,
      blank: fc.constantFrom('', ' ', '\n', '\r\n', '\t \u3000', '\r'),
    })
    .map(({ overrides, index, template, rawKind, free, blank }) => {
      const shown = buildEditedStoryboard(auto, overrides).scenes;
      const source = autos[index]?.text ?? free;
      const shownText = shown[index]?.text ?? free;
      const raw =
        rawKind === 'free'
          ? free
          : rawKind === 'blank'
            ? blank
            : rawKind === 'source'
              ? source
              : rawKind === 'source-broken'
                ? insertLineBreaks(source)
                : rawKind === 'shown'
                  ? shownText
                  : `  ${shownText}\n`;
      return { auto, autos, ranks, shown, overrides, index, template, raw };
    });
});

// ---- Scene_Summaries and pages (P108) --------------------------------------

const TEMPLATE_SOURCES: readonly TemplateSource[] = ['auto', 'manual'];

/** One Scene_Summary (App_Snapshot scene) at `index` with the given text. */
const snapshotSceneAt = (index: number, text: fc.Arbitrary<string>): fc.Arbitrary<SnapshotScene> =>
  fc.record({
    index: fc.constant(index),
    text,
    template: sceneTemplate,
    templateSource: fc.constantFrom(...TEMPLATE_SOURCES),
    durationMs: displayDuration,
    edited: fc.boolean(),
  });

/** Scene lists whose `index` equals the array position, built from per-position texts. */
const snapshotScenesFrom = (
  text: fc.Arbitrary<string>,
  maxLength: number,
): fc.Arbitrary<SnapshotScene[]> =>
  fc
    .integer({ min: 0, max: maxLength })
    .chain((count) => fc.tuple(...Array.from({ length: count }, (_, i) => snapshotSceneAt(i, text))))
    .map((scenes) => [...scenes]);

/** Scene_Summary lists of 0 to 80 scenes, `index` equal to position. */
export const sceneSummariesArb: fc.Arbitrary<SnapshotScene[]> = snapshotScenesFrom(nonEmptyEditedText, 80);

/** Page limits 1 to 25. */
export const pageLimitArb: fc.Arbitrary<number> = fc.integer({ min: 1, max: 25 });

/** Page starts for a list of `count` scenes: inside, at the end, and beyond it. */
export const pageStartArb = (count: number): fc.Arbitrary<number> =>
  fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: 0, max: Math.max(0, count - 1) }) },
    { weight: 1, arbitrary: fc.integer({ min: count, max: count + 40 }) },
  );

export interface StoryboardPageCase {
  scenes: SnapshotScene[];
  limit: number;
  /** A start inside or beyond the list (for the empty-page check). */
  start: number;
}

export const storyboardPageCaseArb: fc.Arbitrary<StoryboardPageCase> = fc
  .tuple(sceneSummariesArb, pageLimitArb)
  .chain(([scenes, limit]) => pageStartArb(scenes.length).map((start) => ({ scenes, limit, start })));

// ---- App_Snapshots with marker text (P109) ---------------------------------

/**
 * A marker string that appears in no field name, enum value, file name,
 * number, or fixed message of any Tool_Result. Every generated scene text
 * (and every non-blank transcript) contains it.
 */
export const WEBMCP_MARKER = '⟪mk-q7Zx⟫';

/** Text with the marker somewhere inside it (start, middle, or end). */
export const markedTextArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.oneof(fc.constant(''), editedText),
    fc.oneof(fc.constant(''), editedText),
  )
  .map(([pre, post]) => `${pre}${WEBMCP_MARKER}${post}`);

export interface AppSnapshotCase {
  snapshot: AppSnapshot;
  marker: string;
}

const renderViewArb = (sceneCount: number): fc.Arbitrary<AppSnapshot['render']> =>
  fc.oneof(
    fc.record({
      phase: fc.constant('idle' as const),
      notice: fc.constantFrom<'webm' | 'hidden' | 'failed' | null>(null, 'webm', 'hidden', 'failed'),
    }),
    fc
      .integer({ min: 1, max: Math.max(1, sceneCount) })
      .chain((sceneTotal) =>
        fc.record({
          phase: fc.constant('rendering' as const),
          percent: fc.integer({ min: 0, max: 100 }),
          sceneNumber: fc.integer({ min: 1, max: sceneTotal }),
          sceneTotal: fc.constant(sceneTotal),
        }),
      ),
  );

const presentationViewArb: fc.Arbitrary<AppSnapshot['presentation']> = fc.option(
  fc.record({
    surface: fc.constantFrom<SurfaceKind>('pending', 'fullscreen', 'overlay'),
    advance: fc.constantFrom<AdvanceMode>('manual', 'auto'),
  }),
  { nil: null },
);

const snapshotVideoArb: fc.Arbitrary<AppSnapshot['video']> = fc.oneof(
  fc.record({ supported: fc.constant(true as const), container: fc.constantFrom<'mp4' | 'webm'>('mp4', 'webm') }),
  fc.constant({ supported: false as const }),
);

/**
 * App_Snapshots of 0 to 30 scenes whose texts all contain `WEBMCP_MARKER`, in
 * every render, presenter, confirmation, and editing state. The transcript
 * holds the scene texts (so it contains the marker) or is blank.
 */
export const appSnapshotCaseArb: fc.Arbitrary<AppSnapshotCase> = snapshotScenesFrom(markedTextArb, 30).chain(
  (scenes) =>
    fc
      .record({
        transcriptKind: fc.constantFrom('scenes', 'scenes', 'marker-only', 'blank'),
        currentIndex: scenes.length > 0 ? fc.integer({ min: 0, max: scenes.length - 1 }) : fc.constant(0),
        playing: fc.boolean(),
        aspectRatio: aspectRatioIdArb,
        exportFormat: fc.constantFrom(...EXPORT_FORMATS),
        subtitleFormat: fc.constantFrom(...SUBTITLE_FORMATS),
        video: snapshotVideoArb,
        render: renderViewArb(scenes.length),
        presentation: presentationViewArb,
        confirmationOpen: fc.boolean(),
        editing: fc.boolean(),
      })
      .map(({ transcriptKind, ...rest }) => {
        const transcriptText =
          transcriptKind === 'scenes'
            ? scenes.map((s) => s.text).join(' ')
            : transcriptKind === 'marker-only'
              ? `Intro ${WEBMCP_MARKER}.`
              : '';
        const snapshot: AppSnapshot = { transcript: transcriptText, scenes, ...rest };
        return { snapshot, marker: WEBMCP_MARKER };
      }),
);

// ---- Transcript pairs (P110) -----------------------------------------------

export interface TranscriptPairCase {
  kind: TranscriptKind;
  current: string;
  sample: string;
  /** The tool's text (used by set_transcript; ignored by the other two kinds). */
  text: string;
}

const blankTextArb: fc.Arbitrary<string> = fc.constantFrom('', ' ', '\n', '\t\r\n', '\u3000', '\u00a0 ');

/**
 * Current transcript, sample transcript, tool kind, and tool text, with the
 * equal cases (current equals the text or the sample, or equals it except
 * for padding) and blank current and tool texts.
 */
export const transcriptPairArb: fc.Arbitrary<TranscriptPairCase> = fc
  .record({
    kind: fc.constantFrom<TranscriptKind>('set_transcript', 'load_sample', 'clear_transcript'),
    sample: fc.oneof({ weight: 3, arbitrary: fc.constant(SAMPLE_TRANSCRIPT) }, { weight: 2, arbitrary: transcript }),
    textKind: fc.constantFrom('free', 'free', 'blank', 'sample'),
    currentKind: fc.constantFrom('free', 'blank', 'empty', 'text', 'text', 'sample', 'sample', 'text-padded'),
    freeText: transcript,
    freeCurrent: transcript,
    blank: blankTextArb,
  })
  .map(({ kind, sample, textKind, currentKind, freeText, freeCurrent, blank }) => {
    const text = textKind === 'free' ? freeText : textKind === 'blank' ? blank : sample;
    const current =
      currentKind === 'free'
        ? freeCurrent
        : currentKind === 'blank'
          ? blank
          : currentKind === 'empty'
            ? ''
            : currentKind === 'text'
              ? text
              : currentKind === 'sample'
                ? sample
                : ` ${text}\n`;
    return { kind, current, sample, text };
  });

// ---- modelContext member shapes (P111) -------------------------------------

export type ContextMemberShape =
  | 'host-missing'
  | 'host-null'
  | 'missing'
  | 'null'
  | 'number'
  | 'string'
  | 'no-register'
  | 'non-function-register'
  | 'throwing-getter'
  | 'throwing-register-getter'
  | 'valid'
  | 'valid-inherited';

export interface ContextHostCase {
  /** The `document` or `navigator` stand-in (may be undefined or null). */
  host: unknown;
  shape: ContextMemberShape;
  /** True exactly when `host.modelContext` is a non-null object with a function `registerTool`. */
  valid: boolean;
  /** The `modelContext` object when `valid`, else null (compare by identity). */
  context: object | null;
}

const VALID_SHAPES: ReadonlySet<ContextMemberShape> = new Set<ContextMemberShape>(['valid', 'valid-inherited']);

/** Host object whose fast-check printout never reads `modelContext` (its getter may throw). */
function contextHost(shape: ContextMemberShape, define: (host: object) => void): object {
  const host: Record<PropertyKey, unknown> = {};
  define(host);
  Object.defineProperty(host, fc.toStringMethod, { value: () => `host(${shape})`, enumerable: false });
  return host;
}

const withMember = (value: unknown) => (host: object) =>
  Object.defineProperty(host, 'modelContext', { value, enumerable: true, configurable: true });

const throwingGetter = (name: string) => (host: object) =>
  Object.defineProperty(host, name, {
    get() {
      throw new Error(`${name} getter throws`);
    },
    enumerable: true,
    configurable: true,
  });

function buildContextHost(shape: ContextMemberShape, variant: number, withWait: boolean): ContextHostCase {
  const registerTool = (): undefined => undefined;
  let context: object | null = null;
  let host: unknown;
  switch (shape) {
    case 'host-missing':
      host = undefined;
      break;
    case 'host-null':
      host = null;
      break;
    case 'missing':
      host = contextHost(shape, () => undefined);
      break;
    case 'null':
      host = contextHost(shape, withMember(null));
      break;
    case 'number':
      host = contextHost(shape, withMember([0, 42, Number.NaN][variant % 3]));
      break;
    case 'string':
      host = contextHost(shape, withMember(['', 'modelContext', 'registerTool'][variant % 3]));
      break;
    case 'no-register':
      host = contextHost(shape, withMember(variant % 2 === 0 ? {} : { waitForToolsUntil: () => undefined }));
      break;
    case 'non-function-register':
      host = contextHost(
        shape,
        withMember({ registerTool: [null, 1, 'registerTool', {}, true][variant % 5] }),
      );
      break;
    case 'throwing-getter':
      host = contextHost(shape, throwingGetter('modelContext'));
      break;
    case 'throwing-register-getter': {
      const member = {};
      throwingGetter('registerTool')(member);
      Object.defineProperty(member, fc.toStringMethod, { value: () => 'throwingRegister', enumerable: false });
      host = contextHost(shape, withMember(member));
      break;
    }
    case 'valid': {
      const member: Record<string, unknown> = { registerTool };
      if (withWait) member.waitForToolsUntil = () => undefined;
      context = member;
      host = contextHost(shape, withMember(member));
      break;
    }
    case 'valid-inherited': {
      const member = Object.create({ registerTool }) as object;
      context = member;
      host = contextHost(shape, withMember(member));
      break;
    }
  }
  return { host, shape, valid: VALID_SHAPES.has(shape), context };
}

const CONTEXT_SHAPES: readonly ContextMemberShape[] = [
  'host-missing',
  'host-null',
  'missing',
  'null',
  'number',
  'string',
  'no-register',
  'non-function-register',
  'throwing-getter',
  'throwing-register-getter',
  'valid',
  'valid-inherited',
];

/** One `document` or `navigator` stand-in with a `modelContext` member of the given shape (fresh objects each run). */
export const contextHostArb: fc.Arbitrary<ContextHostCase> = fc
  .tuple(
    fc.oneof(
      { weight: 3, arbitrary: fc.constantFrom(...CONTEXT_SHAPES) },
      { weight: 1, arbitrary: fc.constantFrom<ContextMemberShape>('valid', 'valid-inherited') },
    ),
    fc.nat({ max: 29 }),
    fc.boolean(),
  )
  .map(([shape, variant, withWait]) => buildContextHost(shape, variant, withWait));

export interface ContextEnvCase {
  env: DetectEnv;
  document: ContextHostCase;
  navigator: ContextHostCase;
}

/** A Detect_Env built from two independent host shapes. */
export const contextEnvArb: fc.Arbitrary<ContextEnvCase> = fc
  .tuple(contextHostArb, contextHostArb)
  .map(([document, navigator]) => ({ env: { document: document.host, navigator: navigator.host }, document, navigator }));

// ---- Origin_Trial_Token strings (P112) -------------------------------------

/** The fixed invalid-token message of the design (Error Handling); it never contains the token. */
export const ORIGIN_TRIAL_INVALID_MESSAGE =
  `${ORIGIN_TRIAL_ENV} is not a valid origin trial token ` +
  `(allowed: A-Z a-z 0-9 + / =, at most ${MAX_TOKEN_LENGTH} characters)`;

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
const TOKEN_PATTERN_REF = /^[A-Za-z0-9+/=]+$/;

/** Characters `String.prototype.trim` removes. */
const TRIMMED_WHITESPACE = [' ', '\t', '\n', '\r', '\v', '\f', '\u00a0', '\u3000', '\ufeff', '\u2028'] as const;

/** Characters outside `A-Za-z0-9+/=`, including whitespace that is inside the token (not trimmed). */
const OUTSIDE_TOKEN_CHARS = [
  '-', '_', '.', '~', '!', '"', "'", '`', '<', '>', '&', '(', ')', ',', ':', ';', '?', '@',
  '[', ']', '{', '}', '|', '^', '*', '$', '%', '#', '\\', ' ', '\t', '\n', '\u0000',
  'é', '中', '😀', '\u00a0', '\ud800',
] as const;

const tokenBodyArb = (minLength: number, maxLength: number): fc.Arbitrary<string> =>
  fc
    .array(fc.constantFrom(...TOKEN_ALPHABET.split('')), { minLength, maxLength })
    .map((cs) => cs.join(''));

const paddingArb: fc.Arbitrary<string> = fc
  .array(fc.constantFrom(...TRIMMED_WHITESPACE), { maxLength: 3 })
  .map((cs) => cs.join(''));

/** Tokens of an exact length from a short repeated seed (cheap even at 4,100 characters). */
const tokenOfLengthArb = (lengths: { min: number; max: number }): fc.Arbitrary<string> =>
  fc
    .tuple(fc.integer(lengths), tokenBodyArb(1, 16))
    .map(([n, seed]) => seed.repeat(Math.ceil(n / seed.length)).slice(0, n));

export type TokenExpectation = 'none' | 'tag' | 'invalid';

export interface TokenCase {
  raw: string | undefined;
  /** `raw.trim()`, or undefined for undefined input. */
  trimmed: string | undefined;
  /** By the rule of criteria 2.1 to 2.3: blank is none; 1 to 4096 characters of the alphabet is tag. */
  expected: TokenExpectation;
  /** True when the trimmed input occurs inside ORIGIN_TRIAL_INVALID_MESSAGE (only possible for short inputs). */
  isSubstringOfMessage: boolean;
}

function tokenCase(raw: string | undefined): TokenCase {
  const trimmed = raw?.trim();
  let expected: TokenExpectation;
  if (trimmed === undefined || trimmed === '') expected = 'none';
  else if (trimmed.length <= MAX_TOKEN_LENGTH && TOKEN_PATTERN_REF.test(trimmed)) expected = 'tag';
  else expected = 'invalid';
  const isSubstringOfMessage =
    trimmed !== undefined && trimmed !== '' && ORIGIN_TRIAL_INVALID_MESSAGE.includes(trimmed);
  return { raw, trimmed, expected, isSubstringOfMessage };
}

/**
 * Raw Origin_Trial_Token values tagged with the expected outcome: `undefined`,
 * blank strings, whitespace-padded valid tokens, tokens with one character
 * outside the alphabet, and tokens of 4,090 to 4,100 characters. May include
 * invalid inputs that occur inside the fixed message (see `isSubstringOfMessage`).
 */
export const taggedTokenCaseArb: fc.Arbitrary<TokenCase> = fc
  .oneof(
    { weight: 1, arbitrary: fc.constant<string | undefined>(undefined) },
    { weight: 1, arbitrary: paddingArb },
    {
      weight: 3,
      arbitrary: fc.tuple(paddingArb, tokenBodyArb(1, 80), paddingArb).map(([a, t, b]) => a + t + b),
    },
    {
      weight: 4,
      arbitrary: fc
        .tuple(
          paddingArb,
          tokenBodyArb(0, 20),
          fc.oneof(
            { weight: 3, arbitrary: fc.constantFrom(...OUTSIDE_TOKEN_CHARS) },
            {
              weight: 1,
              arbitrary: fc
                .string({ unit: 'binary', minLength: 1, maxLength: 1 })
                .filter((c) => !TOKEN_PATTERN_REF.test(c)),
            },
          ),
          tokenBodyArb(0, 20),
          paddingArb,
        )
        .map(([a, pre, bad, post, b]) => a + pre + bad + post + b),
    },
    {
      weight: 2,
      arbitrary: fc
        .tuple(paddingArb, tokenOfLengthArb({ min: MAX_TOKEN_LENGTH - 6, max: MAX_TOKEN_LENGTH + 4 }), paddingArb)
        .map(([a, t, b]) => a + t + b),
    },
  )
  .map(tokenCase);

/**
 * Like `taggedTokenCaseArb`, without invalid inputs whose trimmed text occurs
 * in the fixed message (for example `A-Z`, `(`, or `_`), so a property can
 * require that the message never contains the trimmed input.
 */
export const tokenCaseArb: fc.Arbitrary<TokenCase> = taggedTokenCaseArb.filter(
  (c) => !(c.expected === 'invalid' && c.isSubstringOfMessage),
);

// ---------------------------------------------------------------------------
// scenebeat-help-guide (P115 to P118): guide inline text, blocks, sections and
// section lists, image refs, Guide_Image specs and guide file maps, and
// Help_Gate event sequences
// ---------------------------------------------------------------------------

// ----- Guide inline text (P115, P116) -----------------------------------------

/** Astral (two UTF-16 units, one code point) and BMP characters mixed. */
const GUIDE_ASTRAL_TEXTS = ['😀', '𝒜', '🎬', '𠀀字', 'a😀b', '🇨🇳'] as const;

/** Any short text: plain, astral, empty, or whitespace. */
export const guideTextArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: fc.string({ maxLength: 12 }) },
  { weight: 2, arbitrary: fc.string({ unit: 'binary', maxLength: 8 }) },
  {
    weight: 2,
    arbitrary: fc.constantFrom('Load sample', 'Present', '字幕', 'Tip', ...GUIDE_ASTRAL_TEXTS),
  },
  { weight: 1, arbitrary: fc.constantFrom('', ' ', '  \t', '\n') },
);

/** Text with at least one non-whitespace character. */
export const guideFilledTextArb: fc.Arbitrary<string> = fc
  .tuple(fc.constantFrom('A', 'Scenes', '场景', '😀'), fc.string({ maxLength: 10 }))
  .map(([head, tail]) => head + tail);

/** A title that is text, empty, or whitespace only. */
export const guideTitleArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: guideFilledTextArb },
  { weight: 1, arbitrary: fc.constantFrom('', ' ', '\t', ' \n ') },
);

const guideKeyArb: fc.Arbitrary<string> = fc.constantFrom(
  'ArrowRight',
  'ArrowLeft',
  'PageDown',
  ' ',
  'Enter',
  'Escape',
  'Alt',
  'Shift',
  'F5',
  'b',
);

/** A plain string or one of the four marked kinds. */
export const guideInlineArb: fc.Arbitrary<Inline> = fc.oneof(
  { weight: 3, arbitrary: guideTextArb },
  { weight: 1, arbitrary: guideTextArb.map((text): Inline => ({ k: 'strong', text })) },
  { weight: 1, arbitrary: guideTextArb.map((text): Inline => ({ k: 'code', text })) },
  { weight: 1, arbitrary: guideTextArb.map((text): Inline => ({ k: 'ui', text })) },
  {
    weight: 1,
    arbitrary: fc.array(guideKeyArb, { minLength: 1, maxLength: 2 }).map((keys): Inline => ({ k: 'keys', keys })),
  },
);

export const guideRichTextArb: fc.Arbitrary<RichText> = fc.array(guideInlineArb, { maxLength: 4 });

// ----- Guide blocks (P115) ------------------------------------------------------

/** Files Guide_Image refs and figures draw from, so figures are known or not and images used or not. */
export const GUIDE_REF_FILES = ['player.png', 'scenes.png', 'present.png', 'export.png', 'offline.png'] as const;

/** Figure files never in GUIDE_REF_FILES. */
const GUIDE_UNKNOWN_FILES = ['missing.png', 'Player.png', ''] as const;

/** A valid lowercase kebab-case id: 1 to 3 parts of 1 to 6 `[a-z0-9]`. */
export const guideValidIdArb: fc.Arbitrary<string> = fc
  .array(
    fc.string({
      unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')),
      minLength: 1,
      maxLength: 6,
    }),
    { minLength: 1, maxLength: 3 },
  )
  .map((parts) => parts.join('-'));

/** A table whose rows have the header's cell count or a different one (0 to 3 rows). */
const guideTableArb: fc.Arbitrary<GuideBlock> = fc
  .integer({ min: 0, max: 4 })
  .chain((columns) =>
    fc.record({
      kind: fc.constant('table' as const),
      id: guideValidIdArb,
      caption: guideTextArb,
      header: fc.array(guideTextArb, { minLength: columns, maxLength: columns }),
      rows: fc.array(
        fc.oneof(
          { weight: 3, arbitrary: fc.constant(columns) },
          { weight: 1, arbitrary: fc.integer({ min: 0, max: 6 }) },
        ).chain((cells) => fc.array(guideRichTextArb, { minLength: cells, maxLength: cells })),
        { maxLength: 3 },
      ),
      rowHeaders: fc.boolean(),
    }),
  );

/** One block of any kind, with broken variants (blank subheadings, ragged tables, unknown figures). */
export const guideBlockArb: fc.Arbitrary<GuideBlock> = fc.oneof(
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('paragraph' as const), text: guideRichTextArb, lead: fc.boolean() }),
  },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('subheading' as const), title: guideTitleArb }) },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('list' as const),
      style: fc.constantFrom('bullets' as const, 'steps' as const),
      items: fc.array(guideRichTextArb, { maxLength: 3 }),
    }),
  },
  { weight: 2, arbitrary: guideTableArb },
  {
    weight: 1,
    arbitrary: fc.record(
      {
        kind: fc.constant('note' as const),
        tone: fc.constantFrom<NoteTone>('tip', 'limit', 'privacy'),
        title: guideTextArb,
        text: guideRichTextArb,
      },
      { requiredKeys: ['kind', 'tone', 'text'] },
    ),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant('figure' as const),
      file: fc.oneof(
        { weight: 3, arbitrary: fc.constantFrom(...GUIDE_REF_FILES) },
        { weight: 1, arbitrary: fc.constantFrom(...GUIDE_UNKNOWN_FILES) },
      ),
    }),
  },
);

/** An empty block list (1 in 4) or 1 to 6 blocks. */
export const guideBlocksArb: fc.Arbitrary<GuideBlock[]> = fc.oneof(
  { weight: 1, arbitrary: fc.constant<GuideBlock[]>([]) },
  { weight: 3, arbitrary: fc.array(guideBlockArb, { minLength: 1, maxLength: 6 }) },
);

// ----- Guide sections (P115, P116) --------------------------------------------------

/**
 * Section ids from a small pool so repeats occur; includes the other SceneBeat
 * page ids with and without their `sb-` prefix (P116).
 */
const GUIDE_ID_POOL = [
  'getting-started',
  'scenes',
  'step-1',
  'step-2',
  'step-3',
  'sb-step-1',
  'sb-scenes',
  ...PANELS.map((panel) => `tab-${panel}`),
  `sb-tab-${PANELS[0]}`,
  'ai-assistant',
  'a1',
] as const;

/** Strings that break SECTION_ID_PATTERN. */
const GUIDE_INVALID_IDS = ['', ' ', 'Getting-started', 'a--b', '-a', 'a-', 'a_b', 'a b', 'é', 'step 1', 'a-😀'] as const;

/** A string Section_Id: valid (generated or pooled) or invalid. */
export const guideStringIdArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 2, arbitrary: guideValidIdArb },
  { weight: 3, arbitrary: fc.constantFrom(...GUIDE_ID_POOL) },
  { weight: 1, arbitrary: fc.constantFrom(...GUIDE_INVALID_IDS) },
);

/** A Section_Id value as the checker sees it: a string, or (rarely) not a string. */
export const guideIdArb: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 9, arbitrary: guideStringIdArb },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(undefined, null, 7, { id: 'scenes' }, ['scenes']) },
);

/** A section as the Guide_Checker reads it; `id` may be a non-string. */
export interface GuideSectionInput {
  id: unknown;
  title: string;
  blocks: GuideBlock[];
}

export const guideSectionInputArb: fc.Arbitrary<GuideSectionInput> = fc.record({
  id: guideIdArb,
  title: guideTitleArb,
  blocks: guideBlocksArb,
});

/** 0 to 14 sections for the Guide_Checker (P115). */
export const guideSectionInputsArb: fc.Arbitrary<GuideSectionInput[]> = fc.array(guideSectionInputArb, {
  maxLength: 14,
  size: 'max',
});

/** 0 to 14 typed sections with string ids and titles, duplicates included (P116). */
export const guideSectionsArb: fc.Arbitrary<GuideSection[]> = fc.array(
  fc.record({ id: guideStringIdArb, title: guideTitleArb, blocks: guideBlocksArb }),
  { maxLength: 14, size: 'max' },
);

/** 0 to 14 sections whose ids are distinct and match SECTION_ID_PATTERN (P116). */
export const guideDistinctSectionsArb: fc.Arbitrary<GuideSection[]> = fc
  .uniqueArray(
    fc.oneof(
      { weight: 1, arbitrary: guideValidIdArb },
      { weight: 1, arbitrary: fc.constantFrom(...GUIDE_ID_POOL) },
    ),
    { maxLength: 14, size: 'max' },
  )
  .chain((ids) =>
    fc
      .array(fc.tuple(guideTitleArb, guideBlocksArb), { minLength: ids.length, maxLength: ids.length })
      .map((rest) => ids.map((id, i): GuideSection => ({ id, title: rest[i]![0], blocks: rest[i]![1] }))),
  );

// ----- Guide image refs (P115) ---------------------------------------------------------

const GUIDE_ALT_CHARS = ['a', 'Z', ' ', 'é', '中', '😀', '𝒜', '🎬'] as const;

/** Exactly `length` code points, mixing astral and BMP characters. */
function guideAltOfLength(length: number): fc.Arbitrary<string> {
  return fc
    .array(fc.constantFrom(...GUIDE_ALT_CHARS), { minLength: length, maxLength: length })
    .map((chars) => chars.join(''));
}

/** Alt text: empty, whitespace, short, or around MAX_ALT_LENGTH code points. */
export const guideAltArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 1, arbitrary: fc.constantFrom('', ' ', '\t\n') },
  { weight: 3, arbitrary: guideTextArb },
  {
    weight: 2,
    arbitrary: fc.integer({ min: MAX_ALT_LENGTH - 3, max: MAX_ALT_LENGTH + 3 }).chain(guideAltOfLength),
  },
);

export const guideImageRefArb: fc.Arbitrary<GuideImageRef> = fc.record({
  file: fc.constantFrom(...GUIDE_REF_FILES),
  alt: guideAltArb,
  caption: fc.oneof(
    { weight: 3, arbitrary: guideFilledTextArb },
    { weight: 1, arbitrary: fc.constantFrom('', '  ') },
  ),
});

/** 0 to 6 image refs (files may repeat). */
export const guideImageRefsArb: fc.Arbitrary<GuideImageRef[]> = fc.array(guideImageRefArb, { maxLength: 6 });

/** Sections and images together: figures and images share GUIDE_REF_FILES (P115). */
export const guideContentArb: fc.Arbitrary<{ sections: GuideSectionInput[]; images: GuideImageRef[] }> =
  fc.record({ sections: guideSectionInputsArb, images: guideImageRefsArb });

// ----- Guide_Image specs and file maps (P117) --------------------------------------------

/** Spec file names: a small pool so duplicates occur. */
export const GUIDE_IMAGE_FILES = ['contents.png', 'player.png', 'scenes.png', 'present.png', 'export.png'] as const;

/** Names only an extra file uses. */
const GUIDE_EXTRA_FILES = ['old.png', 'notes.txt', '.DS_Store'] as const;

/** Sides: even, odd, zero, around MAX_GUIDE_SIDE, up to 2000. */
export const guideSideArb: fc.Arbitrary<number> = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 800 }).map((n) => n * 2) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 999 }).map((n) => n * 2 + 1) },
  { weight: 1, arbitrary: fc.constant(0) },
  { weight: 2, arbitrary: fc.integer({ min: MAX_GUIDE_SIDE - 3, max: MAX_GUIDE_SIDE + 3 }) },
  { weight: 1, arbitrary: fc.integer({ min: MAX_GUIDE_SIDE + 1, max: 2000 }) },
);

/** 0 to 10 specs. */
export const guideImageSpecsArb: fc.Arbitrary<GuideImageSpec[]> = fc.array(
  fc.record({ file: fc.constantFrom(...GUIDE_IMAGE_FILES), width: guideSideArb, height: guideSideArb }),
  { maxLength: 10, size: 'max' },
);

/** How a named file is present: missing, a PNG of the declared or another size, a JPEG, or unknown bytes. */
type GuideFileChoice =
  | { kind: 'missing' }
  | { kind: 'png-declared' }
  | { kind: 'png-other'; width: number; height: number }
  | { kind: 'jpeg'; jpeg: JpegSpec }
  | { kind: 'other'; bytes: Uint8Array };

const guideFileChoiceArb: fc.Arbitrary<GuideFileChoice> = fc.oneof(
  { weight: 1, arbitrary: fc.constant<GuideFileChoice>({ kind: 'missing' }) },
  { weight: 6, arbitrary: fc.constant<GuideFileChoice>({ kind: 'png-declared' }) },
  {
    weight: 1,
    arbitrary: fc
      .tuple(fc.integer({ min: 1, max: 2000 }), fc.integer({ min: 1, max: 2000 }))
      .map(([width, height]): GuideFileChoice => ({ kind: 'png-other', width, height })),
  },
  { weight: 1, arbitrary: jpegSpecArb().map((jpeg): GuideFileChoice => ({ kind: 'jpeg', jpeg })) },
  { weight: 1, arbitrary: unreadableBytesArb.map((bytes): GuideFileChoice => ({ kind: 'other', bytes })) },
);

/** About 1 in 20 files: padded to just under, at, or over MAX_GUIDE_IMAGE_BYTES. */
const guidePaddedToArb: fc.Arbitrary<number | null> = fc.oneof(
  { weight: 19, arbitrary: fc.constant(null) },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      MAX_GUIDE_IMAGE_BYTES - 1,
      MAX_GUIDE_IMAGE_BYTES,
      MAX_GUIDE_IMAGE_BYTES + 1,
      MAX_GUIDE_IMAGE_BYTES + 4096,
    ),
  },
);

/** About 1 in 20 maps: spread a total just under, at, or over MAX_GUIDE_SET_BYTES over the present files. */
const guideTotalArb: fc.Arbitrary<number | null> = fc.oneof(
  { weight: 19, arbitrary: fc.constant(null) },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      MAX_GUIDE_SET_BYTES - 1,
      MAX_GUIDE_SET_BYTES,
      MAX_GUIDE_SET_BYTES + 1,
      MAX_GUIDE_SET_BYTES + 8192,
    ),
  },
);

/**
 * Input for `checkGuideImages`: the specs and the file map of the guide
 * directory. `fileSpecs` records how each file was made (P117's reference
 * model reads sizes and formats from it). Printed as a summary, not as bytes.
 */
export interface GuideImageCase {
  specs: GuideImageSpec[];
  files: Map<string, Uint8Array>;
  fileSpecs: Map<string, ScreenshotFileSpec>;
}

function guideFileSpecOf(
  choice: Exclude<GuideFileChoice, { kind: 'missing' }>,
  declared: GuideImageSpec,
  paddedTo: number | null,
): ScreenshotFileSpec {
  switch (choice.kind) {
    case 'png-declared':
      // A PNG side is at least 1, so a declared 0 gives a 1 px side (a `size` mismatch).
      return { kind: 'png', width: Math.max(1, declared.width), height: Math.max(1, declared.height), paddedTo };
    case 'png-other':
      return { kind: 'png', width: choice.width, height: choice.height, paddedTo };
    case 'jpeg':
      return { kind: 'jpeg', jpeg: choice.jpeg, paddedTo };
    case 'other':
      return { kind: 'other', bytes: choice.bytes };
  }
}

/** The header bytes of a spec without padding. */
function guideHeadLength(spec: ScreenshotFileSpec): number {
  return screenshotFileBytes({ ...spec, ...(spec.kind === 'other' ? {} : { paddedTo: null }) }).length;
}

/**
 * Specs plus a file map: per spec file name (first spec wins) a missing file
 * or a PNG (`encodePngHeader`, declared or other size), JPEG, or unknown bytes;
 * 0 to 3 extra files. Each file is one `Uint8Array` allocation.
 */
export const guideImageCaseArb: fc.Arbitrary<GuideImageCase> = guideImageSpecsArb.chain((specs) => {
  const firstByName = new Map<string, GuideImageSpec>();
  for (const spec of specs) if (!firstByName.has(spec.file)) firstByName.set(spec.file, spec);
  const names = [...firstByName.keys()];
  return fc
    .record({
      choices: fc.array(fc.tuple(guideFileChoiceArb, guidePaddedToArb), {
        minLength: names.length,
        maxLength: names.length,
      }),
      extras: fc.uniqueArray(
        fc.tuple(
          fc.constantFrom(...GUIDE_EXTRA_FILES, ...GUIDE_IMAGE_FILES),
          fc.integer({ min: 2, max: 1600 }),
          fc.integer({ min: 2, max: 1600 }),
        ),
        { maxLength: 3, selector: ([name]) => name },
      ),
      total: guideTotalArb,
    })
    .map(({ choices, extras, total }) => {
      const fileSpecs = new Map<string, ScreenshotFileSpec>();
      names.forEach((name, i) => {
        const [choice, paddedTo] = choices[i]!;
        if (choice.kind === 'missing') return;
        fileSpecs.set(name, guideFileSpecOf(choice, firstByName.get(name)!, paddedTo));
      });
      for (const [name, width, height] of extras) {
        if (!fileSpecs.has(name) && !firstByName.has(name)) {
          fileSpecs.set(name, { kind: 'png', width, height, paddedTo: null });
        }
      }
      // Spread the total over the named PNG and JPEG files (unknown bytes stay as they are).
      if (total !== null) {
        const padded = names.filter((name) => {
          const spec = fileSpecs.get(name);
          return spec !== undefined && spec.kind !== 'other';
        });
        const fixed = names.reduce((sum, name) => {
          const spec = fileSpecs.get(name);
          return spec !== undefined && spec.kind === 'other' ? sum + spec.bytes.length : sum;
        }, 0);
        const share = Math.floor(Math.max(0, total - fixed) / Math.max(1, padded.length));
        padded.forEach((name, i) => {
          const spec = fileSpecs.get(name)!;
          if (spec.kind === 'other') return;
          const rest = i === padded.length - 1 ? Math.max(0, total - fixed) - share * (padded.length - 1) : share;
          fileSpecs.set(name, { ...spec, paddedTo: Math.max(rest, guideHeadLength(spec)) });
        });
      }
      const files = new Map<string, Uint8Array>();
      for (const [name, spec] of fileSpecs) files.set(name, screenshotFileBytes(spec));
      const summary = (): string =>
        `GuideImageCase(specs=${JSON.stringify(specs)}, files=${JSON.stringify(
          [...files].map(([name, bytes]) => {
            const spec = fileSpecs.get(name)!;
            const made = spec.kind === 'png' ? `png ${spec.width}x${spec.height}` : spec.kind;
            return `${name}: ${made}, ${bytes.length} bytes`;
          }),
        )})`;
      return Object.assign({ specs, files, fileSpecs }, { [fc.toStringMethod]: summary }) as GuideImageCase;
    });
});

// ----- Help_Gate event sequences (P118) ----------------------------------------------------

export const helpGateEventArb: fc.Arbitrary<HelpGateEvent> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.constantFrom<HelpGateEvent>(
      { type: 'open-help' },
      { type: 'close-help' },
      { type: 'confirm-opened' },
      { type: 'confirm-closed' },
      { type: 'presenter-opened' },
      { type: 'presenter-closed' },
    ),
  },
  {
    weight: 1,
    arbitrary: fc
      .record({ confirm: fc.boolean(), presenting: fc.boolean() })
      .map(({ confirm, presenting }): HelpGateEvent => ({ type: 'sync', confirm, presenting })),
  },
);

/** 0 to 40 Help_Gate events. */
export const helpGateEventsArb: fc.Arbitrary<HelpGateEvent[]> = fc.array(helpGateEventArb, {
  maxLength: 40,
  size: 'max',
});
