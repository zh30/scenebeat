import { getAspectRatio, type AspectRatioId } from './aspectRatio';
import type { Rect } from './sceneLayout';
import type { SceneTemplate } from './types';

/**
 * Visual theme shared by the DOM preview (SceneView) and the canvas video
 * painter, so both draw the same colors, fonts, and block sizes.
 * Colors mirror the custom properties in `src/styles/app.css`.
 */

/** Font family stack, equal to `--sb-font` in app.css. */
export const FONT_FAMILY =
  "'Inter', system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";

export const THEME_COLORS = {
  /** `--sb-ink`: primary text. */
  ink: '#f4f0e8',
  /** `--sb-muted`: captions. */
  muted: '#a8a196',
  /** `--sb-accent`: pumpkin accent, used by the background glow. */
  accent: '#ff8a3d',
  /** Stage background of `.sb-player__screen`. */
  stage: '#0b0a09',
  /** Radial glow of `.sb-player__screen`. */
  stageGlow: 'rgba(255, 138, 61, 0.12)',
  /** `--sb-c-*` template colors. */
  bigNumber: '#ffb547',
  keywordHighlight: '#4fd1b5',
  quote: '#ff7a90',
  timeline: '#6cb4ff',
  /** `.sb-keyword` background. */
  keywordBackground: 'rgba(79, 209, 181, 0.18)',
  /** `.sb-timeline__dot` halo. */
  timelineHalo: 'rgba(108, 180, 255, 0.2)',
} as const;

export type ThemeColorName = keyof typeof THEME_COLORS;

/** CSS custom property in app.css that each theme color mirrors, where one exists. */
export const THEME_CSS_VARS: Partial<Record<ThemeColorName, string>> = {
  ink: '--sb-ink',
  muted: '--sb-muted',
  accent: '--sb-accent',
  bigNumber: '--sb-c-big-number',
  keywordHighlight: '--sb-c-keyword-highlight',
  quote: '--sb-c-quote',
  timeline: '--sb-c-timeline',
};

/** Accent color per template (`--sb-c-<template>`). */
export const TEMPLATE_COLORS: Readonly<Record<SceneTemplate, string>> = {
  'big-number': THEME_COLORS.bigNumber,
  'keyword-highlight': THEME_COLORS.keywordHighlight,
  quote: THEME_COLORS.quote,
  timeline: THEME_COLORS.timeline,
};

export type FontWeight = 400 | 600 | 650 | 700 | 800;
/** Serif_Stack for the `quote` Type_Role (Requirement 8.4). */
export const SERIF_FAMILY =
  "'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', Georgia, 'Times New Roman', serif";

/** `sans` is the Sans_Stack (`FONT_FAMILY`), `serif` the Serif_Stack (`SERIF_FAMILY`). */
export type FontFamilyId = 'sans' | 'serif';

/** Canvas/CSS font shorthand, e.g. `800 200px 'Inter', ...`. */
export function fontString(sizePx: number, weight: FontWeight, family: FontFamilyId = 'sans'): string {
  return `${weight} ${sizePx}px ${family === 'serif' ? SERIF_FAMILY : FONT_FAMILY}`;
}

/** Typographic role of a text element (Requirement 8). */
export type TypeRole = 'hero' | 'quote' | 'statement' | 'context' | 'kicker' | 'attribution';

/** A Floor_Size: a fixed size in px, or a fraction of the role's default size. */
export type FloorSize = number | { readonly factor: 0.4 };

export interface TypeSpec {
  /** Default size in px at scale 1.0, per Aspect_Ratio (Requirement 8.1). */
  readonly sizes: Readonly<Record<AspectRatioId, number>>;
  /** Requirement 8.2. */
  readonly weight: FontWeight;
  /** Line height as a multiple of the font size (Requirement 8.2). */
  readonly lineHeight: number;
  /** Max_Lines (Requirement 11.6). */
  readonly maxLines: number;
  /** Max line width as a fraction of the Content_Zone width (Requirement 10.4). */
  readonly widthFactor: Readonly<Record<AspectRatioId, number>>;
  /** Floor_Size (Requirement 8.3). */
  readonly floor: FloorSize;
  /** Font stack (Requirement 8.4). */
  readonly family: FontFamilyId;
}

const FULL_WIDTH: Readonly<Record<AspectRatioId, number>> = { '16:9': 1, '9:16': 1, '1:1': 1, '4:5': 1 };
const QUOTE_WIDTH: Readonly<Record<AspectRatioId, number>> = { '16:9': 0.72, '9:16': 0.92, '1:1': 0.86, '4:5': 0.86 };
const STATEMENT_WIDTH: Readonly<Record<AspectRatioId, number>> = { '16:9': 0.78, '9:16': 0.92, '1:1': 0.86, '4:5': 0.86 };
const SMALL_WIDTH: Readonly<Record<AspectRatioId, number>> = { '16:9': 0.7, '9:16': 0.9, '1:1': 0.84, '4:5': 0.84 };
const FLOOR_40: FloorSize = { factor: 0.4 };

/** Type scale per Type_Role. `quote` is the Short_Quote; see `LONG_QUOTE_TYPE` for Long_Quotes. */
export const TYPE_SCALE: Readonly<Record<TypeRole, TypeSpec>> = {
  hero: {
    sizes: { '16:9': 220, '9:16': 180, '1:1': 190, '4:5': 190 },
    weight: 800,
    lineHeight: 1.0,
    maxLines: 2,
    widthFactor: FULL_WIDTH,
    floor: FLOOR_40,
    family: 'sans',
  },
  quote: {
    sizes: { '16:9': 96, '9:16': 84, '1:1': 84, '4:5': 84 },
    weight: 600,
    lineHeight: 1.35,
    maxLines: 3,
    widthFactor: QUOTE_WIDTH,
    floor: FLOOR_40,
    family: 'serif',
  },
  statement: {
    sizes: { '16:9': 88, '9:16': 80, '1:1': 78, '4:5': 78 },
    weight: 700,
    lineHeight: 1.3,
    maxLines: 5,
    widthFactor: STATEMENT_WIDTH,
    floor: FLOOR_40,
    family: 'sans',
  },
  context: {
    sizes: { '16:9': 44, '9:16': 44, '1:1': 42, '4:5': 42 },
    weight: 400,
    lineHeight: 1.5,
    maxLines: 3,
    widthFactor: SMALL_WIDTH,
    floor: 30,
    family: 'sans',
  },
  kicker: {
    sizes: { '16:9': 34, '9:16': 34, '1:1': 32, '4:5': 32 },
    weight: 600,
    lineHeight: 1.2,
    maxLines: 1,
    widthFactor: SMALL_WIDTH,
    floor: 26,
    family: 'sans',
  },
  attribution: {
    sizes: { '16:9': 36, '9:16': 36, '1:1': 34, '4:5': 34 },
    weight: 600,
    lineHeight: 1.3,
    maxLines: 1,
    widthFactor: SMALL_WIDTH,
    floor: 26,
    family: 'sans',
  },
};

/** The `quote` Type_Role for a Long_Quote: smaller sizes and 7 Max_Lines (Requirements 8.1, 11.6). */
export const LONG_QUOTE_TYPE: TypeSpec = {
  ...TYPE_SCALE.quote,
  sizes: { '16:9': 68, '9:16': 64, '1:1': 62, '4:5': 62 },
  maxLines: 7,
};

/** Floor_Size in px of a type spec at a given default size. */
export function floorSize(spec: TypeSpec, defaultSize: number): number {
  return typeof spec.floor === 'number' ? spec.floor : Math.round(defaultSize * spec.floor.factor);
}

function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export interface TemplatePalette {
  /** `--sb-c-<template>`, equal to the template badge and Template_Chip colour. */
  readonly accent: string;
  /** Template_Glow: the accent at 18% opacity. */
  readonly glow: string;
  /** Marker_Sweeps and bars: the accent at 28% opacity. */
  readonly soft: string;
}

function templatePalette(accent: string): TemplatePalette {
  return { accent, glow: withAlpha(accent, 0.18), soft: withAlpha(accent, 0.28) };
}

/** Per-template and shared colours of the stage (Requirements 9.1, 9.4, 9.5). */
export const PALETTE: Readonly<Record<SceneTemplate, TemplatePalette>> & {
  readonly ink: string;
  readonly muted: string;
  readonly rise: string;
  readonly fall: string;
  /** Neutral colour of unfilled bar and track parts, ticks, and outlined nodes. */
  readonly track: string;
  /** Base_Background vertical gradient. */
  readonly base: { readonly top: string; readonly bottom: string };
} = {
  'big-number': templatePalette(THEME_COLORS.bigNumber),
  'keyword-highlight': templatePalette(THEME_COLORS.keywordHighlight),
  quote: templatePalette(THEME_COLORS.quote),
  timeline: templatePalette(THEME_COLORS.timeline),
  ink: '#f4f0e8',
  muted: '#a8a196',
  rise: '#5fd38d',
  fall: '#ff7b72',
  track: '#736b60',
  base: { top: '#14110f', bottom: '#090807' },
};

/** Safe_Area inset on each side, as a fraction of the frame width or height. */
const ZONE_INSET = 0.06;
/** `9:16` insets for platform buttons and captions (Requirement 10.2). */
const PORTRAIT_TOP_INSET = 0.12;
const PORTRAIT_BOTTOM_INSET = 0.2;

/**
 * Content_Zone of an Aspect_Ratio, in frame px: the 6% Safe_Area, except
 * `9:16`, which is inset 12% of the height at the top and 20% at the bottom.
 */
export function contentZone(ratio: AspectRatioId): Rect {
  const { width, height } = getAspectRatio(ratio);
  const x = width * ZONE_INSET;
  const top = height * (ratio === '9:16' ? PORTRAIT_TOP_INSET : ZONE_INSET);
  const bottom = height * (ratio === '9:16' ? PORTRAIT_BOTTOM_INSET : ZONE_INSET);
  return { x, y: top, width: width - 2 * x, height: height - top - bottom };
}
