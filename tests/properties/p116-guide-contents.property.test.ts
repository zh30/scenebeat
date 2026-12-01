// Feature: scenebeat-help-guide, Property 116: For any Guide_Content (generated sections with
// arbitrary ids and titles, including duplicates), tableOfContents returns exactly one entry per
// section, in section order, whose id and title equal that section's and whose headingId equals
// sectionHeadingId(id); and for any Guide_Content whose Section_Ids are distinct and match
// SECTION_ID_PATTERN, the heading ids are pairwise distinct, all start with `sb-guide-`, and none
// equals an id in the fixed set of other SceneBeat page ids (`sb-step-1`, `sb-step-2`,
// `sb-step-3`, `sb-scenes`, and `sb-tab-<panel>` for every Panel), even when a Section_Id equals
// one of those ids without its prefix.
// **Validates: Requirements 5.1, 5.5, 5.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  HEADING_ID_PREFIX,
  SECTION_ID_PATTERN,
  sectionHeadingId,
  tableOfContents,
} from '../../src/core/guide';
import { PANELS } from '../../src/core/panelState';
import { guideDistinctSectionsArb, guideSectionsArb } from './arbitraries';

/** Ids SceneBeat already uses elsewhere on the page. */
const OTHER_PAGE_IDS: ReadonlySet<string> = new Set([
  'sb-step-1',
  'sb-step-2',
  'sb-step-3',
  'sb-scenes',
  ...PANELS.map((panel) => `sb-tab-${panel}`),
]);

describe('Property 116: Table of contents derivation', () => {
  it('gives one entry per section, in order, with the section id, title, and heading id', () => {
    fc.assert(
      fc.property(guideSectionsArb, (sections) => {
        const entries = tableOfContents(sections);
        expect(entries).toHaveLength(sections.length);
        entries.forEach((entry, i) => {
          const section = sections[i]!;
          expect(entry).toEqual({
            id: section.id,
            title: section.title,
            headingId: sectionHeadingId(section.id),
          });
        });
      }),
      { numRuns: 100 },
    );
  });

  it('gives distinct, prefixed heading ids that never collide with other page ids', () => {
    fc.assert(
      fc.property(guideDistinctSectionsArb, (sections) => {
        for (const section of sections) expect(section.id).toMatch(SECTION_ID_PATTERN);
        const headingIds = tableOfContents(sections).map((entry) => entry.headingId);
        expect(new Set(headingIds).size).toBe(headingIds.length);
        for (const headingId of headingIds) {
          expect(headingId.startsWith(HEADING_ID_PREFIX)).toBe(true);
          expect(headingId.startsWith('sb-guide-')).toBe(true);
          expect(OTHER_PAGE_IDS.has(headingId)).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});
