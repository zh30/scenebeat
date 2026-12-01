// Feature: scenebeat-install-showcase, Property 102: Precache exclusion
// For any build file map made from the passing fixture plus a `sw.js` whose
// precache list mixes App_Shell URLs (which exist in the map) with generated
// URLs under `screenshots/` and `og-image.png`, each with or without a leading
// `./` and possibly repeated, `checkBuild` returns exactly one `precached but
// excluded from the App_Shell` problem for each distinct excluded URL (after
// dropping `./`), none for any other URL, and its remaining problems equal
// those of the same build without the excluded URLs.
// **Validates: Requirements 7.4, 7.6, 7.7**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { type BuildFiles, checkBuild } from '../../scripts/check-pwa-build';
import { encodePngHeader } from '../../scripts/png';
import { GUIDE_IMAGES } from '../../src/content/guideImages';
import { precacheUrlListArb } from './arbitraries';

const DESCRIPTION =
  'Paste a podcast or video transcript and SceneBeat turns it into animated scenes: big numbers, quotes, ' +
  'timelines, and keyword highlights. Present them full screen or export a silent video, SRT or WebVTT ' +
  'subtitles, and storyboard JSON. It runs in your browser and works offline; nothing is uploaded.';

const MANIFEST = {
  id: './',
  start_url: './',
  scope: './',
  description: DESCRIPTION,
  icons: [{ src: './icons/icon-192.png' }, { src: './icons/icon-512.png' }],
  screenshots: [
    { src: './screenshots/wide-1.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Transcript turned into scenes' },
    { src: './screenshots/wide-2.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Big number scene in the Player' },
    { src: './screenshots/narrow-1.png', sizes: '750x1334', type: 'image/png', form_factor: 'narrow', label: 'Preview on a phone' },
  ],
  shortcuts: [{ url: './?action=new', icons: [{ src: './icons/icon-192.png' }] }],
  share_target: { action: './', method: 'GET' },
};

const INDEX_HTML =
  '<!doctype html><html><head>' +
  '<link rel="icon" href="./favicon.svg">' +
  '<link rel="manifest" href="./manifest.webmanifest">' +
  '<script type="module" src="./assets/index-abc.js"></script>' +
  '<link rel="stylesheet" href="./assets/index-abc.css">' +
  '</head><body></body></html>';

const EXCLUSION = 'sw.js: precached but excluded from the App_Shell: ';

function png(width: number, height: number): Uint8Array {
  return new Uint8Array(encodePngHeader(width, height));
}

function swFor(urls: readonly string[]): string {
  const guide = GUIDE_IMAGES.map((g) => `guide/${g.file}`);
  const entries = [...urls, ...guide, 'manifest.webmanifest'].map((url, i) => `{url:"${url}",revision:"r${i}"}`);
  return `define(["./workbox-1234"],function(s){s.precacheAndRoute([${entries.join(',')}],{});});`;
}

function buildWith(urls: readonly string[]): BuildFiles {
  return new Map<string, string | Uint8Array>([
    ['index.html', INDEX_HTML],
    ['manifest.webmanifest', JSON.stringify(MANIFEST)],
    ['sw.js', swFor(urls)],
    ['workbox-1234.js', 'self.workbox=1;'],
    ['assets/index-abc.js', 'console.log(1);'],
    ['assets/index-abc.css', 'body{color:red}'],
    ['icons/icon-192.png', new Uint8Array([0x89, 0x50])],
    ['icons/icon-512.png', new Uint8Array([0x89, 0x50])],
    ['favicon.svg', '<svg/>'],
    ['screenshots/wide-1.png', png(1280, 720)],
    ['screenshots/wide-2.png', png(1280, 720)],
    ['screenshots/narrow-1.png', png(750, 1334)],
    ...GUIDE_IMAGES.map((g): [string, Uint8Array] => [`guide/${g.file}`, png(g.width, g.height)]),
  ]);
}

function normalise(url: string): string {
  let u = url;
  while (u.startsWith('./')) u = u.slice(2);
  return u;
}

function isExcluded(url: string): boolean {
  const u = normalise(url);
  return u.startsWith('screenshots/') || u === 'og-image.png';
}

describe('Property 102: Precache exclusion', () => {
  it('reports one exclusion problem per distinct excluded URL and leaves the other problems unchanged', () => {
    fc.assert(
      fc.property(precacheUrlListArb(), (urls) => {
        const problems = checkBuild(buildWith(urls));

        const expected: string[] = [];
        for (const url of urls) {
          const u = normalise(url);
          if (isExcluded(u) && !expected.includes(u)) expected.push(u);
        }
        const exclusions = problems.filter((p) => p.startsWith(EXCLUSION)).map((p) => p.slice(EXCLUSION.length));
        expect(exclusions).toEqual(expected);

        const rest = problems.filter((p) => !p.startsWith(EXCLUSION));
        expect(rest).toEqual(checkBuild(buildWith(urls.filter((url) => !isExcluded(url)))));
        expect(rest).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
