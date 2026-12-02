/**
 * Content tests of the help guide (scenebeat-help-guide criteria 6.4, 6.5, 7.1 to 7.14,
 * 9.1, 12.1, 12.3): the Guide_Content is checked, ordered, and pinned to the app.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIDE_SECTIONS } from '../src/content/guide.ts';
import { GUIDE_IMAGES } from '../src/content/guideImages.ts';
import { checkGuide, KEY_LABELS, type GuideBlock, type GuideSection, type Inline, type RichText } from '../src/core/guide.ts';
import { ASPECT_RATIOS } from '../src/core/aspectRatio.ts';
import { NEXT_KEYS, PREVIOUS_KEYS } from '../src/core/presenterKeys.ts';
import { formatExportFilename, formatSubtitleFilename, formatVideoFilename } from '../src/core/exportFilename.ts';

const SRC = join(__dirname, '..', 'src');

// ---------- Helpers over the Guide_Content ----------

function section(id: string): GuideSection {
  const found = GUIDE_SECTIONS.find((s) => s.id === id);
  if (found === undefined) throw new Error(`no section ${id}`);
  return found;
}

function inlineText(inline: Inline): string {
  if (typeof inline === 'string') return inline;
  if (inline.k === 'keys') return inline.keys.join('+');
  return inline.text;
}

function richText(text: RichText): string {
  return text.map(inlineText).join('');
}

/** Every RichText of a block (paragraphs, list items, table cells, notes). */
function richTextsOf(block: GuideBlock): RichText[] {
  switch (block.kind) {
    case 'paragraph':
    case 'note':
      return [block.text];
    case 'list':
      return [...block.items];
    case 'table':
      return block.rows.flatMap((row) => [...row]);
    default:
      return [];
  }
}

/** Every plain text of a block, including titles, captions, and headers. */
function textsOf(block: GuideBlock): string[] {
  const out = richTextsOf(block).map(richText);
  if (block.kind === 'subheading') out.push(block.title);
  if (block.kind === 'note' && block.title !== undefined) out.push(block.title);
  if (block.kind === 'table') out.push(block.id, block.caption, ...block.header);
  if (block.kind === 'figure') out.push(block.file);
  return out;
}

function sectionText(s: GuideSection): string {
  return [s.title, ...s.blocks.flatMap(textsOf)].join('\n');
}

function allInlines(): Inline[] {
  return GUIDE_SECTIONS.flatMap((s) => s.blocks.flatMap(richTextsOf).flatMap((t) => [...t]));
}

function table(sectionId: string, tableId: string): Extract<GuideBlock, { kind: 'table' }> {
  const found = section(sectionId).blocks.find(
    (b): b is Extract<GuideBlock, { kind: 'table' }> => b.kind === 'table' && b.id === tableId,
  );
  if (found === undefined) throw new Error(`no table ${tableId} in ${sectionId}`);
  return found;
}

/** The `keys` inlines of a cell, each as its key list. */
function keysOf(cell: RichText): string[][] {
  return cell.flatMap((inline) => (typeof inline !== 'string' && inline.k === 'keys' ? [[...inline.keys]] : []));
}

function codesOf(cell: RichText): string[] {
  return cell.flatMap((inline) => (typeof inline !== 'string' && inline.k === 'code' ? [inline.text] : []));
}

/** Key cells of the navigation rows of a table, by the plain text of its action column. */
function navigationKeys(rows: readonly (readonly RichText[])[], actionColumn: number, keysColumn: number): Map<string, string[][]> {
  const map = new Map<string, string[][]>();
  for (const row of rows) map.set(richText(row[actionColumn]!), keysOf(row[keysColumn]!));
  return map;
}

const EXPECTED_NAVIGATION: readonly [string, string[][]][] = [
  ['Next scene', NEXT_KEYS.map((k) => [k])],
  ['Previous scene', PREVIOUS_KEYS.map((k) => [k])],
  ['First scene', [['Home']]],
  ['Last scene', [['End']]],
  ['Leave the presentation', [['Escape']]],
];

// ---------- String literals of the app source ----------

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

function decodeEscape(ch: string): string {
  switch (ch) {
    case 'n':
      return '\n';
    case 't':
      return '\t';
    default:
      return ch;
  }
}

/**
 * The string literals of a TypeScript source: quoted strings, the static parts of
 * template literals, and JSX text between tags. Comments are skipped.
 */
function stringLiterals(source: string, jsx: boolean): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i]!;
    const next = source[i + 1];
    if (ch === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      i = end < 0 ? source.length : end;
    } else if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
    } else if (ch === "'" || ch === '"') {
      let text = '';
      i += 1;
      while (i < source.length && source[i] !== ch && source[i] !== '\n') {
        if (source[i] === '\\') {
          text += decodeEscape(source[i + 1] ?? '');
          i += 2;
        } else {
          text += source[i];
          i += 1;
        }
      }
      out.push(text);
      i += 1;
    } else if (ch === '`') {
      let text = '';
      i += 1;
      while (i < source.length && source[i] !== '`') {
        if (source[i] === '\\') {
          text += decodeEscape(source[i + 1] ?? '');
          i += 2;
        } else if (source[i] === '$' && source[i + 1] === '{') {
          out.push(text);
          text = '';
          let depth = 1;
          i += 2;
          while (i < source.length && depth > 0) {
            if (source[i] === '{') depth += 1;
            if (source[i] === '}') depth -= 1;
            i += 1;
          }
        } else {
          text += source[i];
          i += 1;
        }
      }
      out.push(text);
      i += 1;
    } else {
      i += 1;
    }
  }
  if (jsx) {
    for (const match of source.matchAll(/>([^<>{}]+)</g)) {
      const text = match[1]!.replace(/\s+/g, ' ').trim();
      if (text !== '') out.push(text);
    }
  }
  return out;
}

const APP_LITERALS: readonly string[] = sourceFiles(SRC)
  .filter((path) => !relative(SRC, path).startsWith(`content${sep}`))
  .flatMap((path) => stringLiterals(readFileSync(path, 'utf8'), path.endsWith('.tsx')));

function inAppLiteral(text: string): boolean {
  return APP_LITERALS.some((literal) => literal.includes(text));
}

// ---------- Tests ----------

describe('Guide_Content', () => {
  it('passes the Guide_Checker with the Guide_Image_Definition', () => {
    expect(checkGuide(GUIDE_SECTIONS, GUIDE_IMAGES)).toEqual([]);
  });

  it('has the sections of criterion 7.1 in order', () => {
    expect(GUIDE_SECTIONS.map((s) => [s.id, s.title])).toEqual([
      ['getting-started', 'Getting started'],
      ['scene-styles', 'Scene styles'],
      ['editing-scenes', 'Editing scenes'],
      ['video-shapes', 'Video shapes'],
      ['preview-playback', 'Preview and playback'],
      ['presenting', 'Presenting full screen'],
      ['exporting', 'Exporting'],
      ['install-offline', 'Install and offline'],
      ['saved-work-privacy', 'Saved work and privacy'],
      ['ai-assistant', 'Using with an AI assistant'],
      ['keyboard-shortcuts', 'Keyboard shortcuts'],
      ['faq', 'FAQ and troubleshooting'],
    ]);
  });

  it('places each Guide_Image in the section of the design table', () => {
    const figures = Object.fromEntries(
      GUIDE_SECTIONS.map((s) => [s.id, s.blocks.flatMap((b) => (b.kind === 'figure' ? [b.file] : []))]),
    );
    expect(figures).toEqual({
      'getting-started': ['transcript-panel.png'],
      'scene-styles': ['scene-styles.png'],
      'editing-scenes': ['scene-editing.png'],
      'video-shapes': ['video-shapes.png'],
      'preview-playback': ['preview-desktop.png', 'preview-phone.png'],
      presenting: ['presenting.png'],
      exporting: ['download-panel.png'],
      'install-offline': [],
      'saved-work-privacy': [],
      'ai-assistant': [],
      'keyboard-shortcuts': [],
      faq: [],
    });
  });

  it('lists exactly the Key_Map keys in the presenter-keys table', () => {
    const rows = table('presenting', 'presenter-keys').rows;
    expect([...navigationKeys(rows, 0, 1)]).toEqual(EXPECTED_NAVIGATION);
  });

  it('lists exactly the Key_Map keys in the keyboard-shortcuts navigation rows', () => {
    const rows = table('keyboard-shortcuts', 'keyboard-shortcuts').rows.filter((row) => richText(row[0]!) === 'Presenting');
    const keys = navigationKeys(rows, 1, 2);
    for (const [action, expected] of EXPECTED_NAVIGATION) {
      expect(keys.get(action), action).toEqual(expected);
    }
  });

  it('matches ASPECT_RATIOS in the aspect-ratios table', () => {
    const rows = table('video-shapes', 'aspect-ratios').rows.map((row) => row.map(richText));
    expect(rows).toEqual(ASPECT_RATIOS.map((r) => [r.label, `${r.width} × ${r.height}`, r.hint]));
  });

  it('names the export files exactly as exportFilename.ts forms them', () => {
    const d = new Date(2026, 9, 31, 20, 30, 0);
    const names = table('exporting', 'export-files').rows.map((row) => codesOf(row[1]!)[0]);
    expect(names).toEqual([
      formatVideoFilename('16:9', 'mp4', d),
      formatSubtitleFilename(d, 'srt'),
      formatExportFilename(d),
    ]);
  });

  it('writes every UI name as a string literal of the app source', () => {
    const uiNames = [
      ...new Set(allInlines().flatMap((inline) => (typeof inline !== 'string' && inline.k === 'ui' ? [inline.text] : []))),
    ];
    expect(uiNames.length).toBeGreaterThan(0);
    expect(uiNames.filter((name) => !inAppLiteral(name))).toEqual([]);
  });

  it('contains no link to an outside page', () => {
    const texts = [
      ...GUIDE_SECTIONS.map(sectionText),
      ...GUIDE_IMAGES.flatMap((image) => [image.alt, image.caption]),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(/https?:|www\./i);
    }
  });

  it('mentions the Help_Button and the 300 ms Regeneration_Delay in getting-started', () => {
    const s = section('getting-started');
    const uiNames = s.blocks.flatMap(richTextsOf).flatMap((t) => [...t]).filter((i) => typeof i !== 'string' && i.k === 'ui');
    expect(uiNames.map(inlineText)).toContain('Help');
    expect(sectionText(s)).toContain('300 ms');
  });

  it('states the 9:16 safe area in video-shapes', () => {
    const text = sectionText(section('video-shapes'));
    expect(text).toContain('12%');
    expect(text).toContain('20%');
  });

  it.each(['presenting', 'exporting', 'install-offline', 'ai-assistant'])('states the browser limits in %s', (id) => {
    expect(section(id).blocks.some((b) => b.kind === 'note' && b.tone === 'limit')).toBe(true);
  });

  it('answers the six questions of criterion 7.12 in faq', () => {
    const s = section('faq');
    const headings = s.blocks.flatMap((b) => (b.kind === 'subheading' ? [b.title] : []));
    const questions: readonly RegExp[] = [
      /video option.*disabled/i,
      /webm.*(length|duration)/i,
      /full screen.*iphone/i,
      /video export stop/i,
      /transcript.*saved/i,
      /start over/i,
    ];
    for (const question of questions) {
      expect(headings.some((h) => question.test(h)), String(question)).toBe(true);
    }
    expect(sectionText(s)).toContain('Clear');
  });

  // ---------- scenebeat-compact-layout Requirement 17 ----------

  /** The `ui` inline texts of a section. */
  function uiNamesOf(id: string): string[] {
    return section(id)
      .blocks.flatMap(richTextsOf)
      .flatMap((t) => [...t])
      .flatMap((i) => (typeof i !== 'string' && i.k === 'ui' ? [i.text] : []));
  }

  it('describes the medium side switch in getting-started (criterion 17.1)', () => {
    const items = section('getting-started').blocks.flatMap((b) => (b.kind === 'list' ? b.items.map(richText) : []));
    const medium = items.find((t) => t.startsWith('Medium windows'));
    expect(medium).toBeDefined();
    expect(medium).toContain('Download below it');
    expect(medium).toContain('switch');
    expect(uiNamesOf('getting-started')).toEqual(expect.arrayContaining(['Transcript', 'Scenes']));
    expect(items.some((t) => t.startsWith('Wide windows show three columns'))).toBe(true);
    expect(items.some((t) => t.includes('one panel at a time') && t.includes('tab bar'))).toBe(true);
  });

  it('describes the Download_Bar controls in exporting (criterion 17.2)', () => {
    const names = uiNamesOf('exporting');
    expect(names).toEqual(expect.arrayContaining(['Video', 'Subtitles', 'Storyboard (JSON)', 'SRT', 'VTT', 'Cancel']));
    expect(names).not.toContain('WebVTT');
    const text = sectionText(section('exporting'));
    expect(text).toContain('16:9 · 42.5 seconds · no sound');
    expect(text).toMatch(/progress bar, the percentage, the scene number, and Cancel replace the download button/);
  });

  it('mentions the shape tooltip in video-shapes (criterion 17.3)', () => {
    const text = sectionText(section('video-shapes'));
    expect(text).toMatch(/small buttons/);
    expect(text).toMatch(/tooltip/);
  });

  it('mentions the icon-only Present button in presenting (criterion 17.5)', () => {
    expect(sectionText(section('presenting'))).toMatch(/small screens Present shows only its icon/);
  });

  it('lists the Side panel switch keys in keyboard-shortcuts (criterion 17.4)', () => {
    const rows = table('keyboard-shortcuts', 'keyboard-shortcuts').rows.filter(
      (row) => richText(row[0]!) === 'Side panel switch',
    );
    expect(rows.map((row) => [richText(row[1]!), keysOf(row[2]!)])).toEqual([
      ['Other option', [['ArrowLeft'], ['ArrowRight']]],
      ['First or last option', [['Home'], ['End']]],
    ]);
  });

  it('has a KEY_LABELS entry for every key it names', () => {
    const keys = allInlines().flatMap((inline) => (typeof inline !== 'string' && inline.k === 'keys' ? [...inline.keys] : []));
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((k) => !Object.prototype.hasOwnProperty.call(KEY_LABELS, k))).toEqual([]);
  });
});
