import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_DESCRIPTION, MANIFEST, THEME_COLOR } from '../src/pwa/manifest';
import { showcaseScreenshots } from '../src/pwa/showcase';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

function metaDescription(html: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/\bname\s*=\s*["']description["']/i.test(tag)) {
      return /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    }
  }
  return undefined;
}

/** The `content` of the first `<meta>` whose `attr` equals `key`. */
function metaContent(html: string, attr: 'name' | 'property', key: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const m = new RegExp(`\\b${attr}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag);
    if (m?.[1] === key) return /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1];
  }
  return undefined;
}

/** Text of criterion 4.4 of the scenebeat-install-showcase spec. */
const CRITERION_4_4 =
  'Paste a podcast or video transcript and SceneBeat turns it into animated scenes: big numbers, quotes, ' +
  'timelines, and keyword highlights. Present them full screen or export a silent video, SRT or WebVTT ' +
  'subtitles, and storyboard JSON. It runs in your browser and works offline; nothing is uploaded.';

const ICON_192 = { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' };

describe('MANIFEST (Requirement 1)', () => {
  it('names the app and mirrors the index.html description', () => {
    expect(MANIFEST.name).toBe('SceneBeat');
    expect(MANIFEST.short_name).toBe('SceneBeat');
    const description = metaDescription(read('index.html'));
    expect(description).toBeDefined();
    expect(APP_DESCRIPTION).toBe(description);
    expect(MANIFEST.description).toBe(APP_DESCRIPTION);
  });

  it('uses relative id, start_url, and scope that resolve to the base', () => {
    expect(MANIFEST.id).toBe('./');
    expect(MANIFEST.start_url).toBe('./');
    expect(MANIFEST.scope).toBe('./');
    const manifestUrl = 'https://example.test/scenebeat/manifest.webmanifest';
    const start = new URL(MANIFEST.start_url, manifestUrl).href;
    expect(start).toBe('https://example.test/scenebeat/');
    expect(new URL(MANIFEST.scope, manifestUrl).href).toBe('https://example.test/scenebeat/');
    expect(new URL(MANIFEST.id, start).href).toBe('https://example.test/scenebeat/');
  });

  it('sets display, colours, orientation, language, and categories', () => {
    expect(MANIFEST.display).toBe('standalone');
    expect(MANIFEST.display_override).toEqual(['window-controls-overlay', 'standalone']);
    expect(THEME_COLOR).toBe('#121110');
    expect(MANIFEST.theme_color).toBe(THEME_COLOR);
    expect(MANIFEST.background_color).toBe(THEME_COLOR);
    expect(read('src/styles/app.css')).toMatch(/--sb-bg:\s*#121110\s*;/i);
    expect(MANIFEST.orientation).toBe('any');
    expect(MANIFEST.lang).toBe('en');
    expect(MANIFEST.dir).toBe('ltr');
    expect(MANIFEST.categories).toEqual(['productivity', 'utilities']);
  });

  it('lists the icons with src, sizes, type, and purpose', () => {
    expect(MANIFEST.icons).toEqual([
      { ...ICON_192, purpose: 'any' },
      { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: './icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
  });

  it('lists the Showcase_Set screenshots from the Showcase_Definition', () => {
    expect(MANIFEST.screenshots).toEqual(showcaseScreenshots());
    for (const s of MANIFEST.screenshots) expect(s.label.trim()).not.toBe('');
  });
});

describe('App_Description (scenebeat-install-showcase Requirement 4)', () => {
  const html = read('index.html');

  it('has between 250 and 310 code points (criteria 4.1)', () => {
    const length = [...APP_DESCRIPTION].length;
    expect(length).toBeGreaterThanOrEqual(250);
    expect(length).toBeLessThanOrEqual(310);
  });

  it('equals the text of criterion 4.4', () => {
    expect(APP_DESCRIPTION).toBe(CRITERION_4_4);
  });

  it('states the pitch in a first sentence of at most 160 characters (criterion 4.3)', () => {
    const first = /^[^.!?]*[.!?]/.exec(APP_DESCRIPTION)?.[0];
    expect(first).toBeDefined();
    expect([...first!].length).toBeLessThanOrEqual(160);
    expect(first).toContain('transcript');
    expect(first).toContain('animated scenes');
  });

  it('mentions the scene types, presenting, exports, and privacy (criterion 4.2)', () => {
    for (const phrase of [
      'big numbers', 'quotes', 'timelines', 'keyword highlights', 'full screen', 'video', 'subtitles',
      'storyboard JSON', 'browser', 'offline', 'nothing is uploaded',
    ]) {
      expect(APP_DESCRIPTION).toContain(phrase);
    }
  });

  it('is the content of the three description meta tags (criterion 4.5)', () => {
    expect(metaContent(html, 'name', 'description')).toBe(APP_DESCRIPTION);
    expect(metaContent(html, 'property', 'og:description')).toBe(APP_DESCRIPTION);
    expect(metaContent(html, 'name', 'twitter:description')).toBe(APP_DESCRIPTION);
  });

  it('leaves the titles and image alt texts unchanged (criterion 4.6)', () => {
    const title = 'SceneBeat · Turn a transcript into an animated storyboard';
    const alt =
      'SceneBeat: turn a transcript into an animated storyboard with big number, keyword, quote and timeline scenes.';
    expect(metaContent(html, 'property', 'og:title')).toBe(title);
    expect(metaContent(html, 'name', 'twitter:title')).toBe(title);
    expect(metaContent(html, 'property', 'og:image:alt')).toBe(alt);
    expect(metaContent(html, 'name', 'twitter:image:alt')).toBe(alt);
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe('SceneBeat · Transcript to animated storyboard');
  });
});

describe('MANIFEST OS integration (Requirements 14.1, 15.1, 16.1)', () => {
  it('declares the two shortcuts with the 192x192 icon', () => {
    expect(MANIFEST.shortcuts).toEqual([
      { name: 'New transcript', url: './?action=new', icons: [ICON_192] },
      { name: 'Load sample', url: './?action=sample', icons: [ICON_192] },
    ]);
  });

  it('declares a GET share target at the base', () => {
    expect(MANIFEST.share_target).toEqual({
      action: './',
      method: 'GET',
      enctype: 'application/x-www-form-urlencoded',
      params: { title: 'title', text: 'text', url: 'url' },
    });
  });

  it('declares launch_handler focus-existing', () => {
    expect(MANIFEST.launch_handler).toEqual({ client_mode: 'focus-existing' });
  });
});

describe('MANIFEST scope boundaries (Requirement 18.5)', () => {
  it('has no file_handlers or protocol_handlers', () => {
    expect(MANIFEST).not.toHaveProperty('file_handlers');
    expect(MANIFEST).not.toHaveProperty('protocol_handlers');
  });

  it('has exactly the designed top-level fields', () => {
    expect(Object.keys(MANIFEST).sort()).toEqual(
      [
        'name', 'short_name', 'description', 'id', 'start_url', 'scope', 'display', 'display_override',
        'theme_color', 'background_color', 'orientation', 'lang', 'dir', 'categories', 'icons',
        'screenshots', 'shortcuts', 'share_target', 'launch_handler',
      ].sort(),
    );
  });
});
