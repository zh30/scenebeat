import { describe, expect, it } from 'vitest';
import { encodePngHeader } from '../scripts/png';
import {
  DEFINITION_RULES,
  MAX_GUIDE_IMAGE_BYTES,
  MAX_GUIDE_SET_BYTES,
  MAX_GUIDE_SIDE,
  checkGuideImages,
  formatGuideImageProblem,
  type GuideImageProblem,
  type GuideImageSpec,
} from '../scripts/guideImageRules';

/** A header-only PNG, optionally padded with zero bytes to `length`. */
function png(width: number, height: number, length = 0): Uint8Array {
  const header = encodePngHeader(width, height);
  const bytes = new Uint8Array(Math.max(length, header.length));
  bytes.set(header);
  return bytes;
}

/** SOI, then a baseline start-of-frame segment declaring width x height. */
function jpeg(width: number, height: number): Uint8Array {
  const payload = [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0];
  const length = payload.length + 2;
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, length >> 8, length & 0xff, ...payload, 0xff, 0xd9]);
}

function validSet(): { specs: GuideImageSpec[]; files: Map<string, Uint8Array> } {
  const specs: GuideImageSpec[] = [
    { file: 'app-layout.png', width: 1280, height: 800 },
    { file: 'scene-styles.png', width: 1600, height: 900 },
    { file: 'download-panel.png', width: 780, height: 1200 },
  ];
  const files = new Map(specs.map((s) => [s.file, png(s.width, s.height)] as const));
  return { specs, files };
}

function pairs(specs: unknown, files: ReadonlyMap<string, Uint8Array>): { subject: string; rule: string }[] {
  return checkGuideImages(specs, files).map(({ subject, rule }) => ({ subject, rule }));
}

describe('checkGuideImages', () => {
  it('passes a valid set', () => {
    const { specs, files } = validSet();
    expect(checkGuideImages(specs, files)).toEqual([]);
  });

  it('passes an empty definition with an empty directory', () => {
    expect(checkGuideImages([], new Map())).toEqual([]);
  });

  it('missing-file: a spec whose file is absent', () => {
    const { specs, files } = validSet();
    files.delete('scene-styles.png');
    expect(pairs(specs, files)).toEqual([{ subject: 'scene-styles.png', rule: 'missing-file' }]);
  });

  it('format: unknown bytes', () => {
    const { specs, files } = validSet();
    files.set('app-layout.png', Uint8Array.from([1, 2, 3, 4]));
    expect(pairs(specs, files)).toEqual([{ subject: 'app-layout.png', rule: 'format' }]);
  });

  it('format: a JPEG named .png', () => {
    const { specs, files } = validSet();
    files.set('app-layout.png', jpeg(1280, 800));
    const problems = checkGuideImages(specs, files);
    expect(problems.map(({ subject, rule }) => ({ subject, rule }))).toEqual([
      { subject: 'app-layout.png', rule: 'format' },
    ]);
    expect(problems[0].message).toContain('image/jpeg');
  });

  it('size: a PNG whose pixels differ from its definition', () => {
    const { specs, files } = validSet();
    files.set('download-panel.png', png(780, 1198));
    const problems = checkGuideImages(specs, files);
    expect(problems.map(({ subject, rule }) => ({ subject, rule }))).toEqual([
      { subject: 'download-panel.png', rule: 'size' },
    ]);
    expect(problems[0].message).toBe('expected 780x1200, found 780x1198');
  });

  it('odd-side: an odd width', () => {
    const { specs, files } = validSet();
    specs[0] = { file: 'app-layout.png', width: 1279, height: 800 };
    files.set('app-layout.png', png(1279, 800));
    expect(pairs(specs, files)).toEqual([{ subject: 'app-layout.png', rule: 'odd-side' }]);
  });

  it('odd-side: a zero or non-integer side', () => {
    expect(pairs([{ file: 'a.png', width: 0, height: 2 }], new Map([['a.png', png(1, 2)]]))).toEqual([
      { subject: 'a.png', rule: 'size' },
      { subject: 'a.png', rule: 'odd-side' },
    ]);
    expect(pairs([{ file: 'a.png', width: 2.5, height: 2 }], new Map()).map((p) => p.rule)).toContain('odd-side');
  });

  it('max-side: a side longer than 1600 px', () => {
    const { specs, files } = validSet();
    specs[1] = { file: 'scene-styles.png', width: MAX_GUIDE_SIDE + 2, height: 900 };
    files.set('scene-styles.png', png(MAX_GUIDE_SIDE + 2, 900));
    expect(pairs(specs, files)).toEqual([{ subject: 'scene-styles.png', rule: 'max-side' }]);
  });

  it('file-size: a file larger than 512 KiB', () => {
    const { specs, files } = validSet();
    files.set('app-layout.png', png(1280, 800, MAX_GUIDE_IMAGE_BYTES + 1));
    expect(pairs(specs, files)).toEqual([{ subject: 'app-layout.png', rule: 'file-size' }]);
  });

  it('file-size: exactly 512 KiB passes', () => {
    const { specs, files } = validSet();
    files.set('app-layout.png', png(1280, 800, MAX_GUIDE_IMAGE_BYTES));
    expect(checkGuideImages(specs, files)).toEqual([]);
  });

  it('total-size: a set over 2 MiB', () => {
    const specs: GuideImageSpec[] = [1, 2, 3, 4, 5].map((n) => ({ file: `g${n}.png`, width: 800, height: 450 }));
    const each = 500_000;
    expect(each).toBeLessThanOrEqual(MAX_GUIDE_IMAGE_BYTES);
    expect(each * specs.length).toBeGreaterThan(MAX_GUIDE_SET_BYTES);
    const files = new Map(specs.map((s) => [s.file, png(800, 450, each)] as const));
    expect(pairs(specs, files)).toEqual([{ subject: 'set', rule: 'total-size' }]);
  });

  it('duplicate-file: reported on the later entry', () => {
    const { specs, files } = validSet();
    specs.push({ file: 'app-layout.png', width: 1280, height: 800 });
    expect(pairs(specs, files)).toEqual([{ subject: 'app-layout.png', rule: 'duplicate-file' }]);
  });

  it('extra-file: a file no spec names', () => {
    const { specs, files } = validSet();
    files.set('stray.png', png(10, 10));
    expect(pairs(specs, files)).toEqual([{ subject: 'stray.png', rule: 'extra-file' }]);
  });

  it('specs as a string gives one missing-file problem for #0', () => {
    expect(pairs('app-layout.png', new Map())).toEqual([{ subject: '#0', rule: 'missing-file' }]);
  });

  it('an entry without file gives missing-file with its index', () => {
    const { specs, files } = validSet();
    const list: unknown[] = [...specs, { width: 10, height: 10 }];
    expect(pairs(list, files)).toEqual([{ subject: '#3', rule: 'missing-file' }]);
  });

  it('never throws on malformed input', () => {
    expect(() => checkGuideImages([null, 5, { file: 7 }], null as never)).not.toThrow();
    expect(pairs([null, 5, { file: 7 }], new Map())).toEqual([
      { subject: '#0', rule: 'missing-file' },
      { subject: '#1', rule: 'missing-file' },
      { subject: '#2', rule: 'missing-file' },
    ]);
  });

  it('lists the definition-only rules', () => {
    expect([...DEFINITION_RULES].sort()).toEqual(['duplicate-file', 'max-side', 'odd-side']);
  });
});

describe('formatGuideImageProblem', () => {
  it('formats guide/<subject>: [<rule>] <message>', () => {
    const p: GuideImageProblem = { subject: 'app-layout.png', rule: 'size', message: 'expected 2x2, found 4x4' };
    expect(formatGuideImageProblem(p)).toBe('guide/app-layout.png: [size] expected 2x2, found 4x4');
  });

  it('formats the set problem', () => {
    const [p] = checkGuideImages(
      [1, 2, 3, 4, 5].map((n) => ({ file: `g${n}.png`, width: 2, height: 2 })),
      new Map([1, 2, 3, 4, 5].map((n) => [`g${n}.png`, png(2, 2, 500_000)] as const)),
    );
    expect(formatGuideImageProblem(p)).toBe(
      `guide/set: [total-size] Guide_Image_Set totals 2500000 bytes, more than ${MAX_GUIDE_SET_BYTES}`,
    );
  });
});
