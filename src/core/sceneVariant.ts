/**
 * Variant_Detector (scenebeat-scene-visuals Requirements 1 to 6): maps a Scene
 * to its Scene_Variant and Variant_Details, derived from the template, data,
 * and Effective_Text at render time. Nothing is stored in the storyboard.
 * Pure, total, deterministic.
 */
import { findQuote, matchTimeline, type QuoteMatch } from './assignTemplate';
import { detectDirection, type Direction } from './direction';
import { readingLength } from './duration';
import { findSpeakerMatch } from './speaker';
import type { Scene } from './types';

export type { Direction } from './direction';
export type QuoteStyle = 'curly' | 'corner' | 'double-corner';

/** Split of a big-number value; `number` is '' when the value has no ASCII digit. */
export interface ValueParts {
  prefix: string;
  number: string;
  suffix: string;
}

export type BigNumberVariant = 'currency' | 'percent' | 'multiplier' | 'scaled-count' | 'plain';
export type QuoteVariant = 'short' | 'long';
export type TimelineVariant = 'year' | 'date' | 'sequence' | 'plain';
export type KeywordVariant = 'statement' | 'question';

export type SceneVariantInfo =
  | {
      template: 'big-number';
      variant: BigNumberVariant;
      value: string;
      parts: ValueParts;
      direction: Direction;
      /** `×` for a multiplier detected from the text after the value, else `parts.suffix`. */
      suffixText: string;
    }
  | {
      template: 'quote';
      variant: QuoteVariant;
      style: QuoteStyle;
      quote: string;
      speaker: string | null;
      context: string;
    }
  | {
      template: 'timeline';
      variant: TimelineVariant;
      label: string;
      dateParts: { year: string; day: string } | null;
      step: 1 | 2 | 3 | null;
    }
  | {
      template: 'keyword-highlight';
      variant: KeywordVariant;
      /** Keywords that occur in the text, in reveal order. */
      keywords: string[];
    };

/** Reading_Units of a Short_Quote at most. */
export const SHORT_QUOTE_UNITS = 12;

const NUMBER_PART_RE = /\d+(?:[,，]\d{3})*(?:\.\d+)?/;
const CURRENCY_SYMBOL_RE = /[$¥€£]/;
const SCALED_SUFFIXES = new Set(['万', '亿', '千', 'k', 'K', 'M', 'B', 'thousand', 'million', 'billion']);

function dataString(scene: Scene, key: 'value' | 'quote' | 'label'): string | null {
  const v = (scene.data as unknown as Record<string, unknown> | null)?.[key];
  return typeof v === 'string' ? v : null;
}

/** Value_Parts: Prefix, first Number_Part, and Suffix of a value. */
export function parseValueParts(value: string): ValueParts {
  const m = NUMBER_PART_RE.exec(value);
  if (!m) return { prefix: value, number: '', suffix: '' };
  return { prefix: value.slice(0, m.index), number: m[0], suffix: value.slice(m.index + m[0].length) };
}

/** True when the text right after the first occurrence of `value` reads as a multiplier. */
function textMultiplier(text: string, value: string): boolean {
  if (value === '') return false;
  const at = text.indexOf(value);
  if (at < 0) return false;
  const after = text.slice(at + value.length);
  return /^ ?[xX×](?![\p{L}])/u.test(after) || after.startsWith(' times');
}

function bigNumberVariant(scene: Scene): SceneVariantInfo {
  const value = dataString(scene, 'value') ?? '';
  const parts = parseValueParts(value);
  const suffix = parts.suffix.trim();
  const direction = detectDirection(scene.text);
  let variant: BigNumberVariant = 'plain';
  let suffixText = parts.suffix;
  if (parts.number !== '') {
    if (CURRENCY_SYMBOL_RE.test(parts.prefix) || /^(?:元|万元|亿元)/.test(suffix)) variant = 'currency';
    else if (suffix === '%' || suffix === '％') variant = 'percent';
    else if (suffix === '倍') variant = 'multiplier';
    else if (suffix === '' && textMultiplier(scene.text, value)) {
      variant = 'multiplier';
      suffixText = '×';
    } else if (SCALED_SUFFIXES.has(suffix)) variant = 'scaled-count';
  }
  return { template: 'big-number', variant, value, parts, direction, suffixText };
}

function quoteStyle(q: QuoteMatch | null): QuoteStyle {
  if (q === null) return 'curly';
  if (q.open === '「') return 'corner';
  if (q.open === '『') return 'double-corner';
  return 'curly';
}

const EDGE_TRIM_RE = /^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu;

function quoteVariant(scene: Scene): SceneVariantInfo {
  const text = scene.text;
  const quote = dataString(scene, 'quote') || text;
  const { englishWords, chineseChars } = readingLength(quote);
  const variant: QuoteVariant = englishWords + chineseChars <= SHORT_QUOTE_UNITS ? 'short' : 'long';
  const q = findQuote(text);
  const attribution = q ? findSpeakerMatch(text, q) : null;
  let context = '';
  if (q) {
    // Remove the quotation and the attribution span, then trim spaces and punctuation.
    const cuts: Array<[number, number]> = [[q.start, q.end]];
    if (attribution) cuts.push([attribution.start, attribution.end]);
    cuts.sort((a, b) => a[0] - b[0]);
    let rest = '';
    let pos = 0;
    for (const [s, e] of cuts) {
      if (s > pos) rest += text.slice(pos, s);
      pos = Math.max(pos, e);
    }
    rest += text.slice(pos);
    context = rest.replace(EDGE_TRIM_RE, '');
  }
  return {
    template: 'quote',
    variant,
    style: quoteStyle(q),
    quote,
    speaker: attribution?.speaker ?? null,
    context,
  };
}

const SEQUENCE_STEPS: Readonly<Record<string, 1 | 2 | 3>> = {
  first: 1, then: 2, next: 2, 'after that': 2, finally: 3,
  首先: 1, 然后: 2, 接着: 2, 之后: 2, 最后: 3,
};
const MONTH_RE =
  'January|February|March|April|May|June|July|August|September|October|November|December|' +
  'Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
const ZH_DATE_PARTS_RE = /^(\d+年)(\d+月(?:\d+日)?)$/;
const EN_DATE_PARTS_RE = new RegExp(`^((?:${MONTH_RE})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?)(?:,\\s*|\\s+)(\\d{4})$`, 'i');

function timelineVariant(scene: Scene): SceneVariantInfo {
  const label = dataString(scene, 'label') ?? '';
  const base = { template: 'timeline' as const, label, dateParts: null, step: null };
  if (/^[12]\d{3}$/.test(label) || /^\d+年$/.test(label)) return { ...base, variant: 'year' };
  const step = SEQUENCE_STEPS[label.toLowerCase().replace(/\s+/g, ' ')];
  if (step !== undefined) return { ...base, variant: 'sequence', step };
  if (label !== '' && matchTimeline(label) === label) {
    const zh = ZH_DATE_PARTS_RE.exec(label);
    if (zh) return { ...base, variant: 'date', dateParts: { year: zh[1], day: zh[2] } };
    const en = EN_DATE_PARTS_RE.exec(label);
    if (en) return { ...base, variant: 'date', dateParts: { year: en[2], day: en[1] } };
    return { ...base, variant: 'date' };
  }
  return { ...base, variant: 'plain' };
}

const QUESTION_END_RE = /[?？][”"’'」』)）\]】》〉]*\s*$/u;

/** Keywords that occur in `text`, by first occurrence (ties: longest first), without duplicates. */
export function revealOrder(text: string, keywords: readonly string[]): string[] {
  const seen = new Set<string>();
  const found: Array<{ k: string; at: number }> = [];
  for (const k of keywords) {
    if (k === '' || seen.has(k)) continue;
    seen.add(k);
    const at = text.indexOf(k);
    if (at >= 0) found.push({ k, at });
  }
  found.sort((a, b) => a.at - b.at || b.k.length - a.k.length);
  return found.map((f) => f.k);
}

function keywordVariant(scene: Scene): SceneVariantInfo {
  const raw = (scene.data as unknown as Record<string, unknown> | null)?.keywords;
  const keywords = Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : [];
  return {
    template: 'keyword-highlight',
    variant: QUESTION_END_RE.test(scene.text) ? 'question' : 'statement',
    keywords: revealOrder(scene.text, keywords),
  };
}

/** Scene_Variant and Variant_Details of a Scene. Pure and total. */
export function detectVariant(scene: Scene): SceneVariantInfo {
  switch (scene.template) {
    case 'big-number':
      return bigNumberVariant(scene);
    case 'quote':
      return quoteVariant(scene);
    case 'timeline':
      return timelineVariant(scene);
    default:
      return keywordVariant(scene);
  }
}
