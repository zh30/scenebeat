// Guide_Image_Checker: the rules for the Guide_Image_Set under public/guide/ and dist/guide/
// (criteria 11.1, 11.2, 11.8). Pure: no file system, no clock, never throws.

import { readImageSize } from './imageSize.ts';

export const MAX_GUIDE_IMAGE_BYTES = 524_288; // 512 KiB
export const MAX_GUIDE_SET_BYTES = 2_097_152; // 2 MiB
export const MAX_GUIDE_SIDE = 1600;

export type GuideImageRule =
  | 'missing-file'
  | 'format'
  | 'size'
  | 'odd-side'
  | 'max-side'
  | 'file-size'
  | 'total-size'
  | 'duplicate-file'
  | 'extra-file';

export interface GuideImageProblem {
  subject: string;
  rule: GuideImageRule;
  message: string;
}

/** Subset of GuideImage the checker reads. */
export interface GuideImageSpec {
  file: string;
  width: number;
  height: number;
}

/** Rules that need no files: odd-side, max-side, duplicate-file (used before capturing). */
export const DEFINITION_RULES: readonly GuideImageRule[] = ['odd-side', 'max-side', 'duplicate-file'];

type Entry = { file: string; width: unknown; height: unknown } | null;

function readEntry(value: unknown): Entry {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const file = record.file;
  if (typeof file !== 'string') return null;
  return { file, width: record.width, height: record.height };
}

function isEvenPositive(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value % 2 === 0;
}

function sideOver(value: unknown): boolean {
  return typeof value === 'number' && value > MAX_GUIDE_SIDE;
}

function byteLength(bytes: unknown): number {
  if (!ArrayBuffer.isView(bytes)) return 0;
  return bytes.byteLength;
}

/** A total read of the file map: name to bytes, empty for anything that is not a Map-like. */
function readFiles(files: unknown): Map<string, Uint8Array> {
  const result = new Map<string, Uint8Array>();
  try {
    if (typeof files !== 'object' || files === null) return result;
    const entries = (files as { entries?: unknown }).entries;
    if (typeof entries !== 'function') return result;
    for (const pair of (entries as () => Iterable<unknown>).call(files)) {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string') continue;
      result.set(pair[0], pair[1] as Uint8Array);
    }
  } catch {
    // Unreadable map: treat the rest as absent.
  }
  return result;
}

function show(value: unknown): string {
  return typeof value === 'number' ? String(value) : typeof value;
}

/**
 * Pure and total. `files` maps every file name in the guide directory (public/guide/ or
 * dist/guide/, names without the directory) to its bytes (criteria 11.1, 11.2, 11.8).
 */
export function checkGuideImages(specs: unknown, files: ReadonlyMap<string, Uint8Array>): GuideImageProblem[] {
  const problems: GuideImageProblem[] = [];
  const map = readFiles(files);

  if (!Array.isArray(specs)) {
    problems.push({ subject: '#0', rule: 'missing-file', message: 'Guide_Image definition is not a list' });
  }
  const list: readonly unknown[] = Array.isArray(specs) ? specs : [];

  const named = new Set<string>();
  list.forEach((value, index) => {
    const entry = readEntry(value);
    if (entry === null) {
      problems.push({
        subject: `#${index}`,
        rule: 'missing-file',
        message: `entry ${index} has no file name`,
      });
      return;
    }
    const { file, width, height } = entry;
    const add = (rule: GuideImageRule, message: string): void => {
      problems.push({ subject: file, rule, message });
    };
    const bytes = map.get(file);

    if (bytes === undefined) {
      add('missing-file', 'file not found');
    } else {
      const info = readImageSize(bytes);
      if (info.format !== 'image/png') {
        add('format', `expected a PNG, found ${info.format === 'unknown' ? 'unknown bytes' : info.format}`);
      } else if (info.width !== width || info.height !== height) {
        add('size', `expected ${show(width)}x${show(height)}, found ${info.width}x${info.height}`);
      }
    }
    if (!isEvenPositive(width) || !isEvenPositive(height)) {
      add('odd-side', `width and height must be even positive integers, got ${show(width)}x${show(height)}`);
    }
    if (sideOver(width) || sideOver(height)) {
      add('max-side', `a side is longer than ${MAX_GUIDE_SIDE} px (${show(width)}x${show(height)})`);
    }
    if (bytes !== undefined) {
      const size = byteLength(bytes);
      if (size > MAX_GUIDE_IMAGE_BYTES) {
        add('file-size', `${size} bytes, more than ${MAX_GUIDE_IMAGE_BYTES}`);
      }
    }
    if (named.has(file)) {
      add('duplicate-file', 'another Guide_Image definition entry uses this file name');
    }
    named.add(file);
  });

  const extras = [...map.keys()].filter((name) => !named.has(name)).sort();
  for (const name of extras) {
    problems.push({ subject: name, rule: 'extra-file', message: 'file is not in the Guide_Image definition' });
  }

  let total = 0;
  for (const file of named) {
    const bytes = map.get(file);
    if (bytes !== undefined) total += byteLength(bytes);
  }
  if (total > MAX_GUIDE_SET_BYTES) {
    problems.push({
      subject: 'set',
      rule: 'total-size',
      message: `Guide_Image_Set totals ${total} bytes, more than ${MAX_GUIDE_SET_BYTES}`,
    });
  }

  return problems;
}

/** `guide/<subject>: [<rule>] <message>`. */
export function formatGuideImageProblem(p: GuideImageProblem): string {
  return `guide/${p.subject}: [${p.rule}] ${p.message}`;
}
