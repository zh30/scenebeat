// Feature: scenebeat-help-guide, Property 115: Guide checker model
// For any generated Guide_Content (0 to 14 sections whose ids are valid kebab-case,
// invalid strings, non-strings, or repeats; titles that are text, empty, or whitespace;
// block lists that are empty or mix paragraphs, subheadings with empty or non-empty
// titles, lists, tables with rows of matching and differing cell counts, notes, and
// figures naming known and unknown files) and for any generated image list (files used
// or unused, alt texts empty, whitespace, at most 250 or more than 250 code points
// including astral characters, captions empty or not), `checkGuide` does not throw,
// returns equal lists when called twice with the same values, and returns a set of
// `(subject, rule)` pairs equal to the set computed by a reference implementation of
// the Guide_Checker rule table; in particular the list is empty exactly when the
// reference finds no broken rule, and every problem's subject is the offending
// Section_Id (or `#<index>`) or file.
// **Validates: Requirements 6.6, 6.7, 6.8, 6.9**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { checkGuide, type GuideImageRef, type GuideRule } from '../../src/core/guide';
import { guideContentArb, type GuideSectionInput } from './arbitraries';

const SECTION_RULES: ReadonlySet<GuideRule> = new Set<GuideRule>([
  'duplicate-id',
  'id-format',
  'empty-title',
  'empty-subheading',
  'empty-section',
  'ragged-table',
  'unknown-figure',
]);

/** Independent of the module: its own id pattern, blank test, and code point count. */
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALT_LIMIT = 250;

function filled(value: unknown): boolean {
  return typeof value === 'string' && /\S/.test(value);
}

function codePoints(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    const next = text.charCodeAt(i + 1);
    if (unit >= 0xd800 && unit <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) i += 1;
    count += 1;
  }
  return count;
}

const pair = (subject: string, rule: GuideRule): string => `${rule}\u0000${subject}`;

/** Reference implementation of the Guide_Checker rule table of the design. */
function referencePairs(sections: readonly GuideSectionInput[], images: readonly GuideImageRef[]): Set<string> {
  const out = new Set<string>();
  const imageFiles = images.map((image) => image.file);
  const figureFiles: string[] = [];
  const earlierIds: unknown[] = [];

  sections.forEach((section, index) => {
    const subject = typeof section.id === 'string' ? section.id : `#${index}`;
    if (typeof section.id === 'string' && earlierIds.includes(section.id)) out.add(pair(subject, 'duplicate-id'));
    earlierIds.push(section.id);
    if (typeof section.id !== 'string' || !KEBAB.test(section.id)) out.add(pair(subject, 'id-format'));
    if (!filled(section.title)) out.add(pair(subject, 'empty-title'));
    if (section.blocks.length === 0) out.add(pair(subject, 'empty-section'));
    for (const block of section.blocks) {
      if (block.kind === 'subheading' && !filled(block.title)) out.add(pair(subject, 'empty-subheading'));
      if (block.kind === 'table' && block.rows.some((row) => row.length !== block.header.length)) {
        out.add(pair(subject, 'ragged-table'));
      }
      if (block.kind === 'figure') {
        figureFiles.push(block.file);
        if (!imageFiles.includes(block.file)) out.add(pair(subject, 'unknown-figure'));
      }
    }
  });

  for (const image of images) {
    if (!filled(image.alt)) out.add(pair(image.file, 'empty-alt'));
    if (codePoints(image.alt) > ALT_LIMIT) out.add(pair(image.file, 'long-alt'));
    if (!filled(image.caption)) out.add(pair(image.file, 'empty-caption'));
    if (!figureFiles.includes(image.file)) out.add(pair(image.file, 'unused-image'));
  }
  return out;
}

describe('Property 115: Guide checker model', () => {
  it('matches the reference rule table, deterministically and without throwing', () => {
    fc.assert(
      fc.property(guideContentArb, ({ sections, images }) => {
        const first = checkGuide(sections, images);
        const second = checkGuide(sections, images);
        expect(second).toEqual(first);

        const expected = referencePairs(sections, images);
        const actual = new Set(first.map((p) => pair(p.subject, p.rule)));
        expect([...actual].sort()).toEqual([...expected].sort());
        expect(first.length === 0).toBe(expected.size === 0);

        const sectionSubjects = new Set(
          sections.map((s, index) => (typeof s.id === 'string' ? s.id : `#${index}`)),
        );
        const imageSubjects = new Set(images.map((image) => image.file));
        for (const problem of first) {
          const subjects = SECTION_RULES.has(problem.rule) ? sectionSubjects : imageSubjects;
          expect(subjects.has(problem.subject)).toBe(true);
          expect(typeof problem.message).toBe('string');
        }
      }),
      { numRuns: 100 },
    );
  });
});
