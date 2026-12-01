// Unit tests for the Showcase_Template composition (scripts/screenshots/composition.ts)
// and its layouts (scripts/screenshots/layouts.ts).
// Requirements 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 5.11, 5.14.

import { describe, expect, it } from 'vitest';
import {
  buildShowcaseHtml,
  checkComposition,
  checkTextFit,
  placeImage,
  SHOWCASE_MARKER,
  type CaptureSize,
  type CompositionInput,
  type CompositionRule,
} from '../scripts/screenshots/composition.ts';
import { LAYOUTS, layoutFor, type CaptureSlot, type CompositionLayout } from '../scripts/screenshots/layouts.ts';
import { SHOWCASE, type CaptureTarget, type ShowcaseEntry, type ShowcaseLayoutId } from '../src/pwa/showcase.ts';

const WIDE_FRAME: CaptureSize = { width: 2560, height: 1600, dpr: 2 };
const NARROW_FRAME: CaptureSize = { width: 780, height: 1688, dpr: 2 };
const STAGE: CaptureSize = { width: 856, height: 482, dpr: 2 };
const SURFACE: CaptureSize = { width: 2560, height: 1440, dpr: 2 };

function nominal(target: CaptureTarget, form: 'wide' | 'narrow'): CaptureSize {
  if (target === 'stage') return STAGE;
  if (target === 'surface') return SURFACE;
  return form === 'wide' ? WIDE_FRAME : NARROW_FRAME;
}

const NOMINAL_BY_LAYOUT: Record<ShowcaseLayoutId, CaptureSize[]> = {
  'wide-hero': [WIDE_FRAME],
  'wide-grid': [STAGE, STAGE, STAGE, STAGE],
  'wide-present': [SURFACE],
  'narrow-phone': [NARROW_FRAME],
};

const hero = LAYOUTS['wide-hero'];
const heroCaptures = NOMINAL_BY_LAYOUT['wide-hero'];

function rules(layout: CompositionLayout, captures: readonly CaptureSize[]): CompositionRule[] {
  return checkComposition(layout, captures).map((p) => p.rule);
}

function withSlot(layout: CompositionLayout, patch: Partial<CaptureSlot>): CompositionLayout {
  return { ...layout, slots: [{ ...layout.slots[0], ...patch }, ...layout.slots.slice(1)] };
}

describe('checkComposition', () => {
  it.each(Object.keys(LAYOUTS) as ShowcaseLayoutId[])('accepts layout %s with nominal capture sizes', (id) => {
    expect(checkComposition(LAYOUTS[id], NOMINAL_BY_LAYOUT[id])).toEqual([]);
  });

  it.each(SHOWCASE.map((e) => [e.id, e] as const))('accepts entry %s with its anchor overrides', (_id, entry) => {
    const captures = entry.captures.map((c) => nominal(c.capture, entry.formFactor));
    expect(checkComposition(layoutFor(entry), captures)).toEqual([]);
  });

  it('margin: a text box closer than the margin to the edge', () => {
    const layout = { ...hero, text: { ...hero.text, x: 40 } };
    const problems = checkComposition(layout, heroCaptures);
    expect(problems.map((p) => [p.rule, p.subject])).toEqual([['margin', 'text']]);
  });

  it('font-size: a headline below the wide minimum of 48 px', () => {
    const layout = { ...hero, headline: { ...hero.headline, fontPx: 47 } };
    expect(checkComposition(layout, heroCaptures).map((p) => [p.rule, p.subject])).toEqual([['font-size', 'headline']]);
  });

  it('contrast: a subline colour below 4.5:1 on the backdrop', () => {
    const layout = { ...hero, subline: { ...hero.subline, color: '#5a4a40' } };
    expect(checkComposition(layout, heroCaptures).map((p) => [p.rule, p.subject])).toEqual([['contrast', 'subline']]);
  });

  it('slot-count: fewer captures than slots', () => {
    const grid = LAYOUTS['wide-grid'];
    expect(rules(grid, [STAGE, STAGE, STAGE])).toEqual(['slot-count']);
  });

  it('slot-bounds: a slot box outside the image', () => {
    const layout = withSlot(hero, { box: { ...hero.slots[0].box, height: 500 } });
    expect(rules(layout, heroCaptures)).toEqual(['slot-bounds']);
  });

  it('slot-fill: a capture smaller than its box', () => {
    expect(rules(hero, [{ width: 2400, height: 800, dpr: 2 }])).toEqual(['slot-fill']);
  });

  it('scale: a downscale above 2x', () => {
    const layout = withSlot(hero, { scale: 0.9 });
    expect(rules(layout, [{ width: 3200, height: 2000, dpr: 2 }])).toEqual(['scale']);
  });

  it('overlap: a slot box overlapping the text box', () => {
    const layout = withSlot(hero, { box: { ...hero.slots[0].box, y: 210 } });
    const problems = checkComposition(layout, heroCaptures);
    expect(problems.map((p) => [p.rule, p.subject])).toEqual([['overlap', 'slot 0']]);
  });

  it('area: capture slots covering less than 45% of the image', () => {
    const layout = withSlot(hero, { box: { ...hero.slots[0].box, height: 300 } });
    expect(rules(layout, heroCaptures)).toEqual(['area']);
  });
});

describe('placeImage', () => {
  const box = { x: 10, y: 20, width: 100, height: 50 };
  const capture: CaptureSize = { width: 300, height: 200, dpr: 2 }; // shown 150x100 at scale 1
  const slot = (x: 'left' | 'center' | 'right', y: 'top' | 'center' | 'bottom'): CaptureSlot => ({
    box,
    scale: 1,
    anchor: { x, y },
    frame: 'window',
  });

  it.each([
    ['left', 'top', 0, 0],
    ['center', 'center', -25, -25],
    ['right', 'bottom', -50, -50],
    ['left', 'bottom', 0, -50],
    ['center', 'top', -25, 0],
    ['right', 'center', -50, -25],
  ] as const)('anchor %s/%s gives offset (%d, %d)', (x, y, left, top) => {
    expect(placeImage(slot(x, y), capture)).toEqual({ width: 150, height: 100, left, top });
  });

  it('applies the slot scale on both axes', () => {
    expect(placeImage({ ...slot('left', 'top'), scale: 1.5 }, capture)).toEqual({
      width: 225,
      height: 150,
      left: 0,
      top: 0,
    });
  });
});

describe('buildShowcaseHtml', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const template = `<!doctype html><html><body>${SHOWCASE_MARKER}</body></html>`;
  const w2 = SHOWCASE.find((e) => e.id === 'W2') as ShowcaseEntry;
  const w1 = SHOWCASE.find((e) => e.id === 'W1') as ShowcaseEntry;

  const inputFor = (entry: ShowcaseEntry, patch: Partial<ShowcaseEntry> = {}): CompositionInput => ({
    entry: { ...entry, ...patch },
    layout: layoutFor(entry),
    captures: entry.captures.map((c) => ({ size: nominal(c.capture, entry.formFactor), png: PNG })),
  });

  it('escapes HTML special characters in the Headline', () => {
    const html = buildShowcaseHtml(template, inputFor(w1, { headline: `<script>&"'` }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;&amp;&quot;&#39;');
  });

  it('embeds each capture as a data:image/png;base64 image', () => {
    const html = buildShowcaseHtml(template, inputFor(w1));
    expect(html).toContain(`data:image/png;base64,${Buffer.from(PNG).toString('base64')}`);
  });

  it('inserts one .capture box per slot and replaces the marker', () => {
    const html = buildShowcaseHtml(template, inputFor(w2));
    expect(html.match(/class="capture"/g)).toHaveLength(4);
    expect(html).not.toContain(SHOWCASE_MARKER);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelectorAll('.capture')).toHaveLength(LAYOUTS['wide-grid'].slots.length);
    expect(doc.querySelectorAll('.capture img')).toHaveLength(4);
  });

  it('throws for a template with no marker or two markers', () => {
    expect(() => buildShowcaseHtml('<body></body>', inputFor(w1))).toThrow(/exactly one/);
    expect(() => buildShowcaseHtml(`${SHOWCASE_MARKER}${SHOWCASE_MARKER}`, inputFor(w1))).toThrow(/exactly one/);
  });

  it('throws when the capture count differs from the slot count', () => {
    const input = inputFor(w2);
    expect(() => buildShowcaseHtml(template, { ...input, captures: input.captures.slice(1) })).toThrow(/slots/);
  });

  it('gives equal HTML for equal inputs', () => {
    expect(buildShowcaseHtml(template, inputFor(w2))).toBe(buildShowcaseHtml(template, inputFor(w2)));
  });
});

describe('checkTextFit', () => {
  const fit = (lines: number, overflows = false, fontPx = 52) =>
    checkTextFit('wide', [
      { role: 'headline', fontPx, lines, overflows },
      { role: 'subline', fontPx: 24, lines: 1, overflows: false },
    ]);

  it('accepts 1 and 2 lines', () => {
    expect(fit(1)).toEqual([]);
    expect(fit(2)).toEqual([]);
  });

  it('rejects 3 lines', () => {
    expect(fit(3)).toEqual(['headline wraps to 3 lines, more than 2']);
  });

  it('rejects overflow', () => {
    expect(fit(2, true)).toEqual(['headline overflows the text box']);
  });

  it('rejects a computed font below the minimum', () => {
    expect(fit(1, false, 47)).toEqual(['headline font 47 px is below 48 px']);
    expect(
      checkTextFit('narrow', [{ role: 'subline', fontPx: 31, lines: 1, overflows: false }]),
    ).toEqual(['subline font 31 px is below 32 px']);
  });
});
