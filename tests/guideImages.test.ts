// Tests for the Guide_Image_Definition, its layouts, and the committed Guide_Image_Set.
// Feature: scenebeat-help-guide
// **Validates: Requirements 9.1, 9.2, 9.4, 9.5, 10.9, 11.1, 11.2, 12.2**
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkGuideImages, formatGuideImageProblem } from '../scripts/guideImageRules.ts';
import { GUIDE_LAYOUTS } from '../scripts/screenshots/guideLayouts.ts';
import {
  GUIDE_IMAGE_DIR,
  GUIDE_IMAGES,
  displaySize,
  guideImageByFile,
  guideImageUrl,
} from '../src/content/guideImages.ts';

const root = resolve(__dirname, '..');

/** The design's Guide_Image_Definition table (sizes as tuned in scenebeat-compact-layout task 10.1). */
const EXPECTED = [
  {
    id: 'transcript-panel',
    width: 512,
    height: 1064,
    alt: 'The Transcript panel on a desktop screen, with the bilingual sample transcript in the text box and the Load sample and Clear buttons below it.',
    caption: 'The Transcript panel. Paste your text into the box, or press Load sample to try the built-in example.',
  },
  {
    id: 'scene-styles',
    width: 912,
    height: 520,
    alt: 'Four 16:9 scenes from the sample transcript: a big number showing 45%, a quote about haunted projects, a timeline scene for 2026, and a keyword highlight with a marker sweep.',
    caption:
      'Top row: big number and quote. Bottom row: timeline and keyword highlight. Each sentence gets its style from its own text.',
  },
  {
    id: 'scene-editing',
    width: 760,
    height: 1174,
    alt: 'The Scenes panel with the second scene selected. Its chip now reads Quote, an Edited marker follows the text, and the edit and reset buttons sit on the row.',
    caption: 'An edited scene. The chip shows the chosen style, and Edited marks scenes you changed.',
  },
  {
    id: 'video-shapes',
    width: 1272,
    height: 296,
    alt: 'The same big-number scene in four video shapes side by side: 16:9 landscape, 9:16 portrait, 1:1 square, and 4:5 portrait post.',
    caption:
      'One scene, four shapes. In 9:16 the text stays clear of the top and bottom of the frame, where apps put their buttons.',
  },
  {
    id: 'preview-desktop',
    width: 658,
    height: 830,
    alt: 'The desktop Preview: a big-number scene on the 16:9 stage, with the Previous, Play, and Next buttons, the scene position, and the Present button below it.',
    caption: 'The preview plays the same frames as the exported video.',
  },
  {
    id: 'preview-phone',
    width: 468,
    height: 1012,
    alt: 'SceneBeat on a phone: the Preview tab is selected in the tab bar at the bottom, and a big-number scene fills the 9:16 stage.',
    caption: 'On small screens one panel shows at a time. Switch panels with the tab bar.',
  },
  {
    id: 'presenting',
    width: 896,
    height: 504,
    alt: 'A presentation in full screen: a quote scene fills the screen, with the presenter controls at the bottom: previous, position, next, Auto-advance, and Exit presentation.',
    caption:
      'The controls hide after 2 seconds without mouse movement. Move the mouse or press Tab to bring them back.',
  },
  {
    id: 'download-panel',
    width: 764,
    height: 236,
    alt: 'The Download panel on a desktop screen: the Video, Subtitles, and Storyboard (JSON) buttons, a line saying what the video will be, and the Download video button.',
    caption: 'Pick a file type, check the line beside the button, then download. Everything is made in your browser.',
  },
] as const;

/** Sentence ends: `.`, `!`, or `?` followed by whitespace or the end of the text. */
const sentenceCount = (text: string): number => (text.match(/[.!?](?=\s|$)/g) ?? []).length;

describe('GUIDE_IMAGES', () => {
  it('holds the eight images of the definition, in order, with matching files, sizes, alt texts, and captions', () => {
    expect(
      GUIDE_IMAGES.map(({ id, file, width, height, alt, caption }) => ({ id, file, width, height, alt, caption })),
    ).toEqual(EXPECTED.map((entry) => ({ ...entry, file: `${entry.id}.png` })));
  });

  it('uses lower-case kebab-case PNG file names, each once', () => {
    const files = GUIDE_IMAGES.map((image) => image.file);
    for (const file of files) expect(file).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*\.png$/);
    expect(new Set(files).size).toBe(files.length);
  });

  it('gives every image an alt text of one or two sentences, at most 250 code points', () => {
    for (const image of GUIDE_IMAGES) {
      expect([...image.alt].length, image.id).toBeLessThanOrEqual(250);
      expect(image.alt.trim(), image.id).toBe(image.alt);
      expect(image.alt, image.id).toMatch(/[.!?]$/);
      expect(sentenceCount(image.alt), image.id).toBeGreaterThanOrEqual(1);
      expect(sentenceCount(image.alt), image.id).toBeLessThanOrEqual(2);
      expect(image.caption.trim().length, image.id).toBeGreaterThan(0);
    }
  });

  it('finds an image by its file name', () => {
    expect(guideImageByFile('presenting.png')?.id).toBe('presenting');
    expect(guideImageByFile('missing.png')).toBeUndefined();
  });
});

describe('guideImageUrl and displaySize', () => {
  it('builds a base-relative ./guide/<file> URL', () => {
    expect(GUIDE_IMAGE_DIR).toBe('guide');
    expect(guideImageUrl('scene-styles.png')).toBe('./guide/scene-styles.png');
    for (const image of GUIDE_IMAGES) expect(guideImageUrl(image.file)).toBe(`./guide/${image.file}`);
  });

  it('halves each pixel side', () => {
    expect(displaySize({ width: 912, height: 520 })).toEqual({ width: 456, height: 260 });
    expect(displaySize(GUIDE_IMAGES.find((image) => image.id === 'download-panel')!)).toEqual({
      width: 382,
      height: 118,
    });
    for (const image of GUIDE_IMAGES) {
      const size = displaySize(image);
      expect(size.width * 2).toBe(image.width);
      expect(size.height * 2).toBe(image.height);
      expect(Number.isInteger(size.width) && Number.isInteger(size.height)).toBe(true);
    }
  });
});

describe('GUIDE_LAYOUTS', () => {
  it('has one entry per image with one tile per capture', () => {
    expect(Object.keys(GUIDE_LAYOUTS).sort()).toEqual(GUIDE_IMAGES.map((image) => image.id).sort());
    for (const image of GUIDE_IMAGES) {
      expect(GUIDE_LAYOUTS[image.id].tiles.length, image.id).toBe(image.captures.length);
    }
  });
});

describe('committed Guide_Image_Set', () => {
  it('passes the Guide_Image_Checker for the files under public/guide/', () => {
    const dir = join(root, 'public', GUIDE_IMAGE_DIR);
    const files = new Map<string, Uint8Array>(
      readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => [entry.name, new Uint8Array(readFileSync(join(dir, entry.name)))]),
    );
    expect(checkGuideImages(GUIDE_IMAGES, files).map(formatGuideImageProblem)).toEqual([]);
  });
});

describe('src/content/guideImages.ts source', () => {
  it('imports no node: module', () => {
    const source = readFileSync(join(root, 'src/content/guideImages.ts'), 'utf8');
    expect(source).not.toMatch(/from\s+['"]node:/);
    expect(source).not.toMatch(/(import|require)\s*\(\s*['"]node:/);
  });
});
