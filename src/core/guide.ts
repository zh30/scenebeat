/**
 * Guide_Content model, Table_Of_Contents derivation, and Guide_Checker
 * (scenebeat-help-guide Requirements 5, 6, and 9).
 *
 * Pure: no React, no DOM, no clock, no I/O. `checkGuide` and `tableOfContents`
 * read every field through `typeof` and `Array.isArray` checks, so they never
 * throw for any input.
 */

/** Inline text: plain strings and four marked kinds. */
export type Inline =
  | string
  | { readonly k: 'strong'; readonly text: string }
  | { readonly k: 'code'; readonly text: string }
  /** A UI name exactly as the app shows it, e.g. "Load sample" (criterion 6.4). */
  | { readonly k: 'ui'; readonly text: string }
  /** One key or a chord, as KeyboardEvent.key values: ['ArrowRight'], ['Alt', 'ArrowDown']. */
  | { readonly k: 'keys'; readonly keys: readonly string[] };

export type RichText = readonly Inline[];

export type NoteTone = 'tip' | 'limit' | 'privacy';

export type GuideBlock =
  | { readonly kind: 'paragraph'; readonly text: RichText; readonly lead?: boolean }
  | { readonly kind: 'subheading'; readonly title: string }
  | { readonly kind: 'list'; readonly style: 'bullets' | 'steps'; readonly items: readonly RichText[] }
  | {
      readonly kind: 'table';
      /** Stable id for tests and the caption id, kebab-case, e.g. 'presenter-keys'. */
      readonly id: string;
      readonly caption: string;
      readonly header: readonly string[];
      readonly rows: readonly (readonly RichText[])[];
      /** The first cell of each row is a row header (`th scope="row"`). */
      readonly rowHeaders?: boolean;
    }
  | { readonly kind: 'note'; readonly tone: NoteTone; readonly title?: string; readonly text: RichText }
  /** Names a Guide_Image by file; alt text and caption come from the Guide_Image_Definition. */
  | { readonly kind: 'figure'; readonly file: string };

export interface GuideSection {
  /** Section_Id. */
  readonly id: string;
  readonly title: string;
  readonly blocks: readonly GuideBlock[];
}

/** The minimal image view the checker needs (GuideImage satisfies it). */
export interface GuideImageRef {
  readonly file: string;
  readonly alt: string;
  readonly caption: string;
}

/** Glyph shown in the key cap and the name read by assistive technology. */
export interface KeyLabel {
  readonly glyph: string;
  readonly name: string;
}

export const KEY_LABELS: Readonly<Record<string, KeyLabel>> = Object.freeze({
  ArrowRight: { glyph: '→', name: 'Right arrow' },
  ArrowLeft: { glyph: '←', name: 'Left arrow' },
  ArrowUp: { glyph: '↑', name: 'Up arrow' },
  ArrowDown: { glyph: '↓', name: 'Down arrow' },
  PageDown: { glyph: 'Page Down', name: 'Page Down' },
  PageUp: { glyph: 'Page Up', name: 'Page Up' },
  ' ': { glyph: 'Space', name: 'Space' },
  Enter: { glyph: 'Enter', name: 'Enter' },
  Backspace: { glyph: 'Backspace', name: 'Backspace' },
  Home: { glyph: 'Home', name: 'Home' },
  End: { glyph: 'End', name: 'End' },
  Escape: { glyph: 'Esc', name: 'Escape' },
  Tab: { glyph: 'Tab', name: 'Tab' },
  Alt: { glyph: 'Alt', name: 'Alt' },
  Shift: { glyph: 'Shift', name: 'Shift' },
});

/** KEY_LABELS[key], else { glyph: key, name: key }. Total. */
export function keyLabel(key: string): KeyLabel {
  if (typeof key === 'string' && Object.prototype.hasOwnProperty.call(KEY_LABELS, key)) {
    return KEY_LABELS[key]!;
  }
  const text = typeof key === 'string' ? key : String(key);
  return { glyph: text, name: text };
}

/** Default note titles. */
export const NOTE_TITLES: Readonly<Record<NoteTone, string>> = Object.freeze({
  tip: 'Tip',
  limit: 'Browser support',
  privacy: 'Privacy',
});

/** Lowercase kebab-case. */
export const SECTION_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const HEADING_ID_PREFIX = 'sb-guide-';

/** `sb-guide-<id>` (criterion 5.5). */
export function sectionHeadingId(sectionId: string): string {
  return HEADING_ID_PREFIX + sectionId;
}

export interface ContentsEntry {
  readonly id: string;
  readonly title: string;
  readonly headingId: string;
}

/** One entry per section, in order (criteria 5.1, 5.6). Total: non-array input gives []. */
export function tableOfContents(sections: readonly GuideSection[]): ContentsEntry[] {
  if (!Array.isArray(sections)) return [];
  const list: readonly unknown[] = sections;
  return list.map((section) => {
    const rec = asRecord(section);
    const id = rec !== null && typeof rec.id === 'string' ? rec.id : '';
    const title = rec !== null && typeof rec.title === 'string' ? rec.title : '';
    return { id, title, headingId: sectionHeadingId(id) };
  });
}

export type GuideRule =
  | 'duplicate-id'
  | 'id-format'
  | 'empty-title'
  | 'empty-subheading'
  | 'empty-section'
  | 'ragged-table'
  | 'unknown-figure'
  | 'empty-alt'
  | 'long-alt'
  | 'empty-caption'
  | 'unused-image';

export interface GuideProblem {
  /** The Section_Id for section rules (or `#<index>` when the id is not a string); the file for image rules. */
  readonly subject: string;
  readonly rule: GuideRule;
  readonly message: string;
}

/** Maximum alt text length in code points (criterion 6.7). */
export const MAX_ALT_LENGTH = 250;

type Rec = Record<string, unknown>;

function asRecord(value: unknown): Rec | null {
  return typeof value === 'object' && value !== null ? (value as Rec) : null;
}

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === '';
}

function codePointLength(text: string): number {
  return Array.from(text).length;
}

/** Figure file names used anywhere in the sections (strings only). */
function figureFiles(sections: readonly unknown[]): Set<string> {
  const used = new Set<string>();
  for (const section of sections) {
    const blocks = asRecord(section)?.blocks;
    if (!Array.isArray(blocks)) continue;
    for (const block of blocks as readonly unknown[]) {
      const b = asRecord(block);
      if (b !== null && b.kind === 'figure' && typeof b.file === 'string') used.add(b.file);
    }
  }
  return used;
}

function checkBlocks(
  subject: string,
  blocks: readonly unknown[],
  imageFiles: ReadonlySet<string>,
  problems: GuideProblem[],
): void {
  blocks.forEach((block, blockIndex) => {
    const b = asRecord(block);
    if (b === null) return;
    if (b.kind === 'subheading') {
      if (isBlank(b.title)) {
        problems.push({
          subject,
          rule: 'empty-subheading',
          message: `subheading at block ${blockIndex} has an empty title`,
        });
      }
    } else if (b.kind === 'table') {
      const tableId = typeof b.id === 'string' ? b.id : `#${blockIndex}`;
      const headerLength = Array.isArray(b.header) ? b.header.length : 0;
      if (!Array.isArray(b.rows)) return;
      (b.rows as readonly unknown[]).forEach((row, rowIndex) => {
        const cells = Array.isArray(row) ? row.length : -1;
        if (cells !== headerLength) {
          problems.push({
            subject,
            rule: 'ragged-table',
            message: `table ${tableId} row ${rowIndex} has ${cells < 0 ? 'no' : cells} cells, the header has ${headerLength}`,
          });
        }
      });
    } else if (b.kind === 'figure') {
      if (typeof b.file !== 'string' || !imageFiles.has(b.file)) {
        problems.push({
          subject,
          rule: 'unknown-figure',
          message: `figure names ${typeof b.file === 'string' ? b.file : String(b.file)}, which is not in the Guide_Image_Definition`,
        });
      }
    }
  });
}

/** Pure, deterministic, never throws (criteria 6.6 to 6.9). */
export function checkGuide(sections: unknown, images: unknown): GuideProblem[] {
  const sectionList: readonly unknown[] = Array.isArray(sections) ? sections : [];
  const imageList: readonly unknown[] = Array.isArray(images) ? images : [];
  const problems: GuideProblem[] = [];

  const imageFiles = new Set<string>();
  for (const image of imageList) {
    const file = asRecord(image)?.file;
    if (typeof file === 'string') imageFiles.add(file);
  }

  const seenIds = new Set<string>();
  sectionList.forEach((section, index) => {
    const s = asRecord(section);
    const id = s?.id;
    const subject = typeof id === 'string' ? id : `#${index}`;

    if (typeof id === 'string') {
      if (seenIds.has(id)) {
        problems.push({ subject, rule: 'duplicate-id', message: `section ${index} repeats the id of an earlier section` });
      }
      seenIds.add(id);
    }
    if (typeof id !== 'string' || !SECTION_ID_PATTERN.test(id)) {
      problems.push({
        subject,
        rule: 'id-format',
        message: `section ${index} id is not lowercase kebab-case`,
      });
    }
    if (isBlank(s?.title)) {
      problems.push({ subject, rule: 'empty-title', message: `section ${index} has an empty title` });
    }
    const blocks = s?.blocks;
    if (!Array.isArray(blocks) || blocks.length === 0) {
      problems.push({ subject, rule: 'empty-section', message: `section ${index} has no blocks` });
      return;
    }
    checkBlocks(subject, blocks, imageFiles, problems);
  });

  const used = figureFiles(sectionList);
  imageList.forEach((image, index) => {
    const img = asRecord(image);
    const file = img?.file;
    const subject = typeof file === 'string' ? file : `#${index}`;
    const alt = img?.alt;
    if (isBlank(alt)) {
      problems.push({ subject, rule: 'empty-alt', message: 'alt text is empty' });
    }
    if (typeof alt === 'string' && codePointLength(alt) > MAX_ALT_LENGTH) {
      problems.push({
        subject,
        rule: 'long-alt',
        message: `alt text has ${codePointLength(alt)} characters, more than ${MAX_ALT_LENGTH}`,
      });
    }
    if (isBlank(img?.caption)) {
      problems.push({ subject, rule: 'empty-caption', message: 'caption is empty' });
    }
    if (typeof file !== 'string' || !used.has(file)) {
      problems.push({ subject, rule: 'unused-image', message: 'no figure in the guide uses this image' });
    }
  });

  return problems;
}

/** `guide <subject>: [<rule>] <message>`. */
export function formatGuideProblem(p: GuideProblem): string {
  return `guide ${p.subject}: [${p.rule}] ${p.message}`;
}
