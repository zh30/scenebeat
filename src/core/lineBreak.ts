/**
 * Line_Break_Rules (scenebeat-scene-visuals Requirement 11): atoms, kinsoku
 * glue, greedy fill, and Balanced_Wrap. Pure; the measure function is a
 * parameter so the Player and the Video_Renderer break lines identically.
 */
import type { FontSpec, MeasureText } from './sceneLayout';

/** Characters that never start a line (criterion 11.1). */
export const LINE_START_PROHIBITED: ReadonlySet<string> = new Set([
  ...'，。、．：；！？）」』》〉】〕”’…‥·ー々,.;:!?)]}%％',
]);
/** Characters that never end a line (criterion 11.2). */
export const LINE_END_PROHIBITED: ReadonlySet<string> = new Set([...'（「『《〈【〔“‘([{$¥€£']);

export interface BreakOptions {
  maxWidth: number;
  /** Not applied here; the layout checks it (kept for callers that pass it). */
  maxLines?: number;
  balanced?: boolean;
}

const NUMBER_GROUP_RE = /^[$¥€£]?\d+(?:[,，]\d{3})*(?:\.\d+)?(?:%|％|万|亿|千|倍|元|x|×)?(?:[A-Za-z0-9]*(?:['’\-./@][A-Za-z0-9]+)*)/u;
const LATIN_RUN_RE = /^[A-Za-z0-9]+(?:['’\-./@][A-Za-z0-9]+)*/;
const SPACE_RE = /^\s+/u;

/**
 * Unbreakable units in text order; they concatenate to `text`. Whitespace
 * attaches to the atom before it.
 */
export function toAtoms(text: string): string[] {
  const atoms: string[] = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    let atom: string;
    const space = SPACE_RE.exec(rest);
    if (space) {
      if (atoms.length > 0) atoms[atoms.length - 1] += space[0];
      else atoms.push(space[0]);
      i += space[0].length;
      continue;
    }
    const num = /^[$¥€£]?\d/u.test(rest) ? NUMBER_GROUP_RE.exec(rest) : null;
    const latin = num ? null : LATIN_RUN_RE.exec(rest);
    if (num) atom = num[0];
    else if (latin) atom = latin[0];
    else if (rest.startsWith('……') || rest.startsWith('——')) atom = rest.slice(0, 2);
    else atom = String.fromCodePoint(rest.codePointAt(0) ?? 0);
    atoms.push(atom);
    i += atom.length;
  }
  return atoms;
}

function firstChar(s: string): string {
  return String.fromCodePoint(s.codePointAt(0) ?? 0);
}

function lastChar(s: string): string {
  const t = [...s.trimEnd()];
  return t[t.length - 1] ?? '';
}

/** Atoms glued so that no break falls before a closer or after an opener. */
export function toGroups(text: string): string[] {
  const groups: string[] = [];
  for (const atom of toAtoms(text)) {
    const prev = groups[groups.length - 1];
    if (
      prev !== undefined &&
      prev.trim() !== '' &&
      (LINE_START_PROHIBITED.has(firstChar(atom)) || LINE_END_PROHIBITED.has(lastChar(prev)))
    ) {
      groups[groups.length - 1] = prev + atom;
    } else {
      groups.push(atom);
    }
  }
  return groups;
}

function greedy(groups: readonly string[], width: number, font: FontSpec, measure: MeasureText): string[] {
  const lines: string[] = [];
  let current = '';
  const fits = (s: string): boolean => measure(s.trimEnd(), font) <= width;
  for (const g of groups) {
    if (fits(current + g)) {
      current += g;
      continue;
    }
    // A whitespace-only line is never emitted: it stays with what follows.
    if (current.trim() !== '') {
      lines.push(current);
      current = '';
    }
    // Fits on its own (leading whitespace from the text start may overhang).
    if (fits(g)) {
      current += g;
      continue;
    }
    // Wider than the line on its own: split by code points.
    for (const cp of g) {
      if (current.trim() === '' || fits(current + cp)) current += cp;
      else {
        lines.push(current);
        current = cp;
      }
    }
  }
  if (current !== '') lines.push(current);
  return lines;
}

/**
 * Width Balanced_Wrap uses: the smallest integer width in [widest group,
 * maxWidth] that keeps the greedy line count, or maxWidth for one line.
 */
export function balancedWidth(text: string, font: FontSpec, measure: MeasureText, maxWidth: number): number {
  const groups = toGroups(text);
  const target = greedy(groups, maxWidth, font, measure).length;
  if (target < 2) return maxWidth;
  const widest = Math.max(0, ...groups.map((g) => measure(g.trimEnd(), font)));
  let lo = Math.ceil(Math.min(widest, maxWidth));
  let hi = Math.floor(maxWidth);
  if (lo > hi) return maxWidth;
  if (greedy(groups, hi, font, measure).length !== target) return maxWidth;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (greedy(groups, mid, font, measure).length === target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Lines of `text` (trailing spaces kept, so they concatenate to `text`). */
export function breakLines(text: string, font: FontSpec, measure: MeasureText, opts: BreakOptions): string[] {
  if (text.trim() === '') return [];
  const groups = toGroups(text);
  const width = opts.balanced ? balancedWidth(text, font, measure, opts.maxWidth) : opts.maxWidth;
  return greedy(groups, width, font, measure);
}
