/**
 * The `ai-assistant` Guide_Section (scenebeat-help-guide Requirement 8).
 *
 * **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**
 */
import { describe, expect, it } from 'vitest';
import { GUIDE_SECTIONS } from '../src/content/guide.ts';
import type { GuideBlock, GuideSection, Inline, RichText } from '../src/core/guide.ts';
import { TOOL_NAMES } from '../src/core/webmcpTools.ts';

function section(): GuideSection {
  const found = GUIDE_SECTIONS.find((s) => s.id === 'ai-assistant');
  if (found === undefined) throw new Error('no ai-assistant section');
  return found;
}

function inlineText(inline: Inline): string {
  if (typeof inline === 'string') return inline;
  if (inline.k === 'keys') return inline.keys.join(' ');
  return inline.text;
}

function richText(text: RichText): string {
  return text.map(inlineText).join('');
}

function blockText(block: GuideBlock): string {
  switch (block.kind) {
    case 'paragraph':
      return richText(block.text);
    case 'subheading':
      return block.title;
    case 'list':
      return block.items.map(richText).join('\n');
    case 'table':
      return [block.caption, ...block.header, ...block.rows.flatMap((row) => row.map(richText))].join('\n');
    case 'note':
      return [block.title ?? '', richText(block.text)].join('\n');
    case 'figure':
      return block.file;
  }
}

/** The whole visible text of the section: title and every block. */
function sectionText(): string {
  const s = section();
  return [s.title, ...s.blocks.map(blockText)].join('\n');
}

function notesOf(tone: 'limit' | 'privacy'): string[] {
  return section()
    .blocks.filter((b): b is Extract<GuideBlock, { kind: 'note' }> => b.kind === 'note' && b.tone === tone)
    .map((b) => richText(b.text));
}

describe('ai-assistant Guide_Section', () => {
  it('lists the tool names of the assistant-tools table in the order of TOOL_NAMES (8.1, 8.5)', () => {
    const table = section().blocks.find(
      (b): b is Extract<GuideBlock, { kind: 'table' }> => b.kind === 'table' && b.id === 'assistant-tools',
    );
    expect(table).toBeDefined();
    const names = table!.rows.flatMap((row) =>
      row.flatMap((cell) => cell.filter((i): i is { k: 'code'; text: string } => typeof i !== 'string' && i.k === 'code')),
    );
    expect(names.map((i) => i.text)).toEqual([...TOOL_NAMES]);
  });

  it('mentions WebMCP (8.1)', () => {
    expect(sectionText()).toMatch(/\bWebMCP\b/);
  });

  it('has a limit note saying SceneBeat works exactly the same without WebMCP (8.2)', () => {
    const limits = notesOf('limit');
    expect(limits.some((t) => t.includes('works exactly the same') && /nothing to turn on or off/.test(t))).toBe(true);
  });

  it('has a privacy note: nothing sent by SceneBeat, the provider\'s terms (8.3)', () => {
    const privacy = notesOf('privacy');
    expect(privacy.some((t) => /sends nothing to a server/.test(t) && /provider's terms/.test(t))).toBe(true);
  });

  it('names no browser or product, version, or release date (8.4)', () => {
    const text = sectionText();
    // Product names are matched case-sensitively on word boundaries: they are
    // proper nouns, so "Edge" is flagged while the ordinary word "edge" is not,
    // and "Arc" does not match inside "search".
    const products = ['Chrome', 'Edge', 'Safari', 'Firefox', 'Opera', 'Brave', 'Arc', 'Gemini', 'Copilot'];
    for (const name of products) {
      expect(text, name).not.toMatch(new RegExp(`\\b${name}\\b`));
    }
    // Version patterns: dotted numbers (1.2, 130.0.1), v-prefixed numbers (v12),
    // and "version 12" in any case.
    expect(text).not.toMatch(/\b\d+(?:\.\d+)+\b/);
    expect(text).not.toMatch(/\bv\d+/i);
    expect(text).not.toMatch(/\bversion\s+\d/i);
    // Release dates: month names (case-sensitive, so the verb "may" is allowed)
    // and four-digit years.
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    for (const month of months) {
      expect(text, month).not.toMatch(new RegExp(`\\b${month}\\b`));
    }
    expect(text).not.toMatch(/\b(?:19|20)\d{2}\b/);
  });
});
