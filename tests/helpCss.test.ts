// CSS rules for the Help_Button and the Help_Dialog (scenebeat-help-guide).
// Validates: Requirements 1.3, 1.5, 2.12, 2.13, 4.1, 4.2, 4.3, 4.4, 4.6, 4.7, 4.9, 12.5
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { atRulesOf, has, parseCss, values, type Rule } from './cssRules';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const rules = parseCss(css);

/** Rules that list the exact selector, with no enclosing at-rule. */
const base = (selector: string): Rule[] =>
  rules.filter((r) => r.atRules.length === 0 && r.selectors.includes(selector));

/** Rules that list the exact selector inside an at-rule header matching `header`. */
const within = (header: RegExp, selector: string): Rule[] =>
  rules.filter((r) => r.selectors.includes(selector) && r.atRules.some((a) => header.test(a)));

const anyHas = (rs: Rule[], prop: string, value: RegExp): boolean => rs.some((r) => has(r, prop, value));

/** The last value of `prop` across the rules, in source order. */
const lastValue = (rs: Rule[], prop: string): string | undefined => rs.flatMap((r) => values(r, prop)).at(-1);

/** Parses `<n>px` or `<n>rem` (16 px per rem) into CSS px. */
function px(value: string | undefined): number {
  const m = /^(-?[\d.]+)(px|rem)$/.exec((value ?? '').trim());
  expect(m, `not a px or rem length: ${value}`).not.toBeNull();
  return Number(m![1]) * (m![2] === 'rem' ? 16 : 1);
}

/** Durations (in ms) of an `animation` or `transition` value. */
function durationsMs(value: string): number[] {
  return [...value.matchAll(/(?<![\w.-])([\d.]+)(ms|s)\b/g)].map((m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1));
}

const REDUCE = /^@media \(prefers-reduced-motion: reduce\)$/;
const NO_PREFERENCE = /^@media \(prefers-reduced-motion: no-preference\)$/;
const WCO = /^@media \(display-mode: window-controls-overlay\)$/;

describe('help guide CSS', () => {
  it('makes the Article_Region scroll vertically with overscroll contained (Req 4.6)', () => {
    const region = base('.sb-help__region');
    expect(region.length).toBeGreaterThan(0);
    expect(lastValue(region, 'overflow-y')).toBe('auto');
    expect(lastValue(region, 'overflow-x')).toBe('hidden');
    expect(lastValue(region, 'overscroll-behavior')).toBe('contain');
    expect(lastValue(region, 'min-height')).toBe('0');
  });

  it('keeps the dialog itself from scrolling (Req 4.1, 4.2, 4.6)', () => {
    expect(lastValue(base('.sb-help'), 'overflow')).toBe('hidden');
  });

  it('sizes the panel within 960 px and 24 px from every edge, and the compact sheet full screen (Req 4.1, 4.2)', () => {
    const panel = base('.sb-help');
    expect(lastValue(panel, 'width')).toBe('min(960px, 100vw - 48px)');
    expect(values(panel[0], 'height')).toContain('min(100dvh - 48px, 60rem)');
    expect(lastValue(panel, 'margin')).toBe('auto');
    const sheet = base(".sb-help[data-layout='compact']");
    expect(lastValue(sheet, 'width')).toBe('100%');
    expect(lastValue(sheet, 'height')).toBe('100dvh');
    expect(lastValue(sheet, 'margin')).toBe('0');
  });

  it('turns the entrance off with reduced motion (Req 2.12)', () => {
    for (const selector of ['.sb-help[open]', '.sb-help--fallback']) {
      expect(lastValue(within(REDUCE, selector), 'animation'), selector).toBe('none');
    }
  });

  it('scrolls smoothly only when no reduced-motion preference is set (Req 2.12)', () => {
    const smooth = rules.filter((r) => has(r, 'scroll-behavior', /^smooth$/));
    expect(smooth.some((r) => r.selectors.includes('.sb-help__region'))).toBe(true);
    for (const r of smooth.filter((x) => x.selectors.some((s) => s.includes('.sb-help')))) {
      expect(r.atRules.some((a) => NO_PREFERENCE.test(a)), r.selectors.join(', ')).toBe(true);
    }
  });

  it('opens with an entrance of at most 200 ms and no longer exit (Req 2.13)', () => {
    for (const selector of ['.sb-help[open]', '.sb-help--fallback']) {
      const animation = lastValue(base(selector), 'animation');
      expect(animation, selector).toMatch(/\bsb-dialog-in\b/);
      const ms = durationsMs(animation!);
      expect(ms.length).toBeGreaterThan(0);
      expect(Math.max(...ms)).toBeLessThanOrEqual(200);
    }
    // No animation or transition on the dialog surface runs longer than 200 ms.
    const surface = rules.filter((r) => r.selectors.some((s) => /^\.sb-help(?![\w-])/.test(s)));
    for (const r of surface) {
      for (const v of [...values(r, 'animation'), ...values(r, 'transition')]) {
        for (const ms of durationsMs(v)) expect(ms, `${r.selectors.join(', ')}: ${v}`).toBeLessThanOrEqual(200);
      }
    }
  });

  it('makes the Help_Button a no-drag area of the Window_Controls_Overlay title bar (Req 1.5)', () => {
    const noDrag = rules.filter((r) => r.atRules.some((a) => WCO.test(a)) && has(r, 'app-region', /^no-drag$/));
    expect(noDrag.length).toBeGreaterThan(0);
    expect(noDrag.every((r) => has(r, '-webkit-app-region', /^no-drag$/))).toBe(true);

    document.body.innerHTML =
      '<header class="sb-appbar"><span class="sb-install"></span><button type="button" class="sb-help-button" aria-label="Help"></button></header>';
    const button = document.querySelector('.sb-help-button')!;
    const selectors = noDrag.flatMap((r) => r.selectors);
    expect(selectors.some((s) => button.matches(s))).toBe(true);
    document.body.innerHTML = '';
  });

  it('repeats no Layout_Mode breakpoint in a media query of the help rules (Req 4.3)', () => {
    const help = rules.filter((r) => r.selectors.some((s) => s.includes('.sb-help')));
    expect(help.length).toBeGreaterThan(0);
    for (const r of help) {
      for (const header of atRulesOf(r, 'media')) {
        expect(header, r.selectors.join(', ')).not.toMatch(/(?<!\d)(560|768|1279|1280)(?!\d)/);
        expect(header, r.selectors.join(', ')).not.toMatch(/\b(min-|max-)?(width|height)\b/);
      }
    }
  });

  it('shows the contents column only from a 720 px dialog width, never in compact (Req 4.4, 4.5)', () => {
    const column = /^@container sb-help \(min-width: 720px\)$/;
    const layout = within(column, ".sb-help:not([data-layout='compact']) .sb-help__layout");
    expect(lastValue(layout, 'display')).toBe('grid');
    const toc = within(column, ".sb-help:not([data-layout='compact']) .sb-help__toc");
    expect(lastValue(toc, 'position')).toBe('sticky');
    expect(lastValue(toc, 'top')).toBe('0');
    // Every sb-help container query uses the 720 px threshold.
    const helpContainers = rules
      .flatMap((r) => atRulesOf(r, 'container'))
      .filter((a) => /^@container sb-help\s/.test(a));
    expect(helpContainers.length).toBeGreaterThan(0);
    expect(helpContainers.every((a) => column.test(a))).toBe(true);
    expect(lastValue(base('.sb-help'), 'container')).toBe('sb-help / inline-size');
  });

  it('sets body text at 1rem or larger, line height 1.5 or more, and at most 72ch (Req 4.7)', () => {
    const p = base('.sb-guide__p');
    expect(px(lastValue(p, 'font-size'))).toBeGreaterThanOrEqual(16);
    expect(Number(lastValue(p, 'line-height'))).toBeGreaterThanOrEqual(1.5);
    const maxWidth = /^([\d.]+)ch$/.exec(lastValue(p, 'max-width') ?? '');
    expect(maxWidth).not.toBeNull();
    expect(Number(maxWidth![1])).toBeLessThanOrEqual(72);
    const layout = /^([\d.]+)ch$/.exec(lastValue(base('.sb-help__layout'), 'max-width') ?? '');
    expect(Number(layout![1])).toBeLessThanOrEqual(72);
  });

  it('gives the Help_Button a 32 px hit area on a fine pointer and 44 px on a coarse one (Req 1.3)', () => {
    const button = base('.sb-help-button');
    expect(px(lastValue(button, 'width'))).toBeGreaterThanOrEqual(32);
    expect(px(lastValue(button, 'height'))).toBeGreaterThanOrEqual(32);
    const coarse = within(/^@media \(pointer: coarse\)$/, '.sb-help-button');
    expect(px(lastValue(coarse, 'width'))).toBeGreaterThanOrEqual(44);
    expect(px(lastValue(coarse, 'height'))).toBeGreaterThanOrEqual(44);
    // Every other size the button gets (the title bar) stays at least 32 px.
    const sized = rules.filter(
      (r) =>
        r.selectors.some((s) => /\.sb-help-button$/.test(s)) &&
        !r.atRules.some((a) => /pointer: coarse/.test(a)) &&
        (values(r, 'width').length > 0 || values(r, 'height').length > 0),
    );
    for (const r of sized) {
      for (const v of [...values(r, 'width'), ...values(r, 'height')]) expect(px(v)).toBeGreaterThanOrEqual(32);
    }
  });

  it('scrolls tables sideways in their own wrapper (Req 4.9)', () => {
    const wrap = base('.sb-guide__table-wrap');
    expect(lastValue(wrap, 'overflow-x')).toBe('auto');
    expect(anyHas(wrap, 'overscroll-behavior-x', /^contain$/)).toBe(true);
  });

  it('lets inline code wrap anywhere so it reflows at 200% (Req 4.9)', () => {
    expect(lastValue(base('.sb-guide code'), 'overflow-wrap')).toBe('anywhere');
  });
});
