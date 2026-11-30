// Unit tests for the Line_Break_Rules (scenebeat-scene-visuals Requirement 11).
import { describe, expect, it } from 'vitest';
import { breakLines, toAtoms, LINE_END_PROHIBITED, LINE_START_PROHIBITED } from '../src/core/lineBreak';
import type { FontSpec } from '../src/core/sceneLayout';

const font: FontSpec = { sizePx: 10, weight: 400 };
/** CJK and full-width 1 em, everything else 0.5 em. */
const measure = (s: string, f: FontSpec) =>
  [...s].reduce((w, c) => w + (/[\u3000-\u9fff\uff00-\uffef]/u.test(c) ? 1 : 0.5) * f.sizePx, 0);

function check(lines: string[]) {
  for (const l of lines) {
    expect(LINE_START_PROHIBITED.has([...l][0])).toBe(false);
    expect(LINE_END_PROHIBITED.has([...l.trimEnd()].at(-1) ?? '')).toBe(false);
  }
}

describe('breakLines', () => {
  it('never starts a line with closers or ends one with openers', () => {
    const text = '主持人笑着说：「代码不会闹鬼，模糊的需求才会。」';
    for (const w of [40, 50, 60, 70, 80, 90, 100]) {
      const lines = breakLines(text, font, measure, { maxWidth: w });
      expect(lines.join('')).toBe(text);
      check(lines);
    }
  });

  it('keeps Number_Unit_Groups, ellipses, and dashes together', () => {
    expect(toAtoms('$3.5 增长35% 快了10倍 少了2万 ……——')).toEqual(
      expect.arrayContaining(['$3.5 ', '35% ', '10倍 ', '2万 ', '……', '——']),
    );
    for (const w of [20, 25, 30, 35, 40]) {
      const lines = breakLines('增长了35%，快了10倍。', font, measure, { maxWidth: w });
      expect(lines.some((l) => l.includes('35%'))).toBe(true);
      expect(lines.some((l) => l.includes('10倍'))).toBe(true);
    }
  });

  it('keeps English words whole and splits an over-wide word by code points', () => {
    expect(breakLines('Teams shipped specs', font, measure, { maxWidth: 40 })).toEqual(['Teams ', 'shipped ', 'specs']);
    const lines = breakLines('Supercalifragilistic', font, measure, { maxWidth: 30 });
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('Supercalifragilistic');
  });

  it('keeps leading whitespace with the next group instead of a line of its own', () => {
    const font: FontSpec = { sizePx: 10, weight: 400 };
    const measure = (t: string) => [...t].length * 10;
    for (const text of [' ，', '  。好', ' Hello']) {
      const lines = breakLines(text, font, measure, { maxWidth: 10 });
      expect(lines.join('')).toBe(text);
      expect(lines.every((l) => l.trim() !== '')).toBe(true);
      lines.slice(1).forEach((l) => expect(LINE_START_PROHIBITED.has([...l][0])).toBe(false));
    }
    expect(breakLines(' Hello', font, measure, { maxWidth: 50 })).toEqual([' Hello']);
  });

  it('returns no lines for empty text', () => {
    expect(breakLines('', font, measure, { maxWidth: 100 })).toEqual([]);
    expect(breakLines('   ', font, measure, { maxWidth: 100 })).toEqual([]);
  });

  it('balances a two-line Chinese statement', () => {
    const text = '我们把需求写成清晰的验收标准';
    const greedy = breakLines(text, font, measure, { maxWidth: 100 });
    const balanced = breakLines(text, font, measure, { maxWidth: 100, balanced: true });
    expect(greedy.map((l) => l.length)).toEqual([10, 4]);
    expect(balanced.map((l) => l.length)).toEqual([7, 7]);
  });
});
