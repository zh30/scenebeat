// Showcase_Definition: the store-style screenshots of the Richer_Install_Dialog.
// Pure data plus two pure helpers, shared by src/pwa/manifest.ts (and so
// vite.config.ts), the Render_Script in scripts/, and the tests. Only type
// imports and no `node:` import, so Vite's config loader and jsdom tests can
// load it. Nothing in the app code imports it, so it never reaches the bundle.

import type { AspectRatioId } from '../core/aspectRatio.ts';
import type { PanelId } from '../core/panelState.ts';
import type { SceneTemplate } from '../core/types.ts';
import type { ManifestScreenshot } from './manifest.ts';

export type FormFactor = 'wide' | 'narrow';
export type ShowcaseFormat = 'png' | 'jpeg';

/** Decision 13: the whole set uses one format. Switch to 'jpeg' when a PNG exceeds 1 MiB. */
export const SHOWCASE_FORMAT: ShowcaseFormat = 'png';

/** Output pixel size of every Showcase_Screenshot of a Form_Factor. */
export const FORM_FACTOR_SIZE: Readonly<Record<FormFactor, { width: number; height: number }>> = Object.freeze({
  wide: Object.freeze({ width: 1280, height: 720 }),
  narrow: Object.freeze({ width: 750, height: 1334 }),
});

/** CSS viewport per Form_Factor for App_Captures (criterion 5.7). */
export const CAPTURE_VIEWPORT: Readonly<
  Record<FormFactor, { width: number; height: number; dpr: 2; mobile: boolean }>
> = Object.freeze({
  wide: Object.freeze({ width: 1280, height: 800, dpr: 2, mobile: false }),
  narrow: Object.freeze({ width: 390, height: 844, dpr: 2, mobile: true }),
});

/**
 * CSS viewport of a Wide_Set App_State in Presenter_Mode (W3): a 16:9 screen, like a
 * projector, so the full-screen 16:9 stage fills the surface with no letterbox bars and
 * the Presenter_Controls sit on the stage (criterion 5.7).
 */
export const PRESENT_VIEWPORT: Readonly<{ width: number; height: number; dpr: 2; mobile: boolean }> = Object.freeze({
  width: 1280,
  height: 720,
  dpr: 2,
  mobile: false,
});

/** The CSS viewport an App_State is captured at: PRESENT_VIEWPORT for a wide presentation, else CAPTURE_VIEWPORT. */
export function captureViewport(
  state: Pick<AppState, 'present'>,
  form: FormFactor,
): { width: number; height: number; dpr: 2; mobile: boolean } {
  return form === 'wide' && state.present === true ? PRESENT_VIEWPORT : CAPTURE_VIEWPORT[form];
}

export type ShowcaseLayoutId = 'wide-hero' | 'wide-grid' | 'wide-present' | 'narrow-phone';
export type CaptureTarget = 'frame' | 'stage' | 'surface' | 'panel' | 'player';

export interface AppState {
  /** Expected `data-layout` of `.sb-app`. */
  layout: 'wide' | 'compact';
  ratio: AspectRatioId;
  /** Compact: the tab shown at capture time. Wide: a Panel that must be in view. */
  panel?: PanelId;
  /** Select the first Scene of this template in the scene list. */
  select?: SceneTemplate;
  /** Open Presenter_Mode with the Present button. */
  present?: boolean;
  /** Require the scene list scroll region at scrollTop 0. */
  listAtTop?: boolean;
  /** After `select`: Tab from the row to its Template_Chip and type the first letter of this template's label. */
  retemplate?: SceneTemplate;
  /**
   * 'frame', 'stage', and 'surface' as before; 'panel' crops `[data-panel="<panel>"]`
   * (`panel` required); 'player' crops `.sb-player`.
   */
  capture: CaptureTarget;
}

export interface ShowcaseEntry {
  id: 'W1' | 'W2' | 'W3' | 'W4' | 'N1' | 'N2' | 'N3';
  /** File name without extension, e.g. 'wide-1-instant'. */
  name: string;
  formFactor: FormFactor;
  label: string;
  headline: string;
  subline: string;
  /** Showcase_Template file under scripts/screenshots/. */
  template: 'wide.html' | 'narrow.html';
  layout: ShowcaseLayoutId;
  /** One App_State per capture slot of the layout, in slot order. */
  captures: readonly AppState[];
}

function wideStage(select: SceneTemplate): AppState {
  return { layout: 'wide', ratio: '16:9', select, capture: 'stage' };
}

/** Wide_Set first, then Narrow_Set, each in the order of criteria 2.1 and 2.2. */
export const SHOWCASE: readonly ShowcaseEntry[] = Object.freeze([
  {
    id: 'W1',
    name: 'wide-1-instant',
    formFactor: 'wide',
    label:
      'SceneBeat on desktop: a pasted transcript, its scene list, and a big-number scene on the 16:9 preview stage',
    headline: 'Paste a transcript. Get animated scenes.',
    subline: 'SceneBeat splits it into scenes and picks a style for each sentence.',
    template: 'wide.html',
    layout: 'wide-hero',
    captures: [{ layout: 'wide', ratio: '16:9', select: 'big-number', capture: 'frame' }],
  },
  {
    id: 'W2',
    name: 'wide-2-styles',
    formFactor: 'wide',
    label: 'Four 16:9 scenes from the sample transcript: a big number, a quote, a timeline, and a keyword highlight',
    headline: 'Four scene styles, chosen for you',
    subline: 'Big numbers, quotes, timelines, and keyword highlights.',
    template: 'wide.html',
    layout: 'wide-grid',
    captures: [wideStage('big-number'), wideStage('quote'), wideStage('timeline'), wideStage('keyword-highlight')],
  },
  {
    id: 'W3',
    name: 'wide-3-present',
    formFactor: 'wide',
    label: 'Presenting full screen: a quote scene at 16:9 with the presenter controls at the bottom',
    headline: 'Present full screen',
    subline: 'Step through scenes with arrow keys or a clicker.',
    template: 'wide.html',
    layout: 'wide-present',
    captures: [{ layout: 'wide', ratio: '16:9', select: 'quote', present: true, capture: 'surface' }],
  },
  {
    id: 'W4',
    name: 'wide-4-export',
    formFactor: 'wide',
    label: 'The Download panel on desktop: video, subtitle, and storyboard JSON buttons below the scene list',
    headline: 'Export video, subtitles, and JSON',
    subline: 'MP4 or WebM, SRT or WebVTT, and the storyboard. Made on your device.',
    template: 'wide.html',
    layout: 'wide-hero',
    captures: [{ layout: 'wide', ratio: '16:9', panel: 'download', capture: 'frame' }],
  },
  {
    id: 'N1',
    name: 'narrow-1-instant',
    formFactor: 'narrow',
    label: 'SceneBeat on a phone: the Preview tab with a big-number scene at 9:16 for Reels, Shorts, and TikTok',
    headline: 'Paste text. Get scenes.',
    subline: 'Animated scenes for Reels, Shorts, and TikTok.',
    template: 'narrow.html',
    layout: 'narrow-phone',
    captures: [{ layout: 'compact', ratio: '9:16', panel: 'preview', select: 'big-number', capture: 'frame' }],
  },
  {
    id: 'N2',
    name: 'narrow-2-styles',
    formFactor: 'narrow',
    label: 'The Scenes tab on a phone: each sentence of the sample with its big number, quote, timeline, or keyword chip',
    headline: 'Four scene styles',
    subline: 'Each sentence gets a big number, quote, timeline, or keyword scene.',
    template: 'narrow.html',
    layout: 'narrow-phone',
    captures: [{ layout: 'compact', ratio: '9:16', panel: 'scenes', listAtTop: true, capture: 'frame' }],
  },
  {
    id: 'N3',
    name: 'narrow-3-offline',
    formFactor: 'narrow',
    label:
      'The Scenes tab on a phone with a quote scene selected; transcript and scene edits stay on this device and work offline',
    headline: 'Works offline. Nothing uploaded.',
    subline: 'Install it, and your transcript never leaves your phone.',
    template: 'narrow.html',
    layout: 'narrow-phone',
    captures: [{ layout: 'compact', ratio: '9:16', panel: 'scenes', select: 'quote', capture: 'frame' }],
  },
] satisfies ShowcaseEntry[]);

const EXTENSION: Readonly<Record<ShowcaseFormat, string>> = { png: 'png', jpeg: 'jpg' };
const MIME_TYPE: Readonly<Record<ShowcaseFormat, string>> = { png: 'image/png', jpeg: 'image/jpeg' };

/** `${name}.png` or `${name}.jpg`. */
export function showcaseFileName(entry: ShowcaseEntry, format: ShowcaseFormat = SHOWCASE_FORMAT): string {
  return `${entry.name}.${EXTENSION[format]}`;
}

/** The manifest `screenshots` list: src `./screenshots/<file>`, sizes, type, form_factor, label. */
export function showcaseScreenshots(format: ShowcaseFormat = SHOWCASE_FORMAT): ManifestScreenshot[] {
  return SHOWCASE.map((entry) => {
    const size = FORM_FACTOR_SIZE[entry.formFactor];
    return {
      src: `./screenshots/${showcaseFileName(entry, format)}`,
      sizes: `${size.width}x${size.height}`,
      type: MIME_TYPE[format],
      form_factor: entry.formFactor,
      label: entry.label,
    };
  });
}
