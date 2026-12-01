// Feature: scenebeat-install-showcase, Property 103: Composition checker model
// For any layout (Form_Factor, brand and text rectangles, headline and subline
// font sizes and colours, backdrop colour, and 1 to 4 slots with generated
// boxes, scales in (0, 4], and anchors) and any list of capture sizes (device
// pixels and device pixel ratio 2, with a list length equal to or different
// from the slot count), the set of `(rule, subject)` pairs returned by
// `checkComposition` equals that of a reference implementation of the
// composition rule table, so that the result is empty exactly when every
// margin, font size, contrast, slot count, slot bounds, slot fill, scale,
// overlap, and area rule holds.
// **Validates: Requirements 3.2, 3.3, 3.5, 3.6, 3.7**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { checkComposition, type CaptureSize } from '../../scripts/screenshots/composition.ts';
import type { CompositionLayout, Rect } from '../../scripts/screenshots/layouts.ts';
import { compositionCaseArb } from './arbitraries.ts';

// ----- Reference model of the composition rule table (design.md, Data Models) -----

const SIZE = { wide: { W: 1280, H: 720 }, narrow: { W: 750, H: 1334 } } as const;
const MIN_FONT = { wide: { headline: 48, subline: 24 }, narrow: { headline: 64, subline: 32 } } as const;

/** WCAG 2.x relative luminance of `#rgb` or `#rrggbb`. */
function luminance(hex: string): number {
  let d = hex.slice(1);
  if (d.length === 3) d = d[0] + d[0] + d[1] + d[1] + d[2] + d[2];
  const lin = (i: number): number => {
    const c = parseInt(d.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The box lies inside `[inset, W - inset] x [inset, H - inset]`. */
function within(r: Rect, W: number, H: number, inset: number): boolean {
  return r.x >= inset && r.y >= inset && r.x + r.width <= W - inset && r.y + r.height <= H - inset;
}

/** Length of the overlap of `[a0, a0 + aw]` and `[b0, b0 + bw]` (0 when either is empty). */
function overlapLength(a0: number, aw: number, b0: number, bw: number): number {
  if (aw <= 0 || bw <= 0) return 0;
  return Math.max(0, Math.min(a0 + aw, b0 + bw) - Math.max(a0, b0));
}

function overlapArea(a: Rect, b: Rect): number {
  return overlapLength(a.x, a.width, b.x, b.width) * overlapLength(a.y, a.height, b.y, b.height);
}

function referencePairs(layout: CompositionLayout, captures: readonly CaptureSize[]): string[] {
  const out: string[] = [];
  const { W, H } = SIZE[layout.form];

  // margin (3.5)
  if (!within(layout.brand, W, H, layout.margin)) out.push('margin|brand');
  if (!within(layout.text, W, H, layout.margin)) out.push('margin|text');

  // font-size (3.2)
  if (!(layout.headline.fontPx >= MIN_FONT[layout.form].headline)) out.push('font-size|headline');
  if (!(layout.subline.fontPx >= MIN_FONT[layout.form].subline)) out.push('font-size|subline');

  // contrast (3.3)
  if (!(contrast(layout.headline.color, layout.textBackdrop) >= 4.5)) out.push('contrast|headline');
  if (!(contrast(layout.subline.color, layout.textBackdrop) >= 4.5)) out.push('contrast|subline');

  // slot-count
  if (captures.length !== layout.slots.length) out.push('slot-count|layout');

  layout.slots.forEach((slot, i) => {
    // slot-bounds (3.6)
    const b = slot.box;
    if (!(b.width > 0 && b.height > 0 && within(b, W, H, 0))) out.push(`slot-bounds|slot ${i}`);
  });

  // slot-fill and scale (3.7): slot i shows capture i; slots without a capture are skipped.
  layout.slots.forEach((slot, i) => {
    if (i >= captures.length) return;
    const c = captures[i];
    const fills = slot.box.width <= (c.width / c.dpr) * slot.scale && slot.box.height <= (c.height / c.dpr) * slot.scale;
    if (!fills) out.push(`slot-fill|slot ${i}`);
  });
  layout.slots.forEach((slot, i) => {
    if (i >= captures.length) return;
    const downscale = captures[i].dpr / slot.scale;
    if (!(Number.isFinite(slot.scale) && downscale >= 1 && downscale <= 2)) out.push(`scale|slot ${i}`);
  });

  // overlap (3.6): one problem per intersecting pair, the later box is the subject.
  const boxes: [string, Rect][] = [
    ['brand', layout.brand],
    ['text', layout.text],
    ...layout.slots.map((s, i): [string, Rect] => [`slot ${i}`, s.box]),
  ];
  boxes.forEach(([later, b], j) => {
    for (let i = 0; i < j; i++) {
      if (overlapArea(boxes[i][1], b) > 0) out.push(`overlap|${later}`);
    }
  });

  // area (3.6)
  const covered = layout.slots.reduce((sum, s) => sum + s.box.width * s.box.height, 0);
  if (!(covered >= 0.45 * W * H)) out.push('area|layout');

  return out.sort();
}

describe('Property 103: Composition checker model', () => {
  it('checkComposition reports exactly the (rule, subject) pairs of the reference rule table', () => {
    fc.assert(
      fc.property(compositionCaseArb, ({ layout, captures }) => {
        const problems = checkComposition(layout, captures);
        const actual = problems.map((p) => `${p.rule}|${p.subject}`).sort();
        const expected = referencePairs(layout, captures);
        expect(actual).toEqual(expected);
        expect(problems.length === 0).toBe(expected.length === 0);
        expect(checkComposition(layout, captures)).toEqual(problems);
      }),
      { numRuns: 100 },
    );
  });
});
