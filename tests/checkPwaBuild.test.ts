import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type BuildFiles,
  builtManifestUrls,
  checkBuild,
  cssUrls,
  htmlUrls,
  isRootAbsolute,
  main,
  precacheUrls,
  readBuildDir,
} from '../scripts/check-pwa-build';
import { encodePngHeader } from '../scripts/png';
import { GUIDE_IMAGES } from '../src/content/guideImages';

/** Requirements criterion 4.4 of scenebeat-install-showcase (297 characters). */
const DESCRIPTION =
  'Paste a podcast or video transcript and SceneBeat turns it into animated scenes: big numbers, quotes, ' +
  'timelines, and keyword highlights. Present them full screen or export a silent video, SRT or WebVTT ' +
  'subtitles, and storyboard JSON. It runs in your browser and works offline; nothing is uploaded.';

const SCREENSHOTS = [
  { src: './screenshots/wide-1.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Transcript turned into scenes' },
  { src: './screenshots/wide-2.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Big number scene in the Player' },
  { src: './screenshots/narrow-1.png', sizes: '750x1334', type: 'image/png', form_factor: 'narrow', label: 'Preview on a phone' },
];

const MANIFEST = {
  id: './',
  start_url: './',
  scope: './',
  description: DESCRIPTION,
  icons: [{ src: './icons/icon-192.png' }, { src: './icons/icon-512.png' }],
  screenshots: SCREENSHOTS,
  shortcuts: [{ url: './?action=new', icons: [{ src: './icons/icon-192.png' }] }],
  share_target: { action: './', method: 'GET' },
};

function png(width: number, height: number): Uint8Array {
  return new Uint8Array(encodePngHeader(width, height));
}

const INDEX_HTML =
  '<!doctype html><html><head>' +
  '<link rel="icon" href="./favicon.svg">' +
  '<link rel="manifest" href="./manifest.webmanifest">' +
  '<script type="module" src="./assets/index-abc.js"></script>' +
  '<link rel="stylesheet" href="./assets/index-abc.css">' +
  '</head><body><a href="#main">Skip</a></body></html>';

const SW_JS =
  'define(["./workbox-1234"],function(s){s.precacheAndRoute([' +
  '{url:"index.html",revision:"a"},' +
  '{url:"assets/index-abc.js",revision:null},' +
  '{url:"assets/index-abc.css",revision:null},' +
  '{url:"icons/icon-192.png",revision:"b"},' +
  '{url:"icons/icon-512.png",revision:"c"},' +
  GUIDE_IMAGES.map((g, i) => `{url:"guide/${g.file}",revision:"g${i}"},`).join('') +
  '{url:"manifest.webmanifest",revision:"d"}' +
  '],{});s.registerRoute(new s.NavigationRoute(s.createHandlerBoundToURL("index.html")))});';

function passingBuild(): BuildFiles {
  return new Map<string, string | Uint8Array>([
    ['index.html', INDEX_HTML],
    ['manifest.webmanifest', JSON.stringify(MANIFEST)],
    ['sw.js', SW_JS],
    ['workbox-1234.js', 'self.workbox=1;'],
    ['assets/index-abc.js', 'console.log(1);'],
    ['assets/index-abc.css', 'body{background:url(./bg.png)}'],
    ['icons/icon-192.png', new Uint8Array([0x89, 0x50])],
    ['icons/icon-512.png', new Uint8Array([0x89, 0x50])],
    ['favicon.svg', '<svg/>'],
    ['screenshots/wide-1.png', png(1280, 720)],
    ['screenshots/wide-2.png', png(1280, 720)],
    ['screenshots/narrow-1.png', png(750, 1334)],
    ...GUIDE_IMAGES.map((g): [string, Uint8Array] => [`guide/${g.file}`, png(g.width, g.height)]),
  ]);
}

function withManifest(changes: Record<string, unknown>, drop: string[] = []): BuildFiles {
  const m: Record<string, unknown> = { ...MANIFEST, ...changes };
  for (const key of drop) delete m[key];
  return withFile('manifest.webmanifest', JSON.stringify(m));
}

function withPrecached(url: string): BuildFiles {
  return withFile('sw.js', SW_JS.replace('{url:"manifest.webmanifest"', `{url:"${url}",revision:"e"},{url:"manifest.webmanifest"`));
}

function withFile(path: string, content: string | Uint8Array): BuildFiles {
  const files = passingBuild();
  files.set(path, content);
  return files;
}

function without(path: string): BuildFiles {
  const files = passingBuild();
  files.delete(path);
  return files;
}

describe('checkBuild', () => {
  it('passes a complete build with relative URLs', () => {
    expect(checkBuild(passingBuild())).toEqual([]);
  });

  it('accepts text given as bytes', () => {
    const files = passingBuild();
    for (const [k, v] of files) if (typeof v === 'string') files.set(k, new TextEncoder().encode(v));
    expect(checkBuild(files)).toEqual([]);
  });

  it('reports a missing sw.js', () => {
    expect(checkBuild(without('sw.js'))).toContain('missing required file: sw.js');
  });

  it('reports a missing workbox runtime', () => {
    expect(checkBuild(without('workbox-1234.js'))).toEqual(['missing required file: workbox-*.js']);
  });

  it('reports missing index.html and manifest', () => {
    const files = without('index.html');
    files.delete('manifest.webmanifest');
    const problems = checkBuild(files);
    expect(problems).toContain('missing required file: index.html');
    expect(problems).toContain('missing required file: manifest.webmanifest');
  });

  it('reports an unprecached bundle', () => {
    expect(checkBuild(withFile('assets/extra-def.js', 'x'))).toEqual([
      'not precached by sw.js: assets/extra-def.js',
    ]);
  });

  it('reports an unprecached icon', () => {
    expect(checkBuild(withFile('icons/apple-touch-icon-180.png', new Uint8Array([1])))).toEqual([
      'not precached by sw.js: icons/apple-touch-icon-180.png',
    ]);
  });

  it('accepts precache URLs written with a leading ./', () => {
    const files = withFile('sw.js', SW_JS.replace(/url:"/g, 'url:"./'));
    expect(checkBuild(files)).toEqual([]);
  });

  it('reports an sw.js without precache entries', () => {
    const problems = checkBuild(withFile('sw.js', 'self.x=1;'));
    expect(problems).toContain('sw.js: no precache entries found');
  });

  it('reports a root-absolute precache URL', () => {
    const files = withFile('sw.js', SW_JS.replace('url:"index.html"', 'url:"/index.html"'));
    expect(checkBuild(files)).toEqual([
      'not precached by sw.js: index.html',
      'sw.js: root-absolute precache URL: /index.html',
    ]);
  });

  it('reports a root-absolute src in index.html', () => {
    const files = withFile('index.html', INDEX_HTML.replace('src="./assets/index-abc.js"', 'src="/assets/index-abc.js"'));
    expect(checkBuild(files)).toEqual(['index.html: root-absolute URL: /assets/index-abc.js']);
  });

  it('reports url(/…) in CSS', () => {
    const files = withFile('assets/index-abc.css', 'body{background:url("/bg.png")}');
    expect(checkBuild(files)).toEqual(['assets/index-abc.css: root-absolute url(): /bg.png']);
  });

  it('reports a root-absolute manifest URL', () => {
    const files = withFile('manifest.webmanifest', JSON.stringify({ ...MANIFEST, start_url: '/' }));
    expect(checkBuild(files)).toEqual(['manifest.webmanifest: root-absolute URL: /']);
  });

  it('reports a root-absolute shortcut icon in the manifest', () => {
    const m = { ...MANIFEST, shortcuts: [{ url: './?action=new', icons: [{ src: '/icons/icon-192.png' }] }] };
    expect(checkBuild(withFile('manifest.webmanifest', JSON.stringify(m)))).toEqual([
      'manifest.webmanifest: root-absolute URL: /icons/icon-192.png',
    ]);
  });

  it('reports an invalid manifest without throwing', () => {
    expect(checkBuild(withFile('manifest.webmanifest', '{not json'))).toEqual([
      'manifest.webmanifest: not valid JSON',
    ]);
  });

  it('reports a precached screenshot, with or without ./', () => {
    expect(checkBuild(withPrecached('screenshots/wide-1.png'))).toEqual([
      'sw.js: precached but excluded from the App_Shell: screenshots/wide-1.png',
    ]);
    expect(checkBuild(withPrecached('./screenshots/wide-1.png'))).toEqual([
      'sw.js: precached but excluded from the App_Shell: screenshots/wide-1.png',
    ]);
  });

  it('reports a precached og-image.png', () => {
    expect(checkBuild(withPrecached('og-image.png'))).toEqual([
      'sw.js: precached but excluded from the App_Shell: og-image.png',
    ]);
  });

  it('reports a missing screenshot file', () => {
    expect(checkBuild(without('screenshots/wide-2.png'))).toEqual([
      'manifest.webmanifest: screenshot ./screenshots/wide-2.png: [missing-file] file screenshots/wide-2.png is missing',
    ]);
  });

  it('reports a screenshot whose IHDR size differs from sizes', () => {
    expect(checkBuild(withFile('screenshots/narrow-1.png', png(720, 1280)))).toEqual([
      'manifest.webmanifest: screenshot ./screenshots/narrow-1.png: [sizes] file is 720x1280, declared 750x1334',
    ]);
  });

  it('accepts a description of 324 characters and reports one of 325', () => {
    expect(checkBuild(withManifest({ description: 'a'.repeat(324) }))).toEqual([]);
    expect(checkBuild(withManifest({ description: 'a'.repeat(325) }))).toEqual([
      'manifest.webmanifest: description has 325 characters, more than 324',
    ]);
  });

  it('reports a missing description', () => {
    expect(checkBuild(withManifest({}, ['description']))).toEqual(['manifest.webmanifest: description is missing']);
  });

  it('reports a screenshots value that is a string', () => {
    expect(checkBuild(withManifest({ screenshots: './screenshots/wide-1.png' }))).toEqual([
      'manifest.webmanifest: screenshot screenshots: [not-a-list] screenshots is "./screenshots/wide-1.png", not a list',
      'manifest.webmanifest: screenshot wide: [form-factor-missing] no screenshot has form_factor "wide"',
      'manifest.webmanifest: screenshot narrow: [form-factor-missing] no screenshot has form_factor "narrow"',
    ]);
  });

  it('reports a Guide_Image missing from the precache', () => {
    const [first] = GUIDE_IMAGES;
    const files = withFile('sw.js', SW_JS.replace(`{url:"guide/${first.file}",revision:"g0"},`, ''));
    expect(checkBuild(files)).toEqual([`sw.js: Guide_Image not precached: guide/${first.file}`]);
  });

  it('reports a missing guide file', () => {
    const last = GUIDE_IMAGES[GUIDE_IMAGES.length - 1];
    expect(checkBuild(without(`guide/${last.file}`))).toEqual([`guide/${last.file}: [missing-file] file not found`]);
  });

  it('reports a guide file of the wrong size', () => {
    const [first] = GUIDE_IMAGES;
    expect(checkBuild(withFile(`guide/${first.file}`, png(first.width + 2, first.height)))).toEqual([
      `guide/${first.file}: [size] expected ${first.width}x${first.height}, found ${first.width + 2}x${first.height}`,
    ]);
  });

  it('reports an extra file in dist/guide/', () => {
    expect(checkBuild(withFile('guide/stray.png', png(100, 100)))).toEqual([
      'guide/stray.png: [extra-file] file is not in the Guide_Image definition',
    ]);
  });

  it('reports a Guide_Image_Set over 2 MiB with a custom definition', () => {
    const specs = ['a.png', 'b.png', 'c.png', 'd.png', 'e.png'].map((file) => ({ file, width: 100, height: 100 }));
    const files = passingBuild();
    for (const key of [...files.keys()]) if (key.startsWith('guide/')) files.delete(key);
    const entries: string[] = [];
    for (const spec of specs) {
      const bytes = new Uint8Array(500_000);
      bytes.set(png(spec.width, spec.height));
      files.set(`guide/${spec.file}`, bytes);
      entries.push(`{url:"guide/${spec.file}",revision:"x"},`);
    }
    files.set('sw.js', SW_JS.replace('{url:"manifest.webmanifest"', `${entries.join('')}{url:"manifest.webmanifest"`));
    expect(checkBuild(files, { guideImages: specs })).toEqual([
      'guide/set: [total-size] Guide_Image_Set totals 2500000 bytes, more than 2097152',
    ]);
  });
});

describe('URL extractors', () => {
  it('isRootAbsolute', () => {
    expect(isRootAbsolute('/x')).toBe(true);
    expect(isRootAbsolute('//cdn.test/x')).toBe(true);
    expect(isRootAbsolute(' /x')).toBe(true);
    expect(isRootAbsolute('./x')).toBe(false);
    expect(isRootAbsolute('x')).toBe(false);
    expect(isRootAbsolute('https://a.test/x')).toBe(false);
    expect(isRootAbsolute('#top')).toBe(false);
    expect(isRootAbsolute('data:image/svg+xml,<svg/>')).toBe(false);
  });

  it('precacheUrls reads every url entry', () => {
    expect(precacheUrls('[{url:"a.js",revision:null},{ url : \'b.css\' }]')).toEqual(['a.js', 'b.css']);
  });

  it('htmlUrls reads quoted and unquoted src and href', () => {
    expect(htmlUrls('<img src="a.png"><a href=\'b\'></a><link HREF=/c.css>')).toEqual(['a.png', 'b', '/c.css']);
  });

  it('cssUrls reads quoted and unquoted url()', () => {
    expect(cssUrls('a{b:url(x.png)}c{d:url( "/y.png" )}e{f:url(\'z\')}')).toEqual(['x.png', '/y.png', 'z']);
  });

  it('builtManifestUrls reads every URL field and tolerates bad shapes', () => {
    expect(builtManifestUrls(MANIFEST)).toEqual([
      './',
      './',
      './',
      './icons/icon-192.png',
      './icons/icon-512.png',
      './screenshots/wide-1.png',
      './screenshots/wide-2.png',
      './screenshots/narrow-1.png',
      './?action=new',
      './icons/icon-192.png',
      './',
    ]);
    expect(builtManifestUrls(null)).toEqual([]);
    expect(builtManifestUrls([1])).toEqual([]);
    expect(builtManifestUrls({ icons: 'x', shortcuts: [null, { icons: 5 }], share_target: null })).toEqual([]);
  });
});

describe('readBuildDir and main', () => {
  let dir: string | null = null;

  afterEach(() => {
    if (dir !== null) rmSync(dir, { recursive: true, force: true });
    dir = null;
    vi.restoreAllMocks();
  });

  function writeBuild(files: BuildFiles): string {
    dir = mkdtempSync(join(tmpdir(), 'scenebeat-check-'));
    for (const [path, content] of files) {
      const full = join(dir, ...path.split('/'));
      mkdirSync(join(full, '..'), { recursive: true });
      writeFileSync(full, content);
    }
    return dir;
  }

  it('readBuildDir maps nested files with forward slashes', () => {
    const d = writeBuild(passingBuild());
    const files = readBuildDir(d);
    expect([...files.keys()].sort()).toEqual([...passingBuild().keys()].sort());
    expect(checkBuild(files)).toEqual([]);
  });

  it('main returns 0 for a passing build', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(main([writeBuild(passingBuild())])).toBe(0);
    expect(log).toHaveBeenCalled();
  });

  it('main returns 1 and prints problems for a failing build', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(main([writeBuild(without('sw.js'))])).toBe(1);
    expect(err.mock.calls.flat().join('\n')).toContain('missing required file: sw.js');
  });

  it('main returns 1 when the directory is missing', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(main([join(tmpdir(), 'scenebeat-does-not-exist-' + process.pid)])).toBe(1);
    expect(err).toHaveBeenCalled();
  });
});
