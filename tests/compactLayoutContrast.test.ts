// Contrast of the compact-layout controls (scenebeat-compact-layout), read from src/styles/app.css.
// Validates: Requirements 4.6, 15.7, 16.5
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/core/contrast';
import { parseCss, values, type Rule } from './cssRules';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const rules = parseCss(css);

/** Rules listing `selector`: top-level only by default, or inside the given at-rule. */
const rulesOf = (selector: string, atRule?: string): Rule[] =>
  rules.filter(
    (r) =>
      r.selectors.includes(selector) &&
      (atRule === undefined ? r.atRules.length === 0 : r.atRules.includes(atRule)),
  );

/** The last value of `prop` among the rules listing `selector`. */
function decl(selector: string, prop: string, atRule?: string): string {
  const found = rulesOf(selector, atRule).flatMap((r) => values(r, prop));
  expect(found.length, `${atRule ?? ''} ${selector} { ${prop} }`).toBeGreaterThan(0);
  return found[found.length - 1];
}

/** Resolves `var(--name)` against the top-level `:root` declarations. */
function resolveVar(value: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  return m === null ? value.trim() : resolveVar(decl(':root', m[1]));
}

const toRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb: number[]): string =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/** Composites a colour (`#rrggbb`, `var()`, or `rgba(r, g, b, a)`) over an opaque background, in sRGB. */
function over(colour: string, bg: string): string {
  const value = resolveVar(colour);
  const rgba = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(value);
  if (rgba === null) {
    expect(value, colour).toMatch(/^#[0-9a-f]{6}$/i);
    return value;
  }
  const a = Number(rgba[4]);
  const b = toRgb(bg);
  return toHex([1, 2, 3].map((i, k) => Number(rgba[i]) * a + b[k] * (1 - a)));
}

const TEXT = 4.5;
const ICON = 3;
const HOVER = '@media (hover: hover) and (pointer: fine)';

const ink = resolveVar('var(--sb-ink)');
const muted = resolveVar('var(--sb-muted)');
const accent = resolveVar('var(--sb-accent)');
const bg = resolveVar('var(--sb-bg)');
const surface = resolveVar('var(--sb-surface)');
const surface2 = resolveVar('var(--sb-surface-2)');
const soft = 'var(--sb-accent-soft)';

/** The text colour of a control: its own `color`, else the inherited ink. */
const colourOf = (selector: string, atRule?: string): string => {
  const found = rulesOf(selector, atRule).flatMap((r) => values(r, 'color'));
  return found.length === 0 ? ink : resolveVar(found[found.length - 1]);
};

type Pair = [name: string, fg: string, bg: string, min: number];

const check = (pairs: Pair[]): void => {
  for (const [name, fg, back, min] of pairs) {
    expect(contrastRatio(fg, back), name).toBeGreaterThanOrEqual(min);
  }
};

describe('compact layout contrast', () => {
  // Panels are --sb-surface; the Tab_Bar sits on the page background.
  const panel = over(decl('.sb-panel', 'background'), bg);
  const tabBar = over(decl('body', 'background'), bg);

  it('reads the backgrounds the pairs assume', () => {
    expect(panel).toBe(surface);
    expect(tabBar).toBe(bg);
    expect(rulesOf('.sb-tabbar').flatMap((r) => values(r, 'background'))).toEqual([]);
  });

  it('keeps the Choice_Line at least 4.5:1 on the Download_Panel, in the info line colour (Req 4.6)', () => {
    const choice = colourOf('.sb-download-bar__choice');
    expect(choice).toBe(colourOf('.sb-export-panel__info'));
    check([['Choice_Line on Download_Panel', choice, panel, TEXT]]);
  });

  it('keeps the Format_Toggles and the Subtitle_Switch readable in every state (Req 16.5)', () => {
    const toggleBg = over(decl('.sb-format__option', 'background'), panel);
    const checkedBg = over(decl('.sb-format__option--checked', 'background'), panel);
    const subBg = over(decl('.sb-format__sub', 'background'), panel);
    const subCheckedBg = over(decl('.sb-format__sub-option--checked', 'background'), subBg);
    // Hover changes only the border, so the icon stays on the normal fill.
    expect(rulesOf('.sb-format__option:hover:not(.sb-format__option--disabled)', HOVER)).toHaveLength(1);
    expect(
      values(rulesOf('.sb-format__option:hover:not(.sb-format__option--disabled)', HOVER)[0], 'background'),
    ).toEqual([]);
    check([
      ['Format_Toggle icon (ink on surface-2)', colourOf('.sb-format__option'), toggleBg, ICON],
      ['Format_Toggle checked icon (accent on soft over surface)', colourOf('.sb-format__option--checked'), checkedBg, ICON],
      ['Subtitle segment text', colourOf('.sb-format__sub-option'), subBg, TEXT],
      ['Subtitle segment checked text', colourOf('.sb-format__sub-option--checked'), subCheckedBg, TEXT],
    ]);
  });

  it('keeps the Download_Button and Cancel readable, normal and hover (Req 16.5)', () => {
    const primaryBg = over(decl('.sb-button--primary', 'background'), panel);
    const primaryHoverBg = over(decl('.sb-button--primary:hover:not(:disabled)', 'background', HOVER), panel);
    const softBg = over(decl('.sb-button--soft', 'background'), panel);
    const primaryFg = colourOf('.sb-button--primary');
    const softFg = colourOf('.sb-button--soft');
    check([
      ['Download_Button label and icon', primaryFg, primaryBg, TEXT],
      ['Download_Button hover', primaryFg, primaryHoverBg, TEXT],
      ['Cancel label', softFg, softBg, TEXT],
      ['Render percentage', colourOf('.sb-render__percent'), panel, TEXT],
      ['Render scene text', colourOf('.sb-render__scene'), panel, TEXT],
    ]);
  });

  it('keeps the Side_Switch options readable in every state (Req 16.5)', () => {
    const switchBg = over(decl('.sb-side-switch', 'background'), panel);
    const selectedBg = over(decl(".sb-side-switch__option[aria-selected='true']", 'background'), switchBg);
    const option = colourOf('.sb-side-switch__option');
    const hover = colourOf(".sb-side-switch__option:hover:not([aria-selected='true'])", HOVER);
    const selected = colourOf(".sb-side-switch__option[aria-selected='true']");
    expect(switchBg).toBe(surface);
    expect(selected).toBe(accent);
    check([
      ['Side_Switch option', option, switchBg, TEXT],
      ['Side_Switch hover', hover, switchBg, TEXT],
      ['Side_Switch selected (accent on soft over surface)', selected, selectedBg, TEXT],
    ]);
  });

  it('keeps the Ratio_Buttons readable in every state (Req 16.5)', () => {
    const optionBg = over(decl('.sb-ratio__option', 'background'), panel);
    const checkedBg = over(decl('.sb-ratio__option--checked', 'background'), panel);
    const label = colourOf('.sb-ratio__option');
    // The shape is the Ratio_Button's icon: its border, filled when checked.
    const shape = resolveVar(
      decl(
        ".sb-ratio[data-variant='buttons'] .sb-ratio__option:not(.sb-ratio__option--checked) .sb-ratio__shape",
        'border-color',
      ),
    );
    const checkedShape = resolveVar(decl('.sb-ratio__option--checked .sb-ratio__shape', 'border-color'));
    const checkedShapeFill = over(decl('.sb-ratio__option--checked .sb-ratio__shape', 'background'), checkedBg);
    check([
      ['Ratio_Button label', label, optionBg, TEXT],
      ['Ratio_Button checked label', label, checkedBg, TEXT],
      ['Ratio_Button shape', shape, optionBg, ICON],
      ['Ratio_Button checked shape', checkedShape, checkedBg, ICON],
      ['Ratio_Button checked shape fill', checkedShape, checkedShapeFill, ICON],
    ]);
  });

  it('keeps the Transport_Row controls readable, normal and hover (Req 16.5)', () => {
    const iconBg = over(decl('.sb-icon-button', 'background'), panel);
    const iconHoverBg = over(decl('.sb-icon-button:hover:not(:disabled)', 'background', HOVER), panel);
    const playBg = over(decl('.sb-play-button', 'background'), panel);
    const playHoverBg = over(decl('.sb-play-button:hover:not(:disabled)', 'background', HOVER), panel);
    const presentBg = over(decl('.sb-present-button', 'background'), panel);
    check([
      ['Previous / Next icon', colourOf('.sb-icon-button'), iconBg, ICON],
      ['Previous / Next hover', colourOf('.sb-icon-button'), iconHoverBg, ICON],
      ['Play icon', colourOf('.sb-play-button'), playBg, ICON],
      ['Play hover', colourOf('.sb-play-button'), playHoverBg, ICON],
      ['Present label and icon', colourOf('.sb-present-button'), presentBg, TEXT],
      ['Position label', colourOf('.sb-player__position'), panel, TEXT],
    ]);
  });

  it('keeps the Tab_Icons at least 3:1 and the labels and badge at least 4.5:1 on the Tab_Bar (Req 15.7, 16.5)', () => {
    const tab = colourOf('.sb-tabbar__tab');
    const hover = colourOf(".sb-tabbar__tab:hover:not([aria-selected='true'])", HOVER);
    const selected = colourOf(".sb-tabbar__tab[aria-selected='true']");
    const selectedBg = over(decl(".sb-tabbar__tab[aria-selected='true']", 'background'), tabBar);
    // The icon has no colour of its own: it takes the tab (label) colour through currentColor.
    expect(rulesOf('.sb-tabbar__tab svg').flatMap((r) => values(r, 'color'))).toEqual([]);
    expect(selected).toBe(accent);
    expect(over(soft, bg)).toBe(selectedBg);
    const badgeBg = over(decl('.sb-tabbar__percent', 'background'), selectedBg);
    expect(badgeBg).toBe(surface2);
    check([
      ['Tab label and icon', tab, tabBar, TEXT],
      ['Tab hover', hover, tabBar, TEXT],
      ['Selected tab (accent on soft over bg)', selected, selectedBg, TEXT],
      ['Download badge (ink on surface-2)', colourOf('.sb-tabbar__percent'), badgeBg, TEXT],
      ['New result dot on Tab_Bar', over(decl('.sb-tabbar__dot', 'background'), tabBar), tabBar, ICON],
      ['New result dot on selected tab', over(decl('.sb-tabbar__dot', 'background'), tabBar), selectedBg, ICON],
    ]);
    expect(contrastRatio(muted, bg)).toBeGreaterThanOrEqual(TEXT);
  });
});
