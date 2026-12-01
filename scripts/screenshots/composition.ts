// Composition of the Showcase_Templates. `checkComposition` applies the geometry rules of
// Requirement 3 (margins, font sizes, contrast, capture slots, scale, overlap, capture
// area) to one layout and the device-pixel sizes of its App_Captures; `placeImage` and
// `buildShowcaseHtml` fill a template's `<!--showcase-->` marker with the brand, text,
// and capture boxes; `checkTextFit` judges the text measured in the rendered page.
// Pure: no I/O, no clock.

import { contrastRatio } from '../../src/core/contrast.ts';
import { FORM_FACTOR_SIZE, type FormFactor, type ShowcaseEntry } from '../../src/pwa/showcase.ts';
import {
  MIN_CAPTURE_AREA,
  MIN_FONT,
  type CaptureSlot,
  type CompositionLayout,
  type Rect,
  type TextStyle,
} from './layouts.ts';

/** Device pixels of a captured PNG and the device pixel ratio it was taken at. */
export interface CaptureSize {
  width: number;
  height: number;
  dpr: number;
}

export type CompositionRule =
  | 'margin'
  | 'font-size'
  | 'contrast'
  | 'slot-count'
  | 'slot-bounds'
  | 'slot-fill'
  | 'scale'
  | 'overlap'
  | 'area';

export interface CompositionProblem {
  rule: CompositionRule;
  /** `brand`, `text`, `headline`, `subline`, `slot <i>`, or `layout`. */
  subject: string;
  message: string;
}

const MIN_CONTRAST = 4.5;

function insideInset(r: Rect, width: number, height: number, inset: number): boolean {
  return r.x >= inset && r.y >= inset && r.x + r.width <= width - inset && r.y + r.height <= height - inset;
}

function intersects(a: Rect, b: Rect): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0;
}

function describe(r: Rect): string {
  return `${r.x}, ${r.y}, ${r.width}x${r.height}`;
}

/**
 * Checks criteria 3.2, 3.3, 3.5, 3.6, and 3.7 for one layout and its captures (slot i
 * shows capture i). Problems follow the rule table order. `slot-fill` and `scale` are
 * checked for the slots that have a capture; a slot without one is reported by
 * `slot-count` only.
 */
export function checkComposition(
  layout: CompositionLayout,
  captures: readonly CaptureSize[],
): CompositionProblem[] {
  const problems: CompositionProblem[] = [];
  const add = (rule: CompositionRule, subject: string, message: string): void => {
    problems.push({ rule, subject, message });
  };
  const { width: W, height: H } = FORM_FACTOR_SIZE[layout.form];

  // margin
  for (const [subject, box] of [
    ['brand', layout.brand],
    ['text', layout.text],
  ] as const) {
    if (!insideInset(box, W, H, layout.margin)) {
      add('margin', subject, `${subject} box (${describe(box)}) is closer than ${layout.margin} px to the ${W}x${H} image edge`);
    }
  }

  // font-size
  const min = MIN_FONT[layout.form];
  for (const [subject, textStyle, minPx] of [
    ['headline', layout.headline, min.headline],
    ['subline', layout.subline, min.subline],
  ] as const) {
    if (!(textStyle.fontPx >= minPx)) {
      add('font-size', subject, `${subject} font ${textStyle.fontPx} px is below ${minPx} px`);
    }
  }

  // contrast
  for (const [subject, textStyle] of [
    ['headline', layout.headline],
    ['subline', layout.subline],
  ] as const) {
    const ratio = contrastRatio(textStyle.color, layout.textBackdrop);
    if (!(ratio >= MIN_CONTRAST)) {
      add(
        'contrast',
        subject,
        `${subject} ${textStyle.color} on ${layout.textBackdrop} has contrast ${ratio.toFixed(2)}:1, below ${MIN_CONTRAST}:1`,
      );
    }
  }

  // slot-count
  if (captures.length !== layout.slots.length) {
    add('slot-count', 'layout', `${layout.slots.length} slots but ${captures.length} captures`);
  }

  // slot-bounds
  layout.slots.forEach((slot, i) => {
    const b = slot.box;
    if (!(b.width > 0 && b.height > 0) || !insideInset(b, W, H, 0)) {
      add('slot-bounds', `slot ${i}`, `slot box (${describe(b)}) is empty or outside the ${W}x${H} image`);
    }
  });

  // slot-fill
  layout.slots.forEach((slot, i) => {
    const c = captures[i];
    if (c === undefined) return;
    const shownW = (c.width / c.dpr) * slot.scale;
    const shownH = (c.height / c.dpr) * slot.scale;
    if (!(slot.box.width <= shownW && slot.box.height <= shownH)) {
      add(
        'slot-fill',
        `slot ${i}`,
        `capture ${c.width}x${c.height} at dpr ${c.dpr} and scale ${slot.scale} shows ${shownW.toFixed(1)}x${shownH.toFixed(1)}, smaller than the ${slot.box.width}x${slot.box.height} box`,
      );
    }
  });

  // scale
  layout.slots.forEach((slot, i) => {
    const c = captures[i];
    if (c === undefined) return;
    const k = slot.scale;
    const factor = c.dpr / k;
    if (!Number.isFinite(k) || !(factor >= 1 && factor <= 2)) {
      add('scale', `slot ${i}`, `scale ${k} at dpr ${c.dpr} gives a downscale of ${factor}, outside [1, 2]`);
    }
  });

  // overlap
  const boxes: [string, Rect][] = [
    ['brand', layout.brand],
    ['text', layout.text],
    ...layout.slots.map((slot, i): [string, Rect] => [`slot ${i}`, slot.box]),
  ];
  for (let j = 1; j < boxes.length; j++) {
    for (let i = 0; i < j; i++) {
      const [nameA, a] = boxes[i];
      const [nameB, b] = boxes[j];
      if (intersects(a, b)) add('overlap', nameB, `${nameB} overlaps ${nameA}`);
    }
  }

  // area
  const area = layout.slots.reduce((sum, slot) => sum + slot.box.width * slot.box.height, 0);
  if (!(area >= MIN_CAPTURE_AREA * W * H)) {
    add(
      'area',
      'layout',
      `capture slots cover ${((area / (W * H)) * 100).toFixed(1)}% of the image, below ${MIN_CAPTURE_AREA * 100}%`,
    );
  }

  return problems;
}

// ---------------------------------------------------------------------------
// Composition builder

/**
 * Displayed size of a capture inside its slot box, in output px (`device px / dpr × k`),
 * and its offset from the box's top-left corner by the slot anchor. Offsets ≤ 0 crop
 * the capture (it is larger than the box when `slot-fill` holds).
 */
export function placeImage(
  slot: CaptureSlot,
  capture: CaptureSize,
): { width: number; height: number; left: number; top: number } {
  const width = (capture.width / capture.dpr) * slot.scale;
  const height = (capture.height / capture.dpr) * slot.scale;
  const spareX = slot.box.width - width;
  const spareY = slot.box.height - height;
  const left = slot.anchor.x === 'left' ? 0 : slot.anchor.x === 'center' ? spareX / 2 : spareX;
  const top = slot.anchor.y === 'top' ? 0 : slot.anchor.y === 'center' ? spareY / 2 : spareY;
  return { width, height, left, top };
}

export interface CompositionInput {
  entry: ShowcaseEntry;
  layout: CompositionLayout;
  /** One capture per slot, in slot order: the PNG bytes and their device-pixel size. */
  captures: readonly { size: CaptureSize; png: Uint8Array }[];
}

export const SHOWCASE_MARKER = '<!--showcase-->';

const PLAY_MARK =
  '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">' +
  '<rect width="32" height="32" rx="9" fill="#ff8a3d"/>' +
  '<path d="M12 9.5v13l10-6.5z" fill="#1a0f06"/></svg>';

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

/** A CSS pixel length with at most three decimals, so equal inputs give equal text. */
function px(n: number): string {
  const v = Number(n.toFixed(3));
  return `${Object.is(v, -0) ? 0 : v}px`;
}

function boxStyle(r: Rect): string {
  return `left:${px(r.x)};top:${px(r.y)};width:${px(r.width)};height:${px(r.height)}`;
}

function textStyle(s: TextStyle): string {
  return `font-size:${px(s.fontPx)};line-height:${s.lineHeight};color:${s.color}`;
}

function base64(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}

/** Image edges a slot box touches or crosses; its frame keeps those corners square. */
function bleedEdges(box: Rect, width: number, height: number): string[] {
  const edges: string[] = [];
  if (box.y <= 0) edges.push('top');
  if (box.x + box.width >= width) edges.push('right');
  if (box.y + box.height >= height) edges.push('bottom');
  if (box.x <= 0) edges.push('left');
  return edges;
}

/**
 * Replaces the single `<!--showcase-->` marker of a Showcase_Template with the brand box
 * (play-mark and "SceneBeat"), the text box (Headline and Subline, escaped), and one
 * `.capture` box per slot holding its capture as a `data:image/png;base64,` image placed
 * by `placeImage`. Throws when the template has no marker or more than one, or when the
 * capture count differs from the slot count. Deterministic.
 */
export function buildShowcaseHtml(template: string, input: CompositionInput): string {
  const parts = template.split(SHOWCASE_MARKER);
  if (parts.length !== 2) {
    throw new Error(`Showcase_Template must contain exactly one ${SHOWCASE_MARKER} marker, found ${parts.length - 1}`);
  }
  const { entry, layout, captures } = input;
  if (captures.length !== layout.slots.length) {
    throw new Error(`${entry.id}: ${layout.slots.length} slots but ${captures.length} captures`);
  }
  const { width: W, height: H } = FORM_FACTOR_SIZE[layout.form];

  const lines: string[] = [];
  lines.push(
    `<main class="showcase" data-layout="${escapeHtml(entry.layout)}" data-entry="${escapeHtml(entry.id)}">`,
    `<div class="brand" style="${boxStyle(layout.brand)}">${PLAY_MARK}<span>SceneBeat</span></div>`,
    `<div class="text" style="${boxStyle(layout.text)}">` +
      `<h1 class="headline" style="${textStyle(layout.headline)}">${escapeHtml(entry.headline)}</h1>` +
      `<p class="subline" style="${textStyle(layout.subline)}">${escapeHtml(entry.subline)}</p>` +
      '</div>',
  );
  layout.slots.forEach((slot, i) => {
    const capture = captures[i];
    const place = placeImage(slot, capture.size);
    const edges = bleedEdges(slot.box, W, H);
    const bleed = edges.length > 0 ? ` data-bleed="${edges.join(' ')}"` : '';
    lines.push(
      `<div class="capture" data-slot="${i}" data-frame="${slot.frame}"${bleed} style="${boxStyle(slot.box)}">` +
        `<img alt="" src="data:image/png;base64,${base64(capture.png)}" ` +
        `width="${capture.size.width}" height="${capture.size.height}" ` +
        `style="left:${px(place.left)};top:${px(place.top)};width:${px(place.width)};height:${px(place.height)}">` +
        '</div>',
    );
  });
  lines.push('</main>');
  return parts[0] + lines.join('\n') + parts[1];
}

// ---------------------------------------------------------------------------
// Text fit

/** What TEXT_MEASURE_SOURCE reads from the rendered page for `.headline` and `.subline`. */
export interface TextMeasure {
  role: 'headline' | 'subline';
  /** Computed font size in output px. */
  fontPx: number;
  /** Distinct line boxes of the element's text. */
  lines: number;
  /** The `.text` box scrolls (its content is larger than the box by more than 0.5 px). */
  overflows: boolean;
}

export const MAX_TEXT_LINES = 2;

/** Problems for a Headline or Subline on more than 2 lines, overflowing its box, or below MIN_FONT. */
export function checkTextFit(form: FormFactor, measures: readonly TextMeasure[]): string[] {
  const problems: string[] = [];
  for (const m of measures) {
    if (m.lines > MAX_TEXT_LINES) {
      problems.push(`${m.role} wraps to ${m.lines} lines, more than ${MAX_TEXT_LINES}`);
    }
    if (m.overflows) {
      problems.push(`${m.role} overflows the text box`);
    }
    const min = MIN_FONT[form][m.role];
    if (!(m.fontPx >= min)) {
      problems.push(`${m.role} font ${m.fontPx} px is below ${min} px`);
    }
  }
  return problems;
}
