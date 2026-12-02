// CSS rules for Presenter_Mode (scenebeat-presenter-mode).
// Validates: Requirements 1.6, 2.3, 2.5, 2.7, 7.2, 7.7, 7.9, 11.7
// Feature: scenebeat-compact-layout. **Validates: Requirements 14.1, 14.3, 14.7**
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/core/contrast';
import { atRulesOf, has, parseCss, values, type Rule } from './cssRules';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const rules = parseCss(css);

/** Top-level rules (no at-rule) that list the exact selector. */
const base = (selector: string): Rule[] =>
  rules.filter((r) => r.atRules.length === 0 && r.selectors.includes(selector));

const anyHas = (rs: Rule[], prop: string, value: RegExp): boolean => rs.some((r) => has(r, prop, value));

/** Resolves `var(--name)` against the top-level `:root` declarations. */
function resolveVar(value: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (m === null) return value.trim();
  const root = base(':root');
  const found = root.flatMap((r) => values(r, m[1]));
  expect(found.length).toBeGreaterThan(0);
  return resolveVar(found[found.length - 1]);
}

describe('presenter CSS', () => {
  it('paints the Presentation_Surface black, fixed over the whole screen (Req 2.3, 2.5)', () => {
    const r = base('.sb-present');
    expect(r.length).toBeGreaterThan(0);
    expect(anyHas(r, 'background', /^#000(000)?$/i)).toBe(true);
    expect(anyHas(r, 'position', /^fixed$/)).toBe(true);
    expect(anyHas(r, 'inset', /^0$/)).toBe(true);
  });

  it('paints the fullscreen ::backdrop black (Req 2.3)', () => {
    expect(anyHas(base('.sb-present::backdrop'), 'background', /^#000(000)?$/i)).toBe(true);
  });

  it('hides the pointer while the controls are hidden (Req 7.2)', () => {
    expect(anyHas(base(".sb-present[data-controls='hidden']"), 'cursor', /^none$/)).toBe(true);
  });

  it('makes hidden controls transparent and inert to the pointer (Req 7.7)', () => {
    const r = base(".sb-present[data-controls='hidden'] .sb-present__controls");
    expect(anyHas(r, 'opacity', /^0$/)).toBe(true);
    expect(anyHas(r, 'pointer-events', /^none$/)).toBe(true);
  });

  it('fades the controls over 200 ms, with no transition in reduced motion (Req 7.9)', () => {
    const controls = base('.sb-present__controls');
    expect(anyHas(controls, 'transition', /\bopacity\s+200ms\b/)).toBe(true);
    expect(anyHas(controls, 'opacity', /^1$/)).toBe(true);
    expect(anyHas(base(".sb-present[data-motion='reduced'] .sb-present__controls"), 'transition', /^none$/)).toBe(
      true,
    );
  });

  it('keeps the controls clear of the safe-area insets (Req 2.7)', () => {
    const controls = base('.sb-present__controls');
    expect(anyHas(controls, 'bottom', /env\(safe-area-inset-bottom/)).toBe(true);
    const horizontal = controls.flatMap((r) => [...values(r, 'max-width'), ...values(r, 'transform')]).join(' ');
    expect(horizontal).toMatch(/env\(safe-area-inset-left/);
    expect(horizontal).toMatch(/env\(safe-area-inset-right/);
  });

  it('draws a focus ring at 3:1 or more against #000 (Req 11.7)', () => {
    const r = base('.sb-present :focus-visible');
    expect(r.length).toBeGreaterThan(0);
    const outline = r.flatMap((x) => values(x, 'outline')).join(' ');
    expect(outline).toMatch(/\bsolid\b/);
    const colourToken = outline.split(/\s+/).find((t) => t.startsWith('#') || t.startsWith('var('));
    expect(colourToken).toBeDefined();
    const colour = resolveVar(colourToken!);
    expect(contrastRatio(colour, '#000000')).toBeGreaterThanOrEqual(3);
  });

  // compact-layout Req 14.1, 14.7: the compact second-row rule is gone (one Transport_Row
  // outside wide), and the 520 px rule applies only to the wide Player.
  it('puts the Present_Button aside on its own centred row only in a wide Player below 520 px (Req 1.6, compact-layout Req 14.7)', () => {
    expect(rules.some((x) => x.selectors.some((s) => /data-layout='compact'\] \.sb-player__aside/.test(s)))).toBe(
      false,
    );
    const in520 = rules.filter((x) =>
      atRulesOf(x, 'container').some((a) => /^@container sb-player \(max-width:\s*519\.98px\)$/.test(a)),
    );
    expect(in520.length).toBeGreaterThan(0);
    for (const x of in520) {
      for (const s of x.selectors) expect(s.startsWith(".sb-app[data-layout='wide'] ")).toBe(true);
    }
    const r = in520.filter((x) => x.selectors.includes(".sb-app[data-layout='wide'] .sb-player__aside"));
    expect(anyHas(r, 'grid-column', /^1\s*\/\s*-1$/)).toBe(true);
    expect(anyHas(r, 'grid-row', /^2$/)).toBe(true);
    expect(anyHas(r, 'justify-self', /^center$/)).toBe(true);
  });

  it('makes the Player the sb-player container and shows one Transport_Row outside wide (compact-layout Req 14.1)', () => {
    expect(anyHas(base('.sb-player'), 'container', /^sb-player\s*\/\s*inline-size$/)).toBe(true);
    const row = base(".sb-app:not([data-layout='wide']) .sb-player__controls");
    expect(anyHas(row, 'display', /^flex$/)).toBe(true);
    expect(anyHas(row, 'flex-wrap', /^wrap$/)).toBe(true);
  });

  it('shows only the Present_Button icon in a Player below 22rem (compact-layout Req 14.3)', () => {
    const narrow = rules.filter((x) =>
      atRulesOf(x, 'container').some((a) => /^@container sb-player \(width\s*<\s*22rem\)$/.test(a)),
    );
    const span = narrow.filter((x) => x.selectors.includes('.sb-present-button > span'));
    expect(anyHas(span, 'display', /^none$/)).toBe(true);
    const button = narrow.filter((x) => x.selectors.includes('.sb-present-button'));
    expect(anyHas(button, 'width', /^44px$/)).toBe(true);
    expect(anyHas(button, 'padding', /^0$/)).toBe(true);
  });
});
