/**
 * Canvas_Layout (scenebeat-scene-visuals): the pure layout of a Scene's
 * Scene_Variant inside the Content_Zone of an Aspect_Ratio. The Player, the
 * Fallback_View, and the Video_Renderer share it, and the measure function is
 * a parameter so line breaks match. No DOM, canvas, or I/O.
 */
import type { FontFamilyId, FontWeight } from './sceneTheme';
import { getAspectRatio, type AspectRatioId } from './aspectRatio';
import { highlightRanges } from './highlight';
import { breakLines } from './lineBreak';
import type { SceneVariantInfo } from './sceneVariant';
import {
  contentZone,
  floorSize,
  fontString,
  LONG_QUOTE_TYPE,
  PALETTE,
  TYPE_SCALE,
  type TypeRole,
  type TypeSpec,
} from './sceneTheme';
import type { Scene } from './types';

export interface FontSpec {
  sizePx: number;
  weight: FontWeight;
  /** Font stack; `sans` when absent. */
  family?: FontFamilyId;
}

/** Width in px of `text` drawn with `font`. */
export type MeasureText = (text: string, font: FontSpec) => number;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ---------------------------------------------------------------------------
// layoutScene (scenebeat-scene-visuals Requirements 1 to 5, 8, 10, 11)
// ---------------------------------------------------------------------------


/** Font scales tried in order, as k / 10 to avoid float accumulation. */
export const FIT_SCALES: readonly number[] = Object.freeze([10, 9, 8, 7, 6, 5, 4].map((k) => k / 10));
const MIN_SCALE = 0.4;
const ELLIPSIS = '…';
/** Baseline position inside a line box, as a fraction of the line height. */
const BASELINE = 0.8;
/** Optical centre shift: 3% of the Content_Zone height (Requirement 10.3). */
const OPTICAL_SHIFT = 0.03;
/** Minimum hero to context size ratio (Requirement 8.6). */
const HERO_CONTEXT_RATIO = 2.5;

export interface LayoutSegment {
  text: string;
  x: number;
  width: number;
  /** Index in the variant's reveal order when this segment is a keyword occurrence. */
  keyword: number | null;
  /** Drawn in the template accent (the value inside a big-number context). */
  accent: boolean;
}

export interface LayoutLine {
  /** Line text, trailing spaces kept; ends with `…` when truncated. */
  text: string;
  x: number;
  baseline: number;
  /** Width of `text.trimEnd()`. */
  width: number;
  segments: LayoutSegment[];
}

interface ElementBase {
  /** Unique, stable within a layout; the motion plan keys on it. */
  id: string;
  /** Bounding box in frame px (transform origin and zone checks). */
  box: Rect;
}

export type TextRole = TypeRole | 'mark' | 'qmark';

export interface TextElement extends ElementBase {
  type: 'text';
  role: TextRole;
  font: FontSpec;
  fontCss: string;
  color: string;
  /** Opacity multiplier of the colour (the question mark is 0.3). */
  alpha: number;
  align: 'center' | 'left';
  lineHeightPx: number;
  lines: LayoutLine[];
}

export interface ValueCell {
  char: string;
  x: number;
  w: number;
}

export interface ValueElement extends ElementBase {
  type: 'value';
  numberPart: string;
  numberFont: FontSpec;
  numberFontCss: string;
  affixFont: FontSpec;
  affixFontCss: string;
  prefix: { text: string; x: number; width: number };
  suffix: { text: string; x: number; width: number };
  /** Final Number_Part cells (tabular digits). */
  cells: ValueCell[];
  /** Width of one digit cell (the widest digit). */
  digitWidth: number;
  /** Right edge of the Number_Part; fixed during the count-up. */
  numberRight: number;
  baseline: number;
  color: string;
}

export interface BarElement extends ElementBase {
  type: 'bar';
  rect: Rect;
  radius: number;
  color: string;
  trackColor: string | null;
  /** Final filled fraction, 0 to 1. */
  fill: number;
  /** `count`: follows the count-up progress; `draw`: follows the draw progress. */
  mode: 'count' | 'draw';
}

export interface ArrowElement extends ElementBase {
  type: 'arrow';
  points: [[number, number], [number, number], [number, number]];
  color: string;
  direction: 'up' | 'down';
}

export interface RuleElement extends ElementBase {
  type: 'rule';
  rect: Rect;
  color: string;
}

export interface TrackElement extends ElementBase {
  type: 'track';
  rect: Rect;
  color: string;
  ticks: number[];
  tickHeight: number;
  tickWidth: number;
}

export interface NodesElement extends ElementBase {
  type: 'nodes';
  cx: number[];
  cy: number;
  r: number;
  kinds: Array<'filled' | 'outline'>;
  color: string;
  outlineColor: string;
  strokeWidth: number;
}

export interface MarkerElement extends ElementBase {
  type: 'marker';
  cx: number;
  cy: number;
  r: number;
  haloR: number;
  color: string;
}

export interface EmphasisElement extends ElementBase {
  type: 'emphasis';
  keyword: number;
  kind: 'sweep' | 'underline';
  rects: Rect[];
  radius: number;
  color: string;
  /** Text redrawn in the accent above an Underline (secondary keywords). */
  redraw: Array<{ text: string; x: number; baseline: number }>;
  fontCss: string;
  /** Ids of the text lines the emphasis sits on. */
  parent: string[];
}

export type LayoutElement =
  | TextElement
  | ValueElement
  | BarElement
  | ArrowElement
  | RuleElement
  | TrackElement
  | NodesElement
  | MarkerElement
  | EmphasisElement;

export interface SceneLayout {
  ratio: AspectRatioId;
  width: number;
  height: number;
  zone: Rect;
  /** Chosen font scale: 1.0, 0.9, ..., 0.4. */
  scale: number;
  truncated: boolean;
  elements: LayoutElement[];
  /** Bounding box of all elements. */
  stack: Rect;
}

/** Content_Zone of a frame, re-exported for callers that only import the layout. */
export { contentZone };

// ----- Text blocks ----------------------------------------------------------

interface RawLine {
  text: string;
  /** Offset of the line in the block text, or -1 after truncation. */
  start: number;
}

interface TextBlockSpec {
  kind: 'text';
  id: string;
  role: TypeRole;
  spec: TypeSpec;
  text: string;
  color: string;
  align: 'center' | 'left';
  /** Keyword ranges (with reveal index) or accent ranges in `text`. */
  ranges: Array<{ start: number; end: number; keyword: number | null; accent: boolean }>;
  /** May be dropped when truncating (Requirement 11.8). */
  droppable: boolean;
  /** Lower bound on the size (the hero stays 2.5 times the context, Requirement 8.6). */
  minSize?: number;
}

interface SizedText {
  spec: TextBlockSpec;
  size: number;
  font: FontSpec;
  maxWidth: number;
  lineHeight: number;
  lines: RawLine[];
  /** True when cut to fewer lines with an ellipsis. */
  cut: boolean;
}

function sizeOf(spec: TypeSpec, ratio: AspectRatioId, scale: number): number {
  const def = spec.sizes[ratio];
  return Math.max(Math.round(def * scale), floorSize(spec, def));
}

function sizeText(b: TextBlockSpec, ratio: AspectRatioId, scale: number, zone: Rect, measure: MeasureText): SizedText {
  const size = Math.max(sizeOf(b.spec, ratio, scale), b.minSize ?? 0);
  const font: FontSpec = { sizePx: size, weight: b.spec.weight, family: b.spec.family };
  const maxWidth = zone.width * b.spec.widthFactor[ratio];
  let start = 0;
  const lines = breakLines(b.text, font, measure, { maxWidth, balanced: true }).map((text) => {
    const line = { text, start };
    start += text.length;
    return line;
  });
  return { spec: b, size, font, maxWidth, lineHeight: size * b.spec.lineHeight, lines, cut: false };
}

function ellipsize(line: string, font: FontSpec, maxWidth: number, measure: MeasureText): string {
  let cps = [...line.trimEnd()];
  while (cps.length > 0 && measure(cps.join('').trimEnd() + ELLIPSIS, font) > maxWidth) cps = cps.slice(0, -1);
  return cps.join('').trimEnd() + ELLIPSIS;
}

function cutText(t: SizedText, keep: number, measure: MeasureText): SizedText {
  if (t.lines.length <= keep) return t;
  const lines = t.lines.slice(0, keep);
  const last = lines[lines.length - 1];
  lines[lines.length - 1] = { text: ellipsize(last.text, t.font, t.maxWidth, measure), start: last.start };
  return { ...t, lines, cut: true };
}

function segmentsOf(
  shown: string,
  line: RawLine,
  truncatedLine: boolean,
  ranges: TextBlockSpec['ranges'],
  x0: number,
  font: FontSpec,
  measure: MeasureText,
): LayoutSegment[] {
  const limit = truncatedLine ? shown.length - ELLIPSIS.length : shown.length;
  const parts: Array<{ text: string; keyword: number | null; accent: boolean }> = [];
  let pos = 0;
  for (const r of ranges) {
    const s = Math.max(r.start - line.start, 0);
    const e = Math.min(r.end - line.start, limit);
    if (e <= s || s >= limit || s < pos) continue;
    if (s > pos) parts.push({ text: shown.slice(pos, s), keyword: null, accent: false });
    parts.push({ text: shown.slice(s, e), keyword: r.keyword, accent: r.accent });
    pos = e;
  }
  if (pos < shown.length) parts.push({ text: shown.slice(pos), keyword: null, accent: false });
  const segments: LayoutSegment[] = [];
  let x = x0;
  for (const p of parts) {
    if (p.text === '') continue;
    const width = measure(p.text, font);
    segments.push({ text: p.text, x, width, keyword: p.keyword, accent: p.accent });
    x += width;
  }
  return segments;
}

// ----- Stack items ----------------------------------------------------------

interface Item {
  /** Text items take part in the text-to-text gap rule (Requirement 10.6). */
  textSize: number | null;
  height: number;
  /** Width needed in the zone, checked against the zone width. */
  width: number;
  /** Minimum gap above this item when it follows a decoration. */
  gapAfterDeco: number;
  place(top: number): LayoutElement[];
}

interface Build {
  items: Item[];
  texts: SizedText[];
  ok: boolean;
}

function lineBox(x: number, top: number, width: number, height: number): Rect {
  return { x, y: top, width, height };
}

function textItem(
  t: SizedText,
  zone: Rect,
  measure: MeasureText,
  column: { x: number } | null,
  color: string,
): Item {
  const width = Math.max(0, ...t.lines.map((l) => measure(l.text.trimEnd(), t.font)));
  return {
    textSize: t.size,
    height: t.lines.length * t.lineHeight,
    width,
    gapAfterDeco: 0,
    place(top) {
      return t.lines.map((raw, i) => {
        const shown = raw.text.trimEnd();
        const w = measure(shown, t.font);
        const x = t.spec.align === 'left' && column ? column.x : zone.x + (zone.width - w) / 2;
        const lineTop = top + i * t.lineHeight;
        const baseline = lineTop + t.lineHeight * BASELINE;
        const truncatedLine = t.cut && i === t.lines.length - 1;
        const line: LayoutLine = {
          text: raw.text,
          x,
          baseline,
          width: w,
          segments: segmentsOf(shown, raw, truncatedLine, t.spec.ranges, x, t.font, measure),
        };
        const el: TextElement = {
          id: `${t.spec.id}-${i}`,
          type: 'text',
          role: t.spec.role,
          font: t.font,
          fontCss: fontString(t.font.sizePx, t.font.weight, t.font.family),
          color,
          alpha: 1,
          align: t.spec.align,
          lineHeightPx: t.lineHeight,
          lines: [line],
          box: lineBox(x, lineTop, w, t.lineHeight),
        };
        return el;
      });
    },
  };
}

/** A one-glyph decoration drawn as text (quote mark, question mark). */
function glyphItem(
  id: string,
  role: 'mark' | 'qmark',
  glyph: string,
  size: number,
  boxHeight: number,
  baselineOffset: number,
  color: string,
  alpha: number,
  x: (w: number) => number,
  measure: MeasureText,
): Item {
  const font: FontSpec = { sizePx: Math.round(size), weight: 600, family: role === 'mark' ? 'serif' : 'sans' };
  const w = measure(glyph, font);
  return {
    textSize: null,
    height: boxHeight,
    width: w,
    gapAfterDeco: 0,
    place(top) {
      const left = x(w);
      const el: TextElement = {
        id,
        type: 'text',
        role,
        font,
        fontCss: fontString(font.sizePx, font.weight, font.family),
        color,
        alpha,
        align: 'center',
        lineHeightPx: boxHeight,
        lines: [
          {
            text: glyph,
            x: left,
            baseline: top + baselineOffset,
            width: w,
            segments: [{ text: glyph, x: left, width: w, keyword: null, accent: false }],
          },
        ],
        box: { x: left, y: top, width: w, height: boxHeight },
      };
      return [el];
    },
  };
}

// ----- Per-template builders ------------------------------------------------

interface Ctx {
  scene: Scene;
  ratio: AspectRatioId;
  zone: Rect;
  scale: number;
  measure: MeasureText;
}

function textSpec(
  id: string,
  role: TypeRole,
  text: string,
  color: string,
  opts: Partial<Pick<TextBlockSpec, 'align' | 'ranges' | 'droppable' | 'spec' | 'minSize'>> = {},
): TextBlockSpec {
  return {
    kind: 'text',
    id,
    role,
    spec: opts.spec ?? TYPE_SCALE[role],
    text,
    color,
    align: opts.align ?? 'center',
    ranges: opts.ranges ?? [],
    droppable: opts.droppable ?? false,
    minSize: opts.minSize,
  };
}

/** Smallest hero size that keeps the 2.5 ratio to the context at this scale (Requirement 8.6). */
function heroFloor(ratio: AspectRatioId, scale: number): number {
  return Math.ceil(HERO_CONTEXT_RATIO * sizeOf(TYPE_SCALE.context, ratio, scale));
}

function hasLatin(s: string): boolean {
  return /[A-Za-z]/.test(s);
}

function contextWorthy(s: string): boolean {
  return (s.match(/[\p{L}\p{Script=Han}]/gu) ?? []).length >= 2;
}

/** Ranges of the first occurrence of `needle` in `text`, drawn in the accent. */
function accentRange(text: string, needle: string): TextBlockSpec['ranges'] {
  if (needle === '') return [];
  const at = text.indexOf(needle);
  return at < 0 ? [] : [{ start: at, end: at + needle.length, keyword: null, accent: true }];
}

function buildBigNumber(v: Extract<SceneVariantInfo, { template: 'big-number' }>, c: Ctx, cutTo: Map<string, number> | null): Build {
  const { zone, scale, measure, ratio } = c;
  const palette = PALETTE['big-number'];
  const items: Item[] = [];
  const texts: SizedText[] = [];
  let ok = true;
  const heroSize = Math.max(sizeOf(TYPE_SCALE.hero, ratio, scale), heroFloor(ratio, scale));
  let dropContext = false;

  if (v.parts.number === '') {
    // No Number_Part: the value is a hero text line (Leading_Label or Chinese numeral).
    if (v.value.trim() !== '') {
      const spec = textSpec('value', 'hero', v.value, palette.accent, { minSize: heroFloor(ratio, scale) });
      let t = sizeText(spec, ratio, scale, zone, measure);
      if (t.lines.length > spec.spec.maxLines) ok = false;
      if (cutTo) t = cutText(t, cutTo.get('value') ?? spec.spec.maxLines, measure);
      texts.push(t);
      items.push(textItem(t, zone, measure, null, palette.accent));
    }
  } else {
    const hasArrow = v.direction !== 'none';
    const metrics = (size: number) => {
      const affix = Math.round(size * 0.55);
      const numberFont: FontSpec = { sizePx: size, weight: 800, family: 'sans' };
      const affixFont: FontSpec = { sizePx: affix, weight: 800, family: 'sans' };
      const digitWidth = Math.max(...'0123456789'.split('').map((d) => measure(d, numberFont)));
      const cellsW = [...v.parts.number].map((ch) => (/\d/.test(ch) ? digitWidth : measure(ch, numberFont)));
      const numW = cellsW.reduce((a, b) => a + b, 0);
      const prefixW = v.parts.prefix === '' ? 0 : measure(v.parts.prefix, affixFont);
      const suffixW = v.suffixText === '' ? 0 : measure(v.suffixText, affixFont);
      const lineW = prefixW + numW + suffixW;
      const arrowH = 0.4 * size;
      const arrowW = arrowH * 0.9;
      const arrowGap = 0.25 * size;
      const groupW = lineW + (hasArrow ? arrowW + arrowGap : 0);
      return { size, affix, numberFont, affixFont, digitWidth, cellsW, numW, prefixW, suffixW, lineW, arrowH, arrowW, arrowGap, groupW };
    };
    let m = metrics(heroSize);
    if (m.groupW > zone.width) {
      ok = false;
      // Truncating: shrink the value line below its floor until it fits the zone.
      while (cutTo && m.groupW > zone.width && m.size > 1) m = metrics(Math.max(1, Math.floor((m.size * zone.width) / m.groupW)));
      // A value shrunk below the hero floor stands alone (Requirements 8.6, 11.8).
      if (m.size < heroFloor(ratio, scale)) dropContext = true;
    }
    const { size, affix, numberFont, affixFont, digitWidth, cellsW, numW, prefixW, suffixW, lineW, arrowH, arrowW, arrowGap, groupW } = m;
    const groupX = zone.x + (zone.width - groupW) / 2;
    const valueX = groupX + (hasArrow ? arrowW + arrowGap : 0);
    items.push({
      textSize: size,
      height: size,
      width: groupW,
      gapAfterDeco: 0,
      place(top) {
        const baseline = top + size * BASELINE;
        const els: LayoutElement[] = [];
        if (hasArrow) {
          const cx = groupX + arrowW / 2;
          const cy = baseline - 0.36 * size;
          const up = v.direction === 'up';
          const points: ArrowElement['points'] = up
            ? [[cx, cy - arrowH / 2], [cx + arrowW / 2, cy + arrowH / 2], [cx - arrowW / 2, cy + arrowH / 2]]
            : [[cx, cy + arrowH / 2], [cx - arrowW / 2, cy - arrowH / 2], [cx + arrowW / 2, cy - arrowH / 2]];
          els.push({
            id: 'arrow',
            type: 'arrow',
            points,
            color: up ? PALETTE.rise : PALETTE.fall,
            direction: up ? 'up' : 'down',
            box: { x: cx - arrowW / 2, y: cy - arrowH / 2, width: arrowW, height: arrowH },
          });
        }
        const numberLeft = valueX + prefixW;
        let x = numberLeft;
        const cells = [...v.parts.number].map((char, i) => {
          const cell = { char, x, w: cellsW[i] };
          x += cellsW[i];
          return cell;
        });
        els.push({
          id: 'value',
          type: 'value',
          numberPart: v.parts.number,
          numberFont,
          numberFontCss: fontString(size, 800, 'sans'),
          affixFont,
          affixFontCss: fontString(affix, 800, 'sans'),
          prefix: { text: v.parts.prefix, x: valueX, width: prefixW },
          suffix: { text: v.suffixText, x: numberLeft + numW, width: suffixW },
          cells,
          digitWidth,
          numberRight: numberLeft + numW,
          baseline,
          color: palette.accent,
          box: { x: valueX, y: top, width: lineW, height: size },
        });
        return els;
      },
    });

    // Bars below the value (Requirement 1.8 to 1.10).
    const n = Number(v.parts.number.replace(/[,，]/g, ''));
    const thick = 10 * scale;
    const barGap = 0.14 * size;
    const bar = (id: string, top: number, h: number, fill: number, track: string | null, mode: BarElement['mode']): BarElement => ({
      id,
      type: 'bar',
      rect: { x: valueX, y: top, width: lineW, height: h },
      radius: h / 2,
      color: palette.accent,
      trackColor: track,
      fill,
      mode,
      box: { x: valueX, y: top, width: lineW, height: h },
    });
    if (v.variant === 'percent' && n >= 0 && n <= 100) {
      items.push(decoItem(thick, lineW, barGap, (top) => [bar('bar', top, thick, n / 100, PALETTE.track, 'count')]));
    } else if (v.variant === 'multiplier' && n > 1 && n <= 20) {
      const gap = 12 * scale;
      items.push(
        decoItem(thick * 2 + gap, lineW, barGap, (top) => [
          bar('bar-0', top, thick, Math.max(0.04, 1 / n), null, 'draw'),
          bar('bar-1', top + thick + gap, thick, 1, null, 'draw'),
        ]),
      );
    } else {
      const h = 6 * scale;
      items.push(decoItem(h, lineW, barGap, (top) => [bar('bar', top, h, 1, null, 'draw')]));
    }
  }

  const contextSpec = textSpec('context', 'context', c.scene.text, PALETTE.muted, {
    ranges: accentRange(c.scene.text, v.value),
    droppable: false,
  });
  let ctxText = sizeText(contextSpec, ratio, scale, zone, measure);
  if (ctxText.lines.length > contextSpec.spec.maxLines) ok = false;
  if (cutTo) ctxText = cutText(ctxText, cutTo.get('context') ?? contextSpec.spec.maxLines, measure);
  if (ctxText.lines.length > 0 && !dropContext) {
    texts.push(ctxText);
    const item = textItem(ctxText, zone, measure, null, PALETTE.muted);
    item.gapAfterDeco = 0.5 * ctxText.size;
    items.push(item);
  }
  return { items, texts, ok };
}

function decoItem(height: number, width: number, gapAbove: number, place: (top: number) => LayoutElement[]): Item {
  return { textSize: null, height, width, gapAfterDeco: gapAbove, place };
}

const QUOTE_MARKS: Readonly<Record<string, string>> = { curly: '“', corner: '「', 'double-corner': '『' };

function buildQuote(v: Extract<SceneVariantInfo, { template: 'quote' }>, c: Ctx, cutTo: Map<string, number> | null): Build {
  const { zone, scale, measure, ratio } = c;
  const palette = PALETTE.quote;
  const long = v.variant === 'long';
  const quoteType = long ? LONG_QUOTE_TYPE : TYPE_SCALE.quote;
  const align = long ? 'left' : 'center';
  const items: Item[] = [];
  const texts: SizedText[] = [];
  let ok = true;

  const blocks: TextBlockSpec[] = [textSpec('quote', 'quote', v.quote, PALETTE.ink, { spec: quoteType, align })];
  if (v.speaker !== null) {
    const attr = `${hasLatin(v.speaker) ? '— ' : '—— '}${v.speaker}`;
    blocks.push(textSpec('attribution', 'attribution', attr, PALETTE.muted, { align }));
  }
  if (contextWorthy(v.context)) blocks.push(textSpec('context', 'context', v.context, PALETTE.muted, { align, droppable: true }));

  const sized = blocks
    .filter((b) => !(cutTo && b.droppable && cutTo.get(b.id) === 0))
    .map((b) => {
      let t = sizeText(b, ratio, scale, zone, measure);
      if (t.lines.length > b.spec.maxLines) ok = false;
      if (cutTo) t = cutText(t, cutTo.get(b.id) ?? b.spec.maxLines, measure);
      return t;
    })
    .filter((t) => t.lines.length > 0);
  texts.push(...sized);

  const quoteText = sized.find((t) => t.spec.id === 'quote');
  const quoteSize = quoteText?.size ?? sizeOf(quoteType, ratio, scale);
  const ruleW = 4 * scale;
  const ruleGap = 0.5 * quoteSize;
  const colW = Math.max(0, ...sized.map((t) => Math.max(0, ...t.lines.map((l) => measure(l.text.trimEnd(), t.font)))));
  const groupW = long ? ruleGap + ruleW + colW : colW;
  if (groupW > zone.width) ok = false;
  const column = { x: zone.x + (zone.width - groupW) / 2 + (long ? ruleGap + ruleW : 0) };
  const ruleX = column.x - ruleGap - ruleW;

  // Opening mark (Requirement 3.11, 3.12).
  const glyph = QUOTE_MARKS[v.style];
  const markSize = (long ? 1.4 : 2.4) * quoteSize;
  const curly = v.style === 'curly';
  const markBox = (curly ? 0.42 : 0.9) * markSize;
  const markBaseline = (curly ? 0.74 : 0.88) * markSize;
  items.push(
    glyphItem('mark', 'mark', glyph, markSize, markBox, markBaseline, palette.accent, 1, (w) => (long ? ruleX : zone.x + (zone.width - w) / 2), measure),
  );

  sized.forEach((t) => {
    const item = textItem(t, zone, measure, long ? column : null, t.spec.color);
    if (t.spec.id === 'quote') {
      item.gapAfterDeco = 0.3 * quoteSize;
      if (long) {
        const place = item.place;
        item.place = (top) => {
          const els = place(top);
          const rule: RuleElement = {
            id: 'rule',
            type: 'rule',
            rect: { x: ruleX, y: top, width: ruleW, height: item.height },
            color: palette.accent,
            box: { x: ruleX, y: top, width: ruleW, height: item.height },
          };
          return [rule, ...els];
        };
      }
    }
    items.push(item);
  });
  return { items, texts, ok };
}

function buildTimeline(v: Extract<SceneVariantInfo, { template: 'timeline' }>, c: Ctx, cutTo: Map<string, number> | null): Build {
  const { zone, scale, measure, ratio } = c;
  const palette = PALETTE.timeline;
  const items: Item[] = [];
  const texts: SizedText[] = [];
  let ok = true;

  const trackW = 0.7 * zone.width;
  const trackX = zone.x + (zone.width - trackW) / 2;
  const thick = 3 * scale;
  const haloR = 20 * scale;
  const markerR = 9 * scale;
  const tickH = 14 * scale;
  const sequence = v.variant === 'sequence';
  items.push(
    decoItem(2 * haloR, trackW, 0, (top) => {
      const cy = top + haloR;
      const els: LayoutElement[] = [
        {
          id: 'track',
          type: 'track',
          rect: { x: trackX, y: cy - thick / 2, width: trackW, height: thick },
          color: PALETTE.track,
          ticks: sequence ? [] : [0, 0.25, 0.5, 0.75, 1].map((f) => trackX + f * trackW),
          tickHeight: tickH,
          tickWidth: thick,
          box: { x: trackX, y: cy - tickH / 2, width: trackW, height: tickH },
        },
      ];
      let markerX = trackX + trackW / 2;
      if (sequence) {
        const xs = [0, 0.5, 1].map((f) => trackX + f * trackW);
        const step = v.step ?? 2;
        const r = 7 * scale;
        els.push({
          id: 'nodes',
          type: 'nodes',
          cx: xs,
          cy,
          r,
          kinds: xs.map((_, i) => (i + 1 <= step ? 'filled' : 'outline')),
          color: palette.accent,
          outlineColor: PALETTE.track,
          strokeWidth: 2 * scale,
          box: { x: trackX - r, y: cy - r, width: trackW + 2 * r, height: 2 * r },
        });
        markerX = xs[step - 1];
      }
      els.push({
        id: 'marker',
        type: 'marker',
        cx: markerX,
        cy,
        r: markerR,
        haloR,
        color: palette.accent,
        box: { x: markerX - haloR, y: cy - haloR, width: 2 * haloR, height: 2 * haloR },
      });
      return els;
    }),
  );

  const blocks: TextBlockSpec[] = [];
  if (v.dateParts) blocks.push(textSpec('kicker', 'kicker', v.dateParts.year, PALETTE.muted));
  const hero = v.dateParts ? v.dateParts.day : v.label;
  if (hero.trim() !== '') blocks.push(textSpec('label', 'hero', hero, palette.accent, { minSize: heroFloor(ratio, scale) }));
  blocks.push(textSpec('context', 'context', c.scene.text, PALETTE.muted));

  for (const b of blocks) {
    let t = sizeText(b, ratio, scale, zone, measure);
    if (t.lines.length > b.spec.maxLines) ok = false;
    if (cutTo) t = cutText(t, cutTo.get(b.id) ?? b.spec.maxLines, measure);
    if (t.lines.length === 0) continue;
    texts.push(t);
    const item = textItem(t, zone, measure, null, b.color);
    item.gapAfterDeco = Math.max(24 * scale, 0.25 * t.size);
    items.push(item);
  }
  return { items, texts, ok };
}

function buildKeyword(v: Extract<SceneVariantInfo, { template: 'keyword-highlight' }>, c: Ctx, cutTo: Map<string, number> | null): Build {
  const { zone, scale, measure, ratio } = c;
  const palette = PALETTE['keyword-highlight'];
  const items: Item[] = [];
  const texts: SizedText[] = [];
  let ok = true;

  const index = new Map(v.keywords.map((k, i) => [k, i]));
  const ranges = highlightRanges(c.scene.text, v.keywords).map(([start, end]) => ({
    start,
    end,
    keyword: index.get(c.scene.text.slice(start, end)) ?? null,
    accent: false,
  }));
  const spec = textSpec('statement', 'statement', c.scene.text, PALETTE.ink, { ranges });
  let t = sizeText(spec, ratio, scale, zone, measure);
  if (t.lines.length > spec.spec.maxLines) ok = false;
  if (cutTo) t = cutText(t, cutTo.get('statement') ?? spec.spec.maxLines, measure);

  if (v.variant === 'question') {
    const trimmed = c.scene.text.replace(/[”"’'」』)）\]】》〉\s]+$/u, '');
    const glyph = trimmed.endsWith('?') ? '?' : '？';
    const q = 2 * t.size;
    items.push(glyphItem('qmark', 'qmark', glyph, q, 0.76 * q, 0.74 * q, palette.accent, 0.3, (w) => zone.x + (zone.width - w) / 2, measure));
  }
  if (t.lines.length > 0) {
    texts.push(t);
    const item = textItem(t, zone, measure, null, PALETTE.ink);
    item.gapAfterDeco = Math.max(24, 0.3 * t.size);
    const place = item.place;
    item.place = (top) => {
      const lines = place(top) as TextElement[];
      const emphasis: EmphasisElement[] = v.keywords.map((_, k) => {
        const primary = k === 0;
        const rects: Rect[] = [];
        const redraw: EmphasisElement['redraw'] = [];
        const parent: string[] = [];
        for (const el of lines) {
          const line = el.lines[0];
          for (const seg of line.segments) {
            if (seg.keyword !== k) continue;
            if (!parent.includes(el.id)) parent.push(el.id);
            const s = t.size;
            if (primary) {
              rects.push({ x: seg.x - 0.15 * s, y: line.baseline - 0.86 * s, width: seg.width + 0.3 * s, height: 1.08 * s });
            } else {
              rects.push({ x: seg.x, y: line.baseline + 0.12 * s, width: seg.width, height: 4 * scale });
              redraw.push({ text: seg.text, x: seg.x, baseline: line.baseline });
            }
          }
        }
        const box = rects.length === 0
          ? { x: zone.x + zone.width / 2, y: top, width: 0, height: 0 }
          : unionRects(rects);
        return {
          id: `emphasis-${k}`,
          type: 'emphasis',
          keyword: k,
          kind: primary ? 'sweep' : 'underline',
          rects,
          radius: primary ? 0.2 * t.size : 0,
          color: primary ? palette.soft : palette.accent,
          redraw,
          fontCss: fontString(t.font.sizePx, t.font.weight, t.font.family),
          parent,
          box,
        };
      });
      return [...lines, ...emphasis.filter((e) => e.rects.length > 0)];
    };
    items.push(item);
  }
  return { items, texts, ok };
}

function unionRects(rects: readonly Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.width));
  const y1 = Math.max(...rects.map((r) => r.y + r.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

function build(variant: SceneVariantInfo, c: Ctx, cutTo: Map<string, number> | null): Build {
  switch (variant.template) {
    case 'big-number':
      return buildBigNumber(variant, c, cutTo);
    case 'quote':
      return buildQuote(variant, c, cutTo);
    case 'timeline':
      return buildTimeline(variant, c, cutTo);
    default:
      return buildKeyword(variant, c, cutTo);
  }
}

/** Gap between two text items (Requirement 10.6). */
export function textGap(a: number, b: number): number {
  return Math.max(24, 0.45 * Math.max(a, b));
}

/** Tops of the items, relative to the stack top, and the stack height. */
function stackTops(items: readonly Item[]): { tops: number[]; height: number } {
  const tops: number[] = [];
  let y = 0;
  let lastText: { bottom: number; size: number } | null = null;
  let prev: Item | null = null;
  for (const item of items) {
    if (prev !== null) {
      let gap = prev.textSize !== null && item.textSize !== null ? textGap(prev.textSize, item.textSize) : item.gapAfterDeco;
      if (prev.textSize === null && item.textSize === null) gap = item.gapAfterDeco;
      y += gap;
      if (item.textSize !== null && lastText !== null) {
        y = Math.max(y, lastText.bottom + textGap(lastText.size, item.textSize));
      }
    }
    tops.push(y);
    y += item.height;
    if (item.textSize !== null) lastText = { bottom: y, size: item.textSize };
    prev = item;
  }
  return { tops, height: y };
}

function fits(b: Build, zone: Rect): boolean {
  if (!b.ok) return false;
  const { height } = stackTops(b.items);
  return height <= zone.height && b.items.every((i) => i.width <= zone.width);
}

function place(b: Build, zone: Rect): { elements: LayoutElement[]; stack: Rect } {
  const { tops, height } = stackTops(b.items);
  const centred = zone.y + (zone.height - height) / 2 - OPTICAL_SHIFT * zone.height;
  const top = Math.min(Math.max(centred, zone.y), zone.y + Math.max(0, zone.height - height));
  const elements = b.items.flatMap((item, i) => item.place(top + tops[i]));
  const stack = elements.length === 0
    ? { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2, width: 0, height: 0 }
    : unionRects(elements.map((e) => e.box));
  return { elements, stack };
}

/**
 * Lays out a Scene for its variant and Aspect_Ratio: the largest scale in
 * FIT_SCALES at which every block fits its Max_Lines and the stack fits the
 * Content_Zone; otherwise scale 0.4 with blocks cut to their Max_Lines, the
 * droppable context removed if needed, and `truncated` set. Pure given `measure`.
 */
export function layoutScene(scene: Scene, variant: SceneVariantInfo, ratio: AspectRatioId, measure: MeasureText): SceneLayout {
  const spec = getAspectRatio(ratio);
  const zone = contentZone(ratio);
  const base = { ratio, width: spec.width, height: spec.height, zone };
  for (const scale of FIT_SCALES) {
    const b = build(variant, { scene, ratio, zone, scale, measure }, null);
    if (fits(b, zone)) return { ...base, scale, truncated: false, ...place(b, zone) };
  }
  // Truncate at 0.4: cut to Max_Lines, then drop droppable blocks, then cut further.
  const c: Ctx = { scene, ratio, zone, scale: MIN_SCALE, measure };
  const cutTo = new Map<string, number>();
  let b = build(variant, c, cutTo);
  const droppable = ['context'];
  for (const id of droppable) {
    if (stackTops(b.items).height <= zone.height) break;
    if (variant.template === 'quote') {
      cutTo.set(id, 0);
      b = build(variant, c, cutTo);
    }
  }
  // Shrink the longest text blocks one line at a time until the stack fits.
  let guard = 0;
  while (stackTops(b.items).height > zone.height && guard < 64) {
    guard += 1;
    const longest = b.texts.reduce<SizedText | null>((acc, t) => (acc === null || t.lines.length * t.lineHeight > acc.lines.length * acc.lineHeight ? t : acc), null);
    if (longest === null || longest.lines.length <= 1) break;
    cutTo.set(longest.spec.id, longest.lines.length - 1);
    b = build(variant, c, cutTo);
  }
  return { ...base, scale: MIN_SCALE, truncated: true, ...place(b, zone) };
}

/**
 * Cells of the Number_Part string shown during the Count_Up, right-aligned to
 * `numberRight`: digits take the digit cell width, separators and the decimal
 * point keep their final widths (Requirement 14.6).
 */
export function shownCells(el: ValueElement, shown: string): ValueCell[] {
  const chars = [...shown];
  const cells: ValueCell[] = new Array(chars.length);
  let right = el.numberRight;
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const ch = chars[i];
    const w = /\d/.test(ch) ? el.digitWidth : (el.cells.find((c) => c.char === ch)?.w ?? el.digitWidth);
    right -= w;
    cells[i] = { char: ch, x: right, w };
  }
  return cells;
}
