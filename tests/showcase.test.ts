// The Showcase_Definition against the spec tables, the manifest, and the committed files.
// (captureViewport is covered in tests/appStates.test.ts.)

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkScreenshots } from '../scripts/screenshotRules.ts';
import { LAYOUTS } from '../scripts/screenshots/layouts.ts';
import { MANIFEST } from '../src/pwa/manifest.ts';
import { SHOWCASE, SHOWCASE_FORMAT, showcaseFileName, showcaseScreenshots } from '../src/pwa/showcase.ts';

const root = resolve(__dirname, '..');
const publicDir = join(root, 'public');

/** Every file under `dir`, keyed by its path relative to `public/` with '/' separators. */
function filesOf(dir: string, into = new Map<string, Uint8Array>()): Map<string, Uint8Array> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesOf(path, into);
    else into.set(relative(publicDir, path).split('\\').join('/'), new Uint8Array(readFileSync(path)));
  }
  return into;
}

/** Criteria 2.1 and 2.2: id, file name, Form_Factor, Headline, Subline, in order. */
const TABLE = [
  ['W1', 'wide-1-instant', 'wide', 'Paste a transcript. Get animated scenes.',
    'SceneBeat splits it into scenes and picks a style for each sentence.'],
  ['W2', 'wide-2-styles', 'wide', 'Four scene styles, chosen for you',
    'Big numbers, quotes, timelines, and keyword highlights.'],
  ['W3', 'wide-3-present', 'wide', 'Present full screen', 'Step through scenes with arrow keys or a clicker.'],
  ['W4', 'wide-4-export', 'wide', 'Export video, subtitles, and JSON',
    'MP4 or WebM, SRT or WebVTT, and the storyboard. Made on your device.'],
  ['N1', 'narrow-1-instant', 'narrow', 'Paste text. Get scenes.', 'Animated scenes for Reels, Shorts, and TikTok.'],
  ['N2', 'narrow-2-styles', 'narrow', 'Four scene styles',
    'Each sentence gets a big number, quote, timeline, or keyword scene.'],
  ['N3', 'narrow-3-offline', 'narrow', 'Works offline. Nothing uploaded.',
    'Install it, and your transcript never leaves your phone.'],
] as const;

describe('Showcase_Definition', () => {
  it('matches the tables of criteria 2.1 and 2.2 in order (1.1, 2.1, 2.2)', () => {
    expect(SHOWCASE.map((e) => [e.id, e.name, e.formFactor, e.headline, e.subline])).toEqual(TABLE);
  });

  it('keeps Headlines within 40 and Sublines within 75 characters (2.4)', () => {
    for (const e of SHOWCASE) {
      expect(e.headline.length, e.id).toBeLessThanOrEqual(40);
      expect(e.subline.length, e.id).toBeLessThanOrEqual(75);
    }
  });

  it('gives every entry a non-blank, unique label of at most 120 characters (1.4)', () => {
    for (const e of SHOWCASE) {
      expect(e.label.trim(), e.id).not.toBe('');
      expect(e.label.length, e.id).toBeLessThanOrEqual(120);
    }
    expect(new Set(SHOWCASE.map((e) => e.label)).size).toBe(SHOWCASE.length);
  });

  it('has one App_State per capture slot of its layout', () => {
    for (const e of SHOWCASE) expect(e.captures.length, e.id).toBe(LAYOUTS[e.layout].slots.length);
  });
});

describe('manifest screenshots', () => {
  it('equal showcaseScreenshots() (1.5)', () => {
    expect(MANIFEST.screenshots).toEqual(showcaseScreenshots());
  });

  it('use relative ./screenshots/ URLs whose extension and type follow SHOWCASE_FORMAT (1.2, 1.3)', () => {
    const ext = SHOWCASE_FORMAT === 'png' ? 'png' : 'jpg';
    const type = SHOWCASE_FORMAT === 'png' ? 'image/png' : 'image/jpeg';
    MANIFEST.screenshots.forEach((s, i) => {
      expect(s.src).toMatch(/^\.\/screenshots\/[a-z0-9-]+\.(png|jpg)$/);
      expect(s.src).toBe(`./screenshots/${SHOWCASE[i]!.name}.${ext}`);
      expect(s.type).toBe(type);
      expect(s.sizes).toBe(s.form_factor === 'wide' ? '1280x720' : '750x1334');
    });
  });

  it('pass the Screenshot_Checker against the committed files of public/ (8.3)', () => {
    expect(checkScreenshots(MANIFEST.screenshots, filesOf(publicDir))).toEqual([]);
  });

  it('are exactly the files under public/screenshots/ (1.6)', () => {
    const committed = readdirSync(join(publicDir, 'screenshots')).sort();
    expect(committed).toEqual(SHOWCASE.map((e) => showcaseFileName(e)).sort());
  });
});
