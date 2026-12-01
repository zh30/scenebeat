// Contrast of the Help guide colours (scenebeat-help-guide), read from src/styles/app.css.
// Validates: Requirements 1.4, 4.8
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/core/contrast';
import { parseCss, values, type Rule } from './cssRules';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const rules = parseCss(css);

const base = (selector: string): Rule[] =>
  rules.filter((r) => r.atRules.length === 0 && r.selectors.includes(selector));

/** The last value of `prop` among the top-level rules listing `selector`. */
function decl(selector: string, prop: string): string {
  const found = base(selector).flatMap((r) => values(r, prop));
  expect(found.length, `${selector} { ${prop} }`).toBeGreaterThan(0);
  return found[found.length - 1];
}

/** Resolves `var(--name)` against the top-level `:root` declarations. */
function resolveVar(value: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  return m === null ? value.trim() : resolveVar(decl(':root', m[1]));
}

/** Hex colour of a declaration (through `var()`), e.g. `hex('.sb-help', 'background')`. */
const hex = (selector: string, prop: string): string => {
  const v = resolveVar(decl(selector, prop));
  expect(v).toMatch(/^#[0-9a-f]{6}$/i);
  return v;
};

const toRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb: number[]): string =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/** Composites a colour (`#rrggbb` or `rgba(r, g, b, a)`) over an opaque background, in sRGB. */
function over(colour: string, bg: string): string {
  const rgba = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(colour.trim());
  if (rgba === null) return resolveVar(colour);
  const a = Number(rgba[4]);
  const b = toRgb(bg);
  return toHex([1, 2, 3].map((i, k) => Number(rgba[i]) * a + b[k] * (1 - a)));
}

const TEXT = 4.5;

describe('help guide contrast', () => {
  const ink = resolveVar('var(--sb-ink)');
  const muted = resolveVar('var(--sb-muted)');
  const accent = resolveVar('var(--sb-accent)');
  const surface2 = resolveVar('var(--sb-surface-2)');
  const panel = hex('.sb-help', 'background');

  it('reads the panel and text colours from the stylesheet', () => {
    expect(resolveVar(decl('.sb-help', 'color'))).toBe(ink);
    expect(resolveVar(decl('.sb-guide__p', 'color'))).toBe(ink);
    expect(resolveVar(decl('.sb-guide__eyebrow', 'color'))).toBe(accent);
    expect(resolveVar(decl('.sb-guide__caption', 'color'))).toBe(muted);
  });

  it('keeps ink, muted, and accent text at least 4.5:1 on the panel and the cards (Req 4.8)', () => {
    // Header: the accent glow (strongest at its corner) over the surface base layer.
    const header = decl('.sb-help__header', 'background');
    const glow = /rgba\([^)]*\)/.exec(header)![0];
    const headerBase = resolveVar(header.slice(header.lastIndexOf('),') + 2));
    const pairs: Array<[string, string, string]> = [
      ['ink on panel', ink, panel],
      ['muted on panel (captions, contents links)', muted, panel],
      ['accent on panel (eyebrow)', accent, panel],
      ['ink on surface-2 (code, contents card)', ink, hex('.sb-guide code', 'background')],
      ['muted on contents card', muted, hex('.sb-help__toc', 'background')],
      [
        'accent on step number',
        resolveVar(decl('.sb-guide__steps li::before', 'color')),
        hex('.sb-guide__steps li::before', 'background'),
      ],
      [
        'muted on image fallback',
        resolveVar(decl('.sb-guide__fallback', 'color')),
        hex('.sb-guide__frame', 'background'),
      ],
      ['ink on header base', ink, headerBase],
      ['ink on header glow', ink, over(glow, headerBase)],
      ['muted on surface-2', muted, surface2],
    ];
    for (const [name, fg, bg] of pairs) expect(contrastRatio(fg, bg), name).toBeGreaterThanOrEqual(TEXT);
  });

  it('keeps note titles and bodies at least 4.5:1 on their 8% tone backgrounds (Req 4.8)', () => {
    const tones: Array<[string, string]> = [
      [".sb-guide__note[data-tone='tip']", 'var(--sb-c-keyword-highlight)'],
      [".sb-guide__note[data-tone='limit']", 'var(--sb-c-big-number)'],
      [".sb-guide__note[data-tone='privacy']", 'var(--sb-accent)'],
      ['.sb-guide__note', 'var(--sb-accent)'],
    ];
    for (const [selector, toneVar] of tones) {
      expect(decl(selector, '--sb-tone')).toBe(toneVar);
      const tone = resolveVar(toneVar);
      const background = decl(selector, 'background');
      const m = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(background);
      expect(m, `${selector} background`).not.toBeNull();
      // The background is the tone colour at 8%.
      expect(toHex([Number(m![1]), Number(m![2]), Number(m![3])])).toBe(tone.toLowerCase());
      expect(Number(m![4])).toBe(0.08);
      const noteBg = over(background, panel);
      expect(contrastRatio(tone, noteBg), `${selector} title`).toBeGreaterThanOrEqual(TEXT);
      expect(contrastRatio(ink, noteBg), `${selector} body`).toBeGreaterThanOrEqual(TEXT);
    }
    expect(decl('.sb-guide__note-title', 'color')).toBe('var(--sb-tone)');
  });

  it('keeps key labels at least 4.5:1 on both ends of the key face (Req 4.8)', () => {
    const face = decl('kbd.sb-key', 'background');
    const stops = [...face.matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
    expect(stops.length).toBe(2);
    const label = resolveVar(decl('kbd.sb-key', 'color'));
    for (const stop of stops) expect(contrastRatio(label, stop), stop).toBeGreaterThanOrEqual(TEXT);
    // The "+" between keys sits on the panel.
    expect(contrastRatio(resolveVar(decl('.sb-key-combo', 'color')), panel)).toBeGreaterThanOrEqual(TEXT);
  });

  it('keeps table header text at least 4.5:1 on the header background (Req 4.8)', () => {
    const th = ".sb-guide__table th[scope='col']";
    expect(contrastRatio(resolveVar(decl(th, 'color')), hex(th, 'background'))).toBeGreaterThanOrEqual(TEXT);
    expect(contrastRatio(resolveVar(decl('.sb-guide__table caption', 'color')), panel)).toBeGreaterThanOrEqual(TEXT);
  });

  it('keeps the Help_Button icon at least 3:1 on the App_Bar background (Req 1.4)', () => {
    const appBarBg = hex('body', 'background');
    const icon = resolveVar(decl('.sb-help-button', 'color'));
    expect(contrastRatio(icon, appBarBg)).toBeGreaterThanOrEqual(3);
    // Hover: ink on the surface-2 fill.
    const hover = rules.find((r) => r.selectors.includes('.sb-help-button:hover'));
    expect(hover).toBeDefined();
    const hoverBg = resolveVar(values(hover!, 'background')[0]);
    const hoverFg = resolveVar(values(hover!, 'color')[0]);
    expect(contrastRatio(hoverFg, hoverBg)).toBeGreaterThanOrEqual(3);
  });
});
