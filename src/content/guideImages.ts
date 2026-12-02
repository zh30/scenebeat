// Guide_Image_Definition: the eight pictures of the help guide. Pure data plus
// three tiny pure helpers, shared by the app (the Help_Dialog), the Render_Script
// in scripts/, `pnpm check:pwa`, and the tests. Only type imports and no `node:`
// import or React, so every one of them can load it (criterion 10.9).

import type { SceneTemplate } from '../core/types.ts';
import type { AppState } from '../pwa/showcase.ts';

export type GuideImageId =
  | 'transcript-panel'
  | 'scene-styles'
  | 'scene-editing'
  | 'video-shapes'
  | 'preview-desktop'
  | 'preview-phone'
  | 'presenting'
  | 'download-panel';

export interface GuideImage {
  readonly id: GuideImageId;
  /** File name under public/guide/, e.g. 'scene-styles.png'. */
  readonly file: string;
  /** Pixel size of the PNG; Display_Size is half of each. */
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly caption: string;
  /** App_States in tile order (one per tile of its guide layout). */
  readonly captures: readonly AppState[];
}

/** Directory of the Guide_Image_Set under public/ and dist/. */
export const GUIDE_IMAGE_DIR = 'guide';

function wideStage(select: SceneTemplate): AppState {
  return Object.freeze({ layout: 'wide', ratio: '16:9', select, capture: 'stage' });
}

function state(value: AppState): AppState {
  return Object.freeze(value);
}

function image(value: GuideImage): GuideImage {
  return Object.freeze({ ...value, captures: Object.freeze([...value.captures]) });
}

/** In the order the figures appear in the Guide_Content. */
export const GUIDE_IMAGES: readonly GuideImage[] = Object.freeze([
  image({
    id: 'transcript-panel',
    file: 'transcript-panel.png',
    width: 512,
    height: 1064,
    alt: 'The Transcript panel on a desktop screen, with the bilingual sample transcript in the text box and the Load sample and Clear buttons below it.',
    caption: 'The Transcript panel. Paste your text into the box, or press Load sample to try the built-in example.',
    captures: [state({ layout: 'wide', ratio: '16:9', panel: 'transcript', capture: 'panel' })],
  }),
  image({
    id: 'scene-styles',
    file: 'scene-styles.png',
    width: 912,
    height: 520,
    alt: 'Four 16:9 scenes from the sample transcript: a big number showing 45%, a quote about haunted projects, a timeline scene for 2026, and a keyword highlight with a marker sweep.',
    caption:
      'Top row: big number and quote. Bottom row: timeline and keyword highlight. Each sentence gets its style from its own text.',
    captures: [wideStage('big-number'), wideStage('quote'), wideStage('timeline'), wideStage('keyword-highlight')],
  }),
  image({
    id: 'scene-editing',
    file: 'scene-editing.png',
    width: 760,
    height: 1174,
    alt: 'The Scenes panel with the second scene selected. Its chip now reads Quote, an Edited marker follows the text, and the edit and reset buttons sit on the row.',
    caption: 'An edited scene. The chip shows the chosen style, and Edited marks scenes you changed.',
    captures: [
      state({
        layout: 'wide',
        ratio: '16:9',
        select: 'keyword-highlight',
        retemplate: 'quote',
        panel: 'scenes',
        capture: 'panel',
      }),
    ],
  }),
  image({
    id: 'video-shapes',
    file: 'video-shapes.png',
    width: 1272,
    height: 296,
    alt: 'The same big-number scene in four video shapes side by side: 16:9 landscape, 9:16 portrait, 1:1 square, and 4:5 portrait post.',
    caption:
      'One scene, four shapes. In 9:16 the text stays clear of the top and bottom of the frame, where apps put their buttons.',
    captures: [
      state({ layout: 'wide', ratio: '16:9', select: 'big-number', capture: 'stage' }),
      state({ layout: 'wide', ratio: '9:16', select: 'big-number', capture: 'stage' }),
      state({ layout: 'wide', ratio: '1:1', select: 'big-number', capture: 'stage' }),
      state({ layout: 'wide', ratio: '4:5', select: 'big-number', capture: 'stage' }),
    ],
  }),
  image({
    id: 'preview-desktop',
    file: 'preview-desktop.png',
    width: 658,
    height: 830,
    alt: 'The desktop Preview: a big-number scene on the 16:9 stage, with the Previous, Play, and Next buttons, the scene position, and the Present button below it.',
    caption: 'The preview plays the same frames as the exported video.',
    captures: [state({ layout: 'wide', ratio: '16:9', select: 'big-number', capture: 'player' })],
  }),
  image({
    id: 'preview-phone',
    file: 'preview-phone.png',
    width: 468,
    height: 1012,
    alt: 'SceneBeat on a phone: the Preview tab is selected in the tab bar at the bottom, and a big-number scene fills the 9:16 stage.',
    caption: 'On small screens one panel shows at a time. Switch panels with the tab bar.',
    captures: [state({ layout: 'compact', ratio: '9:16', panel: 'preview', select: 'big-number', capture: 'frame' })],
  }),
  image({
    id: 'presenting',
    file: 'presenting.png',
    width: 896,
    height: 504,
    alt: 'A presentation in full screen: a quote scene fills the screen, with the presenter controls at the bottom: previous, position, next, Auto-advance, and Exit presentation.',
    caption:
      'The controls hide after 2 seconds without mouse movement. Move the mouse or press Tab to bring them back.',
    captures: [state({ layout: 'wide', ratio: '16:9', select: 'quote', present: true, capture: 'surface' })],
  }),
  image({
    id: 'download-panel',
    file: 'download-panel.png',
    width: 764,
    height: 236,
    alt: 'The Download panel on a desktop screen: the Video, Subtitles, and Storyboard (JSON) buttons, a line saying what the video will be, and the Download video button.',
    caption: 'Pick a file type, check the line beside the button, then download. Everything is made in your browser.',
    captures: [state({ layout: 'wide', ratio: '16:9', panel: 'download', capture: 'panel' })],
  }),
]);

/** `./guide/<file>`, relative to the deployment base (criterion 9.5). */
export function guideImageUrl(file: string): string {
  return `./${GUIDE_IMAGE_DIR}/${file}`;
}

/** Display_Size: half of each pixel side (criterion 9.2). */
export function displaySize(image: Pick<GuideImage, 'width' | 'height'>): { width: number; height: number } {
  return { width: image.width / 2, height: image.height / 2 };
}

/** The Guide_Image with this file name, if any. */
export function guideImageByFile(file: string, images: readonly GuideImage[] = GUIDE_IMAGES): GuideImage | undefined {
  return images.find((entry) => entry.file === file);
}
