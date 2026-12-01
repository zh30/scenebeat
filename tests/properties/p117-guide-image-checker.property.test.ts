// Feature: scenebeat-help-guide, Property 117: Guide image checker model
// For any generated list of 0 to 10 Guide_Image specs (file names drawn from a
// small pool so duplicates occur; widths and heights even, odd, zero, around
// 1600, and up to 2000) and for any file map (header-only PNGs from
// `encodePngHeader` with the declared size or another size, JPEG headers,
// unknown bytes, missing files, extra files not named by any spec, and files
// padded to sizes around 524 288 bytes and to totals around 2 097 152 bytes),
// `checkGuideImages` does not throw, returns equal lists when called twice, and
// returns a set of `(subject, rule)` pairs equal to the set computed by a
// reference implementation of the Guide_Image rule table; in particular the
// list is empty exactly when every rule of criteria 11.1 and 11.2 holds, and
// every file-level problem names its file.
// **Validates: Requirements 11.1, 11.2, 11.3, 11.8**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { checkGuideImages, type GuideImageProblem } from '../../scripts/guideImageRules';
import { guideImageCaseArb, type GuideImageCase, type ScreenshotFileSpec } from './arbitraries';

const IMAGE_LIMIT = 524_288;
const SET_LIMIT = 2_097_152;
const SIDE_LIMIT = 1600;

type Info = { format: 'image/png' | 'image/jpeg'; w: number; h: number } | { format: 'unknown' };

/** Image facts taken from the spec each file was generated from, not from the bytes. */
function infoOf(spec: ScreenshotFileSpec): Info {
  if (spec.kind === 'png') return { format: 'image/png', w: spec.width, h: spec.height };
  if (spec.kind === 'jpeg') return { format: 'image/jpeg', w: spec.jpeg.width, h: spec.jpeg.height };
  return { format: 'unknown' };
}

const evenPositive = (n: number): boolean => Number.isInteger(n) && n > 0 && n % 2 === 0;

/** Reference implementation of the Guide_Image rule table: `subject|rule` keys. */
function reference(c: GuideImageCase): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const d of c.specs) {
    const add = (rule: string): void => {
      out.push(`${d.file}|${rule}`);
    };
    const bytes = c.files.get(d.file);
    const spec = c.fileSpecs.get(d.file);
    if (bytes === undefined || spec === undefined) {
      add('missing-file');
    } else {
      const info = infoOf(spec);
      if (info.format !== 'image/png') add('format');
      else if (info.w !== d.width || info.h !== d.height) add('size');
    }
    if (!evenPositive(d.width) || !evenPositive(d.height)) add('odd-side');
    if (d.width > SIDE_LIMIT || d.height > SIDE_LIMIT) add('max-side');
    if (bytes !== undefined && bytes.length > IMAGE_LIMIT) add('file-size');
    if (seen.has(d.file)) add('duplicate-file');
    seen.add(d.file);
  }
  for (const name of c.files.keys()) if (!seen.has(name)) out.push(`${name}|extra-file`);
  let total = 0;
  for (const name of seen) total += c.files.get(name)?.length ?? 0;
  if (total > SET_LIMIT) out.push('set|total-size');
  return out;
}

const keysOf = (problems: readonly GuideImageProblem[]): string[] => problems.map((p) => `${p.subject}|${p.rule}`);
const sorted = (keys: readonly string[]): string[] => [...new Set(keys)].sort();

describe('Property 117: Guide image checker model', () => {
  it('matches the reference rule table, deterministically and without throwing', () => {
    fc.assert(
      fc.property(guideImageCaseArb, (c) => {
        let first: GuideImageProblem[] = [];
        expect(() => {
          first = checkGuideImages(c.specs, c.files);
        }).not.toThrow();
        const second = checkGuideImages(c.specs, c.files);
        expect(second).toEqual(first);

        const expected = reference(c);
        expect(sorted(keysOf(first))).toEqual(sorted(expected));
        expect(first.length === 0).toBe(expected.length === 0);

        const specFiles = new Set(c.specs.map((s) => s.file));
        for (const p of first) {
          if (p.rule === 'total-size') expect(p.subject).toBe('set');
          else if (p.rule === 'extra-file') expect(c.files.has(p.subject) && !specFiles.has(p.subject)).toBe(true);
          else expect(specFiles.has(p.subject)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});
