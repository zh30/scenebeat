// Template layouts of the Showcase_Screenshots: where the brand, the text box, and the
// capture slots sit in each Showcase_Template, in output pixels. Pure data; the numbers
// are the initial geometry of the design ("Layout geometry"), and `checkComposition`
// decides whether a value is acceptable.

import type { FormFactor, ShowcaseEntry, ShowcaseLayoutId } from '../../src/pwa/showcase.ts';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Anchor = { x: 'left' | 'center' | 'right'; y: 'top' | 'center' | 'bottom' };

export interface TextStyle {
  fontPx: number;
  lineHeight: number;
  color: string;
}

export interface CaptureSlot {
  box: Rect;
  /** Output px per CSS px of the capture; equal on both axes. */
  scale: number;
  anchor: Anchor;
  frame: 'window' | 'phone' | 'none';
}

export interface CompositionLayout {
  form: FormFactor;
  /** 48 wide, 56 narrow. */
  margin: number;
  brand: Rect;
  /** Holds the headline then the subline. */
  text: Rect;
  headline: TextStyle;
  subline: TextStyle;
  /** Worst-case colour behind the text box (base #121110 with at most 20% accent glow). */
  textBackdrop: string;
  slots: readonly CaptureSlot[];
}

/** #121110 blended 20% toward #ff8a3d. */
export const TEXT_BACKDROP = '#412919';
export const MIN_CAPTURE_AREA = 0.45;
export const MIN_FONT: Readonly<Record<FormFactor, { headline: number; subline: number }>> = Object.freeze({
  wide: Object.freeze({ headline: 48, subline: 24 }),
  narrow: Object.freeze({ headline: 64, subline: 32 }),
});

const INK = '#f4f0e8';
const MUTED = '#a8a196';

const rect = (x: number, y: number, width: number, height: number): Rect => Object.freeze({ x, y, width, height });
const anchor = (x: Anchor['x'], y: Anchor['y']): Anchor => Object.freeze({ x, y });
const style = (fontPx: number, lineHeight: number, color: string): TextStyle =>
  Object.freeze({ fontPx, lineHeight, color });

const WIDE_HEADLINE = style(52, 1.1, INK);
const WIDE_SUBLINE = style(24, 1.35, MUTED);

const gridSlot = (x: number, y: number): CaptureSlot =>
  Object.freeze({ box: rect(x, y, 448, 251), scale: 1.06, anchor: anchor('center', 'center'), frame: 'window' as const });

export const LAYOUTS: Readonly<Record<ShowcaseLayoutId, CompositionLayout>> = Object.freeze({
  'wide-hero': Object.freeze({
    form: 'wide',
    margin: 48,
    brand: rect(48, 48, 220, 36),
    text: rect(48, 96, 1184, 120),
    headline: WIDE_HEADLINE,
    subline: WIDE_SUBLINE,
    textBackdrop: TEXT_BACKDROP,
    slots: Object.freeze([
      // Tall enough to show the stage's big number and its caption (viewport y 0 to 488).
      Object.freeze({ box: rect(48, 232, 1232, 488), scale: 1, anchor: anchor('left', 'top'), frame: 'window' as const }),
    ]),
  }),
  'wide-grid': Object.freeze({
    form: 'wide',
    margin: 48,
    brand: rect(1012, 48, 220, 36),
    text: rect(48, 48, 940, 112),
    headline: style(48, 1.1, INK),
    subline: WIDE_SUBLINE,
    textBackdrop: TEXT_BACKDROP,
    slots: Object.freeze([gridSlot(180, 180), gridSlot(652, 180), gridSlot(180, 451), gridSlot(652, 451)]),
  }),
  'wide-present': Object.freeze({
    form: 'wide',
    margin: 48,
    brand: rect(48, 48, 220, 36),
    text: rect(48, 112, 372, 300),
    headline: WIDE_HEADLINE,
    subline: WIDE_SUBLINE,
    textBackdrop: TEXT_BACKDROP,
    slots: Object.freeze([
      // The surface is captured at PRESENT_VIEWPORT (1280x720), so the box shows its full
      // height: the stage edge to edge and the Presenter_Controls 16 px above the bottom.
      Object.freeze({ box: rect(456, 0, 824, 720), scale: 1, anchor: anchor('center', 'bottom'), frame: 'none' as const }),
    ]),
  }),
  'narrow-phone': Object.freeze({
    form: 'narrow',
    margin: 56,
    brand: rect(56, 56, 260, 44),
    text: rect(56, 128, 638, 248),
    headline: style(64, 1.08, INK),
    subline: style(32, 1.3, MUTED),
    textBackdrop: TEXT_BACKDROP,
    slots: Object.freeze([
      Object.freeze({ box: rect(121, 400, 507, 934), scale: 1.3, anchor: anchor('center', 'top'), frame: 'phone' as const }),
    ]),
  }),
});

/**
 * Per-entry slot anchors where an entry differs from its layout's default: W4 shows the
 * bottom of the window (the Download panel), N1 the middle of the phone (the stage).
 */
export const ANCHOR_OVERRIDES: Readonly<Partial<Record<ShowcaseEntry['id'], readonly Anchor[]>>> = Object.freeze({
  W4: Object.freeze([anchor('left', 'bottom')]),
  N1: Object.freeze([anchor('center', 'center')]),
});

/** The layout of an entry with its anchor overrides applied (geometry unchanged). */
export function layoutFor(entry: Pick<ShowcaseEntry, 'id' | 'layout'>): CompositionLayout {
  const base = LAYOUTS[entry.layout];
  const anchors = ANCHOR_OVERRIDES[entry.id];
  if (anchors === undefined) return base;
  return {
    ...base,
    slots: base.slots.map((slot, i) => (anchors[i] === undefined ? slot : { ...slot, anchor: anchors[i] })),
  };
}
