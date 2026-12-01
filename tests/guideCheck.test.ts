import { describe, expect, it } from 'vitest';
import {
  checkGuide,
  formatGuideProblem,
  keyLabel,
  sectionHeadingId,
  tableOfContents,
  type GuideImageRef,
  type GuideSection,
} from '../src/core/guide.ts';

const IMAGE: GuideImageRef = { file: 'one.png', alt: 'The app', caption: 'The app at work.' };

function validSections(): GuideSection[] {
  return [
    {
      id: 'getting-started',
      title: 'Getting started',
      blocks: [
        { kind: 'paragraph', text: ['Paste a ', { k: 'ui', text: 'transcript' }, '.'] },
        { kind: 'subheading', title: 'Steps' },
        { kind: 'figure', file: 'one.png' },
      ],
    },
    {
      id: 'presenting',
      title: 'Presenting',
      blocks: [
        {
          kind: 'table',
          id: 'presenter-keys',
          caption: 'Keys',
          header: ['Key', 'Action'],
          rows: [[[{ k: 'keys', keys: ['ArrowRight'] }], ['Next scene']]],
          rowHeaders: true,
        },
        { kind: 'note', tone: 'tip', text: ['Press ', { k: 'keys', keys: ['Escape'] }] },
        { kind: 'list', style: 'bullets', items: [['One'], ['Two']] },
      ],
    },
  ];
}

function pairs(sections: unknown, images: unknown): [string, string][] {
  return checkGuide(sections, images).map((p) => [p.subject, p.rule]);
}

describe('checkGuide', () => {
  it('accepts a valid two-section guide', () => {
    expect(checkGuide(validSections(), [IMAGE])).toEqual([]);
  });

  it('reports duplicate-id once per later occurrence', () => {
    const s = validSections();
    s.push({ ...s[1]!, title: 'Again' }, { ...s[1]!, title: 'Third' });
    expect(pairs(s, [IMAGE])).toEqual([
      ['presenting', 'duplicate-id'],
      ['presenting', 'duplicate-id'],
    ]);
  });

  it('reports id-format with the id or #<index> as subject', () => {
    const s = validSections();
    s[0] = { ...s[0]!, id: 'Getting_Started' };
    expect(pairs(s, [IMAGE])).toEqual([['Getting_Started', 'id-format']]);
    const t: unknown[] = validSections();
    t[1] = { ...(t[1] as object), id: 7 };
    expect(pairs(t, [IMAGE])).toEqual([['#1', 'id-format']]);
  });

  it('reports empty-title for empty and whitespace titles', () => {
    const s = validSections();
    s[0] = { ...s[0]!, title: '' };
    s[1] = { ...s[1]!, title: '  \n' };
    expect(pairs(s, [IMAGE])).toEqual([
      ['getting-started', 'empty-title'],
      ['presenting', 'empty-title'],
    ]);
  });

  it('reports empty-subheading', () => {
    const s = validSections();
    s[1] = { ...s[1]!, blocks: [...s[1]!.blocks, { kind: 'subheading', title: ' ' }] };
    expect(pairs(s, [IMAGE])).toEqual([['presenting', 'empty-subheading']]);
  });

  it('reports empty-section for no blocks or non-array blocks', () => {
    const s: unknown[] = validSections();
    s[1] = { ...(s[1] as object), blocks: [] };
    expect(pairs(s, [IMAGE])).toEqual([['presenting', 'empty-section']]);
    s[1] = { ...(s[1] as object), blocks: 'nope' };
    expect(pairs(s, [IMAGE])).toEqual([['presenting', 'empty-section']]);
  });

  it('reports ragged-table once per bad row, naming the table and row', () => {
    const s = validSections();
    s[1] = {
      ...s[1]!,
      blocks: [
        {
          kind: 'table',
          id: 'presenter-keys',
          caption: 'Keys',
          header: ['Key', 'Action'],
          rows: [[['a'], ['b']], [['only one']], [['a'], ['b'], ['c']]],
        },
      ],
    };
    const problems = checkGuide(s, [IMAGE]);
    expect(problems.map((p) => [p.subject, p.rule])).toEqual([
      ['presenting', 'ragged-table'],
      ['presenting', 'ragged-table'],
    ]);
    expect(problems[0]!.message).toContain('presenter-keys');
    expect(problems[0]!.message).toContain('row 1');
    expect(problems[1]!.message).toContain('row 2');
  });

  it('reports unknown-figure with the file in the message', () => {
    const s = validSections();
    s[1] = { ...s[1]!, blocks: [...s[1]!.blocks, { kind: 'figure', file: 'missing.png' }] };
    const problems = checkGuide(s, [IMAGE]);
    expect(problems.map((p) => [p.subject, p.rule])).toEqual([['presenting', 'unknown-figure']]);
    expect(problems[0]!.message).toContain('missing.png');
  });

  it('reports empty-alt, long-alt, and empty-caption on the file', () => {
    expect(pairs(validSections(), [{ ...IMAGE, alt: ' ' }])).toEqual([['one.png', 'empty-alt']]);
    expect(pairs(validSections(), [{ ...IMAGE, caption: '' }])).toEqual([['one.png', 'empty-caption']]);
    expect(pairs(validSections(), [{ ...IMAGE, alt: 'a'.repeat(251) }])).toEqual([['one.png', 'long-alt']]);
  });

  it('counts alt length in code points', () => {
    expect(pairs(validSections(), [{ ...IMAGE, alt: '😀'.repeat(250) }])).toEqual([]);
    expect(pairs(validSections(), [{ ...IMAGE, alt: '😀'.repeat(251) }])).toEqual([['one.png', 'long-alt']]);
  });

  it('reports unused-image', () => {
    const extra: GuideImageRef = { file: 'two.png', alt: 'Two', caption: 'Two.' };
    expect(pairs(validSections(), [IMAGE, extra])).toEqual([['two.png', 'unused-image']]);
  });

  it('lists section problems before image problems', () => {
    const s = validSections();
    s[0] = { ...s[0]!, title: '' };
    const rules = checkGuide(s, [{ ...IMAGE, alt: '' }]).map((p) => p.rule);
    expect(rules).toEqual(['empty-title', 'empty-alt']);
  });

  it('never throws on malformed input', () => {
    expect(() => checkGuide(null, null)).not.toThrow();
    expect(checkGuide(null, null)).toEqual([]);
    expect(checkGuide(42, 42)).toEqual([]);
    expect(pairs(['intro', 'outro'], [])).toEqual([
      ['#0', 'id-format'],
      ['#0', 'empty-title'],
      ['#0', 'empty-section'],
      ['#1', 'id-format'],
      ['#1', 'empty-title'],
      ['#1', 'empty-section'],
    ]);
    const noKind = [{ id: 'intro', title: 'Intro', blocks: [{ text: ['x'] }, null, 3] }];
    expect(() => checkGuide(noKind, [])).not.toThrow();
    expect(checkGuide(noKind, [])).toEqual([]);
    // A null image names no file, so the first section's figure is unknown too.
    expect(pairs(validSections(), [null])).toEqual([
      ['getting-started', 'unknown-figure'],
      ['#0', 'empty-alt'],
      ['#0', 'empty-caption'],
      ['#0', 'unused-image'],
    ]);
  });
});

describe('formatGuideProblem', () => {
  it('formats subject, rule, and message', () => {
    expect(formatGuideProblem({ subject: 'presenting', rule: 'empty-title', message: 'section 1 has an empty title' })).toBe(
      'guide presenting: [empty-title] section 1 has an empty title',
    );
  });
});

describe('tableOfContents and sectionHeadingId', () => {
  it('prefixes the section id', () => {
    expect(sectionHeadingId('getting-started')).toBe('sb-guide-getting-started');
  });

  it('gives one entry per section in order', () => {
    expect(tableOfContents(validSections())).toEqual([
      { id: 'getting-started', title: 'Getting started', headingId: 'sb-guide-getting-started' },
      { id: 'presenting', title: 'Presenting', headingId: 'sb-guide-presenting' },
    ]);
    expect(tableOfContents([])).toEqual([]);
  });
});

describe('keyLabel', () => {
  it('returns the glyph and spoken name of a known key', () => {
    expect(keyLabel('ArrowRight')).toEqual({ glyph: '→', name: 'Right arrow' });
    expect(keyLabel(' ')).toEqual({ glyph: 'Space', name: 'Space' });
  });

  it('falls back to the key itself for an unknown key', () => {
    expect(keyLabel('F5')).toEqual({ glyph: 'F5', name: 'F5' });
    expect(keyLabel('toString')).toEqual({ glyph: 'toString', name: 'toString' });
  });
});
