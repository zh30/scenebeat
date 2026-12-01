// Feature: scenebeat-install-showcase, Property 100: Screenshot checker model
// For any `entries` value (arrays of 0 to 12 generated entries mixing valid and
// invalid `form_factor`, `type`, `label`, `sizes`, and `src` values, including
// duplicates, non-object entries, and non-array values) and any file map
// (header-only PNGs, synthetic JPEGs, matching or differing sizes, wrong
// formats, unknown bytes, missing files, and a few files padded past 1 048 576
// bytes), `checkScreenshots` does not throw, returns the same list when called
// twice, and the set of `(subject, rule)` pairs it returns equals the set
// computed by a reference implementation of the rule table; in particular the
// list is empty exactly when the reference finds no broken rule.
// **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.10**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { checkScreenshots } from '../../scripts/screenshotRules';
import { screenshotCaseArb, type ScreenshotCase, type ScreenshotFileSpec } from './arbitraries';

type Form = 'wide' | 'narrow';
type Size = { w: number; h: number };
type Info = { format: 'image/png' | 'image/jpeg'; w: number; h: number } | { format: 'unknown' };

/** Image facts taken from the spec each file was generated from, not from the bytes. */
function infoOf(spec: ScreenshotFileSpec): Info {
  if (spec.kind === 'png') return { format: 'image/png', w: spec.width, h: spec.height };
  if (spec.kind === 'jpeg') return { format: 'image/jpeg', w: spec.jpeg.width, h: spec.jpeg.height };
  return { format: 'unknown' };
}

function stripDots(src: string): string {
  let p = src;
  while (p.startsWith('./')) p = p.slice(2);
  return p;
}

/** Base_Relative_URL: names a file under the base, with no scheme, root, backslash, `..`, query, or fragment. */
function refRelative(src: string): boolean {
  if (src === '' || src.trim() !== src) return false;
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(src)) return false;
  if (src.startsWith('/') || /[\\?#]/.test(src)) return false;
  if (src.split('/').includes('..')) return false;
  const path = stripDots(src);
  return path !== '' && path !== '.';
}

function refSizes(v: unknown): Size | null {
  if (typeof v !== 'string') return null;
  const m = /^([1-9]\d*)x([1-9]\d*)$/.exec(v);
  return m === null ? null : { w: Number(m[1]), h: Number(m[2]) };
}

/** Reference implementation of the Screenshot rules table in design.md. */
function reference(c: ScreenshotCase): Set<string> {
  const out = new Set<string>();
  const put = (subject: string, rule: string) => out.add(`${subject}\u0000${rule}`);
  const { entries } = c;
  if (!Array.isArray(entries)) {
    put('screenshots', 'not-a-list');
    put('wide', 'form-factor-missing');
    put('narrow', 'form-factor-missing');
    return out;
  }
  const seen = new Set<Form>();
  const counts: Record<Form, number> = { wide: 0, narrow: 0 };
  const firstD: Partial<Record<Form, Size>> = {};
  const labels = new Set<string>();
  const srcs = new Set<string>();

  entries.forEach((e: unknown, i) => {
    if (typeof e !== 'object' || e === null) {
      put(`#${i}`, 'entry');
      return;
    }
    const r = e as Record<string, unknown>;
    const subject = typeof r.src === 'string' && r.src !== '' ? r.src : `#${i}`;
    const add = (rule: string) => put(subject, rule);

    const form = r.form_factor === 'wide' || r.form_factor === 'narrow' ? (r.form_factor as Form) : null;
    const type = r.type === 'image/png' || r.type === 'image/jpeg' ? r.type : null;
    const srcOk = typeof r.src === 'string' && refRelative(r.src);
    const path = srcOk ? stripDots(r.src as string) : null;
    const file = path === null ? undefined : c.files.get(path);
    const spec = path === null ? undefined : c.specs.get(path);
    const info = spec === undefined ? null : infoOf(spec);
    const d = refSizes(r.sizes);

    if (form === null) add('form-factor');
    if (type === null) add('type');
    if (typeof r.label !== 'string' || r.label.trim() === '') add('label');
    if (!srcOk) add('src');
    if (srcOk && file === undefined) add('missing-file');
    if (info !== null && (info.format === 'unknown' || (type !== null && info.format !== type))) add('format');
    if (d === null || (info !== null && info.format !== 'unknown' && (info.w !== d.w || info.h !== d.h))) add('sizes');
    if (d !== null) {
      const long = Math.max(d.w, d.h);
      const short = Math.min(d.w, d.h);
      if (short < 320 || long > 3840) add('size-range');
      if (long * 10 > short * 23) add('side-ratio');
      if (form !== null) {
        const ref = firstD[form];
        if (ref === undefined) firstD[form] = d;
        else if (d.w * ref.h !== ref.w * d.h) add('same-ratio');
      }
    }
    if (form !== null) {
      seen.add(form);
      counts[form] += 1;
      if (counts[form] > 8) add('count');
    }
    if (typeof r.label === 'string') {
      if (labels.has(r.label)) add('duplicate-label');
      labels.add(r.label);
    }
    if (typeof r.src === 'string') {
      if (srcs.has(r.src)) add('duplicate-src');
      srcs.add(r.src);
    }
    if (file !== undefined && file.length > 1_048_576) add('file-size');
  });

  for (const form of ['wide', 'narrow'] as const) if (!seen.has(form)) put(form, 'form-factor-missing');
  return out;
}

describe('Property 100: Screenshot checker model', () => {
  it('matches the reference rule table, deterministically and without throwing', () => {
    fc.assert(
      fc.property(screenshotCaseArb, (c) => {
        const first = checkScreenshots(c.entries, c.files);
        const second = checkScreenshots(c.entries, c.files);
        expect(second).toEqual(first);

        const actual = new Set(first.map((p) => `${p.subject}\u0000${p.rule}`));
        const expected = reference(c);
        expect([...actual].sort()).toEqual([...expected].sort());
        expect(first.length === 0).toBe(expected.size === 0);
      }),
      { numRuns: 100 },
    );
  });
});
