import { describe, expect, it } from 'vitest';
import { encodePngHeader } from '../scripts/png';
import {
  DESCRIPTION_LIMIT,
  MAX_SCREENSHOT_BYTES,
  checkDescription,
  checkScreenshots,
  formatScreenshotProblem,
  isBaseRelativeUrl,
  parseSizes,
} from '../scripts/screenshotRules';

type Entry = Record<string, unknown>;

function entry(form: 'wide' | 'narrow', n: number, width: number, height: number): Entry {
  return {
    src: `./screenshots/${form}-${n}.png`,
    sizes: `${width}x${height}`,
    type: 'image/png',
    form_factor: form,
    label: `${form} screenshot ${n}`,
  };
}

/** Four wide (1280x720) and three narrow (750x1334) entries with matching header-only PNG files. */
function validSet(): { entries: Entry[]; files: Map<string, Uint8Array> } {
  const entries: Entry[] = [
    ...[1, 2, 3, 4].map((n) => entry('wide', n, 1280, 720)),
    ...[1, 2, 3].map((n) => entry('narrow', n, 750, 1334)),
  ];
  const files = new Map<string, Uint8Array>();
  for (const e of entries) {
    const [width, height] = String(e.sizes).split('x').map(Number);
    files.set(String(e.src).slice(2), encodePngHeader(width, height));
  }
  return { entries, files };
}

const pairs = (entries: unknown, files: ReadonlyMap<string, Uint8Array>) =>
  checkScreenshots(entries, files).map(({ subject, rule }) => ({ subject, rule }));

const W1 = './screenshots/wide-1.png';
const W2 = './screenshots/wide-2.png';

describe('checkScreenshots', () => {
  it('accepts four wide and three narrow screenshots', () => {
    const { entries, files } = validSet();
    expect(checkScreenshots(entries, files)).toEqual([]);
  });

  it('not-a-list: reports the list and both missing form factors', () => {
    expect(pairs({}, new Map())).toEqual([
      { subject: 'screenshots', rule: 'not-a-list' },
      { subject: 'wide', rule: 'form-factor-missing' },
      { subject: 'narrow', rule: 'form-factor-missing' },
    ]);
  });

  it('entry: a non-object entry', () => {
    const { entries, files } = validSet();
    expect(pairs([...entries, null], files)).toEqual([{ subject: '#7', rule: 'entry' }]);
  });

  it('form-factor: an unknown form_factor', () => {
    const { entries, files } = validSet();
    entries[0].form_factor = 'desktop';
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'form-factor' }]);
  });

  it('type: an unsupported type', () => {
    const { entries, files } = validSet();
    entries[0].type = 'image/webp';
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'type' }]);
  });

  it('label: a whitespace-only label', () => {
    const { entries, files } = validSet();
    entries[0].label = '   ';
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'label' }]);
  });

  it('src: a root-absolute src, with the file rules skipped', () => {
    const { entries, files } = validSet();
    entries[0].src = '/screenshots/wide-1.png';
    expect(pairs(entries, files)).toEqual([{ subject: '/screenshots/wide-1.png', rule: 'src' }]);
  });

  it('src: a missing src uses the index as subject', () => {
    const { entries, files } = validSet();
    delete entries[0].src;
    expect(pairs(entries, files)).toEqual([{ subject: '#0', rule: 'src' }]);
  });

  it('missing-file: no file for a valid src', () => {
    const { entries, files } = validSet();
    files.delete('screenshots/wide-1.png');
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'missing-file' }]);
  });

  it('format: a PNG declared as image/jpeg', () => {
    const { entries, files } = validSet();
    entries[0].type = 'image/jpeg';
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'format' }]);
  });

  it('format: bytes that are neither PNG nor JPEG', () => {
    const { entries, files } = validSet();
    files.set('screenshots/wide-1.png', new Uint8Array([1, 2, 3, 4]));
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'format' }]);
  });

  it('sizes: a malformed sizes value', () => {
    const { entries, files } = validSet();
    entries[0].sizes = '1280x720 640x360';
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'sizes' }]);
  });

  it('sizes: a file whose pixel size differs from the declared one', () => {
    const { entries, files } = validSet();
    files.set('screenshots/wide-1.png', encodePngHeader(2560, 1440));
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'sizes' }]);
  });

  it('size-range: a side above 3840 px', () => {
    const { entries, files } = validSet();
    entries[0].sizes = '4000x2250';
    files.set('screenshots/wide-1.png', encodePngHeader(4000, 2250));
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'size-range' }]);
  });

  it('side-ratio: a long side more than 2.3 times the short side', () => {
    const { entries, files } = validSet();
    for (const e of entries.slice(0, 4)) {
      e.sizes = '2400x1000';
      files.set(String(e.src).slice(2), encodePngHeader(2400, 1000));
    }
    expect(pairs(entries, files)).toEqual(
      entries.slice(0, 4).map((e) => ({ subject: e.src, rule: 'side-ratio' })),
    );
  });

  it('side-ratio: exactly 2.3 times passes', () => {
    const { entries, files } = validSet();
    for (const e of entries.slice(0, 4)) {
      e.sizes = '2300x1000';
      files.set(String(e.src).slice(2), encodePngHeader(2300, 1000));
    }
    expect(pairs(entries, files)).toEqual([]);
  });

  it('same-ratio: an aspect ratio that differs from the first of its form factor', () => {
    const { entries, files } = validSet();
    entries[1].sizes = '1280x800';
    files.set('screenshots/wide-2.png', encodePngHeader(1280, 800));
    expect(pairs(entries, files)).toEqual([{ subject: W2, rule: 'same-ratio' }]);
  });

  it('count: the ninth screenshot of a form factor', () => {
    const { entries, files } = validSet();
    for (let n = 5; n <= 9; n += 1) {
      const e = entry('wide', n, 1280, 720);
      entries.push(e);
      files.set(String(e.src).slice(2), encodePngHeader(1280, 720));
    }
    expect(pairs(entries, files)).toEqual([{ subject: './screenshots/wide-9.png', rule: 'count' }]);
  });

  it('form-factor-missing: no narrow screenshot', () => {
    const { entries, files } = validSet();
    expect(pairs(entries.slice(0, 4), files)).toEqual([{ subject: 'narrow', rule: 'form-factor-missing' }]);
  });

  it('duplicate-label: a label used by an earlier entry', () => {
    const { entries, files } = validSet();
    entries[1].label = entries[0].label;
    expect(pairs(entries, files)).toEqual([{ subject: W2, rule: 'duplicate-label' }]);
  });

  it('duplicate-src: a src used by an earlier entry', () => {
    const { entries, files } = validSet();
    entries[1].src = W1;
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'duplicate-src' }]);
  });

  it('file-size: a file larger than 1 MiB', () => {
    const { entries, files } = validSet();
    const big = new Uint8Array(MAX_SCREENSHOT_BYTES + 1);
    big.set(encodePngHeader(1280, 720));
    files.set('screenshots/wide-1.png', big);
    expect(pairs(entries, files)).toEqual([{ subject: W1, rule: 'file-size' }]);
  });

  it('formats a problem on one line', () => {
    expect(formatScreenshotProblem({ subject: W1, rule: 'type', message: 'bad' })).toBe(
      `screenshot ${W1}: [type] bad`,
    );
  });
});

describe('isBaseRelativeUrl', () => {
  it.each(['./a.png', 'a.png'])('accepts %s', (url) => {
    expect(isBaseRelativeUrl(url)).toBe(true);
  });

  it.each(['/a.png', '//cdn/a.png', 'https://x/a.png', '../a.png', './a/../../b.png', 'a\\b.png', 'a.png?x'])(
    'rejects %s',
    (url) => {
      expect(isBaseRelativeUrl(url)).toBe(false);
    },
  );
});

describe('parseSizes', () => {
  it('parses WxH with positive integers', () => {
    expect(parseSizes('1280x720')).toEqual({ width: 1280, height: 720 });
  });

  it.each(['0x1', '1280x720 640x360', '12.5x3'])('rejects %s', (sizes) => {
    expect(parseSizes(sizes)).toBeNull();
  });
});

describe('checkDescription', () => {
  it.each([undefined, '', '  '])('reports %j', (description) => {
    expect(checkDescription(description)).toHaveLength(1);
  });

  it('accepts 324 code points and rejects 325', () => {
    // An astral character is two UTF-16 units but one code point.
    const at = (n: number) => '😀'.repeat(n);
    expect(checkDescription(at(DESCRIPTION_LIMIT))).toEqual([]);
    expect(checkDescription(at(DESCRIPTION_LIMIT + 1))).toEqual([
      `description has ${DESCRIPTION_LIMIT + 1} characters, more than ${DESCRIPTION_LIMIT}`,
    ]);
  });
});
