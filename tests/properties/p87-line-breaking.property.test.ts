// Feature: scenebeat-scene-visuals, Property 87: Line-breaking rules
// For any Chinese, English, or mixed text, font size, and monotone measure
// function, no line starts with a Line_Start_Prohibited character or ends with
// a Line_End_Prohibited character unless a single atom is wider than the line,
// no Number_Unit_Group is split across lines, and the lines concatenate to the
// original text.
// **Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.9**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { breakLines, LINE_END_PROHIBITED, LINE_START_PROHIBITED, toGroups } from '../../src/core/lineBreak';
import { fontSizePxArb, mixedTextArb, monotoneMeasureFn } from './arbitraries';

describe('Property 87: line-breaking rules', () => {
  it('holds for mixed text', () => {
    fc.assert(
      fc.property(
        mixedTextArb,
        fontSizePxArb,
        monotoneMeasureFn,
        fc.double({ min: 0.5, max: 30, noNaN: true }),
        fc.boolean(),
        (c, size, measure, ems, balanced) => {
          const font = { sizePx: size, weight: 400 as const };
          const maxWidth = ems * size;
          const lines = breakLines(c.text, font, measure, { maxWidth, balanced });
          if (c.text.trim() === '') return;
          expect(lines.join('')).toBe(c.text);
          // A group wider than the line is the only allowed exception.
          const overWide = toGroups(c.text).some((g) => measure(g.trimEnd(), font) > maxWidth);
          if (overWide) return;
          const starts: number[] = [];
          let at = 0;
          for (const l of lines) {
            starts.push(at);
            at += l.length;
          }
          lines.forEach((l, i) => {
            if (i > 0) expect(LINE_START_PROHIBITED.has(String.fromCodePoint(l.codePointAt(0) ?? 0))).toBe(false);
            if (i < lines.length - 1) {
              const t = [...l.trimEnd()];
              expect(LINE_END_PROHIBITED.has(t[t.length - 1] ?? '')).toBe(false);
            }
          });
          for (const g of c.groups) {
            const end = g.start + g.text.length;
            expect(starts.some((s) => s > g.start && s < end)).toBe(false);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
