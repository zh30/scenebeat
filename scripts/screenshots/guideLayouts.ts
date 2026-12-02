// Guide layouts: where each App_Capture of a Guide_Image sits, in output pixels, and the
// nominal device-pixel size of every capture target for the static check before Chrome
// starts. Pure data from the design's "Guide layouts" table; `checkGuideComposition`
// decides whether a value is acceptable.

import type { AspectRatioId } from '../../src/core/aspectRatio.ts';
import type { PanelId } from '../../src/core/panelState.ts';
import type { GuideImageId } from '../../src/content/guideImages.ts';
import { captureViewport, type AppState } from '../../src/pwa/showcase.ts';
import type { CaptureSize } from './composition.ts';
import type { Rect } from './layouts.ts';

/** One tile in output px; capture i of a Guide_Image fills tile i. */
export interface GuideTile {
  box: Rect;
  /** Corner radius in output px. */
  radius: number;
}

export interface GuideLayout {
  tiles: readonly GuideTile[];
}

export const GUIDE_BACKGROUND = '#121110';
/** At most a 4× downscale from device pixels. */
export const MIN_TILE_SCALE = 0.25;
/** Contained capture area / tile area. */
export const MIN_TILE_FILL = 0.95;

const tile = (x: number, y: number, width: number, height: number, radius: number): GuideTile =>
  Object.freeze({ box: Object.freeze({ x, y, width, height }), radius });

const layout = (...tiles: GuideTile[]): GuideLayout => Object.freeze({ tiles: Object.freeze(tiles) });

export const GUIDE_LAYOUTS: Readonly<Record<GuideImageId, GuideLayout>> = Object.freeze({
  'transcript-panel': layout(tile(0, 0, 512, 1064, 0)),
  'scene-styles': layout(
    tile(0, 0, 448, 252, 12),
    tile(464, 0, 448, 252, 12),
    tile(0, 268, 448, 252, 12),
    tile(464, 268, 448, 252, 12),
  ),
  'scene-editing': layout(tile(0, 0, 760, 1174, 0)),
  'video-shapes': layout(
    tile(0, 0, 526, 296, 12),
    tile(542, 0, 166, 296, 12),
    tile(724, 0, 296, 296, 12),
    tile(1036, 0, 236, 296, 12),
  ),
  'preview-desktop': layout(tile(0, 0, 658, 830, 0)),
  'preview-phone': layout(tile(0, 0, 468, 1012, 0)),
  presenting: layout(tile(0, 0, 896, 504, 0)),
  'download-panel': layout(tile(0, 0, 764, 236, 0)),
});

const NOMINAL_DPR = 2;

/** Nominal CSS sizes at 1280x800 (README manual layout checklist). */
const STAGE_CSS: Readonly<Record<AspectRatioId, { width: number; height: number }>> = Object.freeze({
  '16:9': Object.freeze({ width: 428, height: 241 }),
  '9:16': Object.freeze({ width: 256, height: 456 }),
  '1:1': Object.freeze({ width: 428, height: 428 }),
  '4:5': Object.freeze({ width: 365, height: 456 }),
});

const PANEL_CSS: Readonly<Record<PanelId, { width: number; height: number }>> = Object.freeze({
  transcript: Object.freeze({ width: 340, height: 708 }),
  scenes: Object.freeze({ width: 382, height: 590 }),
  download: Object.freeze({ width: 382, height: 118 }),
  preview: Object.freeze({ width: 470, height: 708 }),
});

/** Compact (390x844): the panel shown by the tab bar, between the App_Bar and the tabs. */
const COMPACT_PANEL_CSS = Object.freeze({ width: 366, height: 716 });

const SURFACE_CSS = Object.freeze({ width: 1280, height: 720 });
const PLAYER_CSS = Object.freeze({ width: 428, height: 540 });

function cssSize(state: AppState): { width: number; height: number } {
  switch (state.capture) {
    case 'frame': {
      const viewport = captureViewport(state, state.layout === 'compact' ? 'narrow' : 'wide');
      return { width: viewport.width, height: viewport.height };
    }
    case 'surface':
      return SURFACE_CSS;
    case 'stage':
      return STAGE_CSS[state.ratio];
    case 'panel':
      return state.layout === 'compact' ? COMPACT_PANEL_CSS : PANEL_CSS[state.panel ?? 'preview'];
    case 'player':
      return PLAYER_CSS;
  }
}

/** Nominal device-pixel size of an App_State's capture: the design's CSS size times dpr 2. */
export function nominalCapture(state: AppState): CaptureSize {
  const css = cssSize(state);
  return { width: css.width * NOMINAL_DPR, height: css.height * NOMINAL_DPR, dpr: NOMINAL_DPR };
}
