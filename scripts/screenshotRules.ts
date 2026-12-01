// Screenshot_Checker: the Screenshot_Rules for the manifest `screenshots` list and the
// App_Description length. Pure and total: no file system, no clock, never throws.
// The rule table, subjects, and ordering are in the scenebeat-install-showcase design.
import { readImageSize, type ImageInfo } from './imageSize.ts';

export const MIN_SIDE = 320;
export const MAX_SIDE = 3840;
export const MAX_SIDE_RATIO_TENTHS = 23; // long side ≤ 2.3 × short side, compared as long × 10 ≤ short × 23
export const MAX_PER_FORM_FACTOR = 8;
export const MAX_SCREENSHOT_BYTES = 1_048_576;
export const DESCRIPTION_LIMIT = 324;

export type ScreenshotRule =
  | 'not-a-list'
  | 'entry'
  | 'form-factor'
  | 'type'
  | 'label'
  | 'src'
  | 'missing-file'
  | 'format'
  | 'sizes'
  | 'size-range'
  | 'side-ratio'
  | 'same-ratio'
  | 'count'
  | 'form-factor-missing'
  | 'duplicate-label'
  | 'duplicate-src'
  | 'file-size';

export interface ScreenshotProblem {
  /** The entry's `src` when it is a non-empty string, `#<index>` otherwise, or the form factor for 'form-factor-missing'. */
  subject: string;
  rule: ScreenshotRule;
  message: string;
}

type FormFactor = 'wide' | 'narrow';
type Size = { width: number; height: number };

const FORM_FACTORS: readonly FormFactor[] = ['wide', 'narrow'];
const TYPES: readonly string[] = ['image/png', 'image/jpeg'];
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const SIZES = /^([1-9][0-9]*)x([1-9][0-9]*)$/;

/** Relative, no scheme, no leading '/', no '\\', no '..' segment, no query or fragment. */
export function isBaseRelativeUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  if (url.trim() !== url || url === '') return false;
  if (SCHEME.test(url)) return false;
  if (url.startsWith('/')) return false;
  if (url.includes('\\') || url.includes('?') || url.includes('#')) return false;
  if (url.split('/').includes('..')) return false;
  // Must name a file, not only the base ('.' or './').
  return filePathOf(url) !== '' && filePathOf(url) !== '.';
}

/** './screenshots/a.png' → 'screenshots/a.png'. */
export function filePathOf(src: string): string {
  let path = typeof src === 'string' ? src : '';
  while (path.startsWith('./')) path = path.slice(2);
  return path;
}

/** 'WxH' with positive integers, else null. */
export function parseSizes(sizes: unknown): Size | null {
  if (typeof sizes !== 'string') return null;
  const match = SIZES.exec(sizes);
  if (match === null) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)) return null;
  return { width, height };
}

/** Reads one property without letting a getter or proxy throw. */
function field(entry: object, key: string): unknown {
  try {
    return (entry as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

function asFormFactor(value: unknown): FormFactor | null {
  return typeof value === 'string' && (FORM_FACTORS as readonly string[]).includes(value) ? (value as FormFactor) : null;
}

function show(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  return typeof value;
}

function sameRatio(a: Size, b: Size): boolean {
  return BigInt(a.width) * BigInt(b.height) === BigInt(b.width) * BigInt(a.height);
}

function missingFormFactors(seen: ReadonlySet<FormFactor>): ScreenshotProblem[] {
  return FORM_FACTORS.filter((form) => !seen.has(form)).map((form) => ({
    subject: form,
    rule: 'form-factor-missing' as const,
    message: `no screenshot has form_factor "${form}"`,
  }));
}

/**
 * Pure and total: `entries` is the untrusted `screenshots` value of a manifest; `files`
 * maps paths relative to the base (no leading './') to bytes.
 */
export function checkScreenshots(entries: unknown, files: ReadonlyMap<string, Uint8Array>): ScreenshotProblem[] {
  if (!Array.isArray(entries)) {
    return [
      { subject: 'screenshots', rule: 'not-a-list', message: `screenshots is ${show(entries)}, not a list` },
      ...missingFormFactors(new Set()),
    ];
  }

  const problems: ScreenshotProblem[] = [];
  const seenForms = new Set<FormFactor>();
  const firstSize = new Map<FormFactor, { size: Size; subject: string }>();
  const formCount = new Map<FormFactor, number>();
  const labels = new Set<string>();
  const srcs = new Set<string>();

  for (let i = 0; i < entries.length; i += 1) {
    const entry: unknown = entries[i];
    if (typeof entry !== 'object' || entry === null) {
      problems.push({ subject: `#${i}`, rule: 'entry', message: `entry is ${show(entry)}, not an object` });
      continue;
    }

    const formValue = field(entry, 'form_factor');
    const typeValue = field(entry, 'type');
    const labelValue = field(entry, 'label');
    const srcValue = field(entry, 'src');
    const sizesValue = field(entry, 'sizes');

    const subject = typeof srcValue === 'string' && srcValue !== '' ? srcValue : `#${i}`;
    const add = (rule: ScreenshotRule, message: string) => problems.push({ subject, rule, message });

    const form = asFormFactor(formValue);
    const type = typeof typeValue === 'string' && TYPES.includes(typeValue) ? typeValue : null;
    const srcValid = typeof srcValue === 'string' && isBaseRelativeUrl(srcValue);
    const file = srcValid ? files.get(filePathOf(srcValue)) : undefined;
    const info: ImageInfo | null = file === undefined ? null : readImageSize(file);
    const declared = parseSizes(sizesValue);

    if (form === null) add('form-factor', `form_factor is ${show(formValue)}, expected "wide" or "narrow"`);
    if (type === null) add('type', `type is ${show(typeValue)}, expected "image/png" or "image/jpeg"`);
    if (typeof labelValue !== 'string' || labelValue.trim() === '') {
      add('label', `label is ${typeof labelValue === 'string' ? 'empty' : show(labelValue)}`);
    }
    if (!srcValid) add('src', `src is ${show(srcValue)}, not a URL relative to the base`);

    if (srcValid && file === undefined) add('missing-file', `file ${filePathOf(srcValue)} is missing`);
    if (info !== null) {
      if (info.format === 'unknown') add('format', 'file is neither a PNG nor a JPEG');
      else if (type !== null && info.format !== type) add('format', `file is ${info.format}, declared ${type}`);
    }

    if (declared === null) {
      add('sizes', `sizes is ${show(sizesValue)}, expected "<width>x<height>"`);
    } else if (info !== null && info.format !== 'unknown' && (info.width !== declared.width || info.height !== declared.height)) {
      add('sizes', `file is ${info.width}x${info.height}, declared ${declared.width}x${declared.height}`);
    }

    if (declared !== null) {
      const { width, height } = declared;
      const long = Math.max(width, height);
      const short = Math.min(width, height);
      if (short < MIN_SIDE || long > MAX_SIDE) {
        add('size-range', `${width}x${height} has a side outside ${MIN_SIDE} to ${MAX_SIDE} px`);
      }
      if (long * 10 > short * MAX_SIDE_RATIO_TENTHS) {
        add('side-ratio', `${width}x${height} has a long side more than 2.3 times its short side`);
      }
      if (form !== null) {
        const reference = firstSize.get(form);
        if (reference === undefined) {
          firstSize.set(form, { size: declared, subject });
        } else if (!sameRatio(declared, reference.size)) {
          const r = reference.size;
          add('same-ratio', `${width}x${height} differs in aspect ratio from ${r.width}x${r.height} (${reference.subject})`);
        }
      }
    }

    if (form !== null) {
      seenForms.add(form);
      const count = (formCount.get(form) ?? 0) + 1;
      formCount.set(form, count);
      if (count > MAX_PER_FORM_FACTOR) {
        add('count', `screenshot ${count} of form_factor "${form}", at most ${MAX_PER_FORM_FACTOR} allowed`);
      }
    }

    if (typeof labelValue === 'string') {
      if (labels.has(labelValue)) add('duplicate-label', `label ${JSON.stringify(labelValue)} is used by an earlier entry`);
      labels.add(labelValue);
    }
    if (typeof srcValue === 'string') {
      if (srcs.has(srcValue)) add('duplicate-src', `src ${JSON.stringify(srcValue)} is used by an earlier entry`);
      srcs.add(srcValue);
    }

    if (file !== undefined && file.length > MAX_SCREENSHOT_BYTES) {
      add('file-size', `file has ${file.length} bytes, more than ${MAX_SCREENSHOT_BYTES}`);
    }
  }

  return [...problems, ...missingFormFactors(seenForms)];
}

/** `screenshot <subject>: [<rule>] <message>`. */
export function formatScreenshotProblem(p: ScreenshotProblem): string {
  return `screenshot ${p.subject}: [${p.rule}] ${p.message}`;
}

/** Problems with the manifest description: missing, empty or whitespace, or more than DESCRIPTION_LIMIT code points. */
export function checkDescription(description: unknown): string[] {
  if (typeof description !== 'string') return ['description is missing'];
  if (description.trim() === '') return ['description is empty'];
  const length = [...description].length;
  if (length > DESCRIPTION_LIMIT) {
    return [`description has ${length} characters, more than ${DESCRIPTION_LIMIT}`];
  }
  return [];
}
