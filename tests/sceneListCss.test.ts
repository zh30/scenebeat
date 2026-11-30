// CSS rules for the Scene_List rows (scenebeat-scene-list).
// Validates: Requirements 1.4, 1.8, 3.11, 3.13, 5.5, 5.6, 5.7, 5.11, 5.12, 11.9, 12.3, 12.4, 12.5,
// 13.8, 13.9
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { atRulesOf, has, inMedia, parseCss, rulesStyling, subject, values, type Rule } from './cssRules';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const rules = parseCss(css);

const ANIMATED = ['sb-list__item', 'sb-list__row', 'sb-chip', 'sb-row__action'] as const;
const ALLOWED_PROPS = new Set(['background-color', 'border-color', 'opacity']);

const inMediaMatching = (r: Rule, re: RegExp): boolean => atRulesOf(r, 'media').some((a) => re.test(a));

/** Base rules: not inside any at-rule, so they apply everywhere. */
const baseRules = (className: string): Rule[] =>
  rulesStyling(rules, className).filter((r) => r.atRules.length === 0);

/** Splits a comma list at the top level (commas inside parentheses stay). */
function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}

const toMs = (t: string): number => (t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000);

/** Each transition item as { prop, durationMs } (duration is the first time value). */
function transitionItems(value: string): Array<{ prop: string; durationMs: number }> {
  return splitTopLevel(value).map((item) => {
    const tokens = item.replace(/\([^)]*\)/g, '()').split(/\s+/);
    const times = tokens.filter((t) => /^-?\d*\.?\d+m?s$/.test(t));
    return { prop: tokens[0], durationMs: times.length > 0 ? toMs(times[0]) : 0 };
  });
}

describe('Scene_List CSS', () => {
  it('.sb-list__text clamps to two lines, hides overflow, and breaks long words (Req 1.4, 1.8)', () => {
    const text = rulesStyling(rules, 'sb-list__text');
    expect(text.some((r) => has(r, '-webkit-line-clamp', /^2$/))).toBe(true);
    expect(text.some((r) => has(r, 'overflow', /^hidden$/))).toBe(true);
    expect(text.some((r) => has(r, 'overflow-wrap', /^anywhere$/))).toBe(true);
    expect(text.some((r) => has(r, 'white-space', /nowrap/))).toBe(false);
  });

  it('.sb-chip has a 44 px minimum height and no native appearance (Req 3.11)', () => {
    const chip = baseRules('sb-chip');
    expect(chip.some((r) => has(r, 'min-height', /^44px$/))).toBe(true);
    expect(chip.some((r) => has(r, 'appearance', /^none$/))).toBe(true);
  });

  it('.sb-row__action is 44 px wide and tall (Req 5.7)', () => {
    const action = baseRules('sb-row__action');
    expect(action.some((r) => has(r, 'width', /^44px$/))).toBe(true);
    expect(action.some((r) => has(r, 'height', /^44px$/))).toBe(true);
  });

  it('a coarse-pointer rule sets the chip font size to 16px (Req 3.13)', () => {
    const coarse = rulesStyling(rules, 'sb-chip').filter((r) => inMediaMatching(r, /pointer:\s*coarse/));
    expect(coarse.some((r) => has(r, 'font-size', /^16px$/))).toBe(true);
  });

  it.each(ANIMATED)('every transition on .%s names only colour or opacity at <= 160 ms (Req 12.3, 12.4)', (cls) => {
    const declared = rulesStyling(rules, cls).flatMap((r) => values(r, 'transition'));
    expect(declared.length).toBeGreaterThan(0);
    for (const value of declared) {
      if (value === 'none') continue;
      for (const { prop, durationMs } of transitionItems(value)) {
        expect(ALLOWED_PROPS.has(prop), `.${cls}: transition "${value}" names ${prop}`).toBe(true);
        expect(durationMs, `.${cls}: transition "${value}"`).toBeLessThanOrEqual(160);
      }
    }
    for (const r of rulesStyling(rules, cls)) {
      for (const prop of values(r, 'transition-property').flatMap(splitTopLevel)) {
        expect(ALLOWED_PROPS.has(prop), `.${cls}: transition-property ${prop}`).toBe(true);
      }
      for (const d of values(r, 'transition-duration').flatMap(splitTopLevel)) {
        expect(toMs(d)).toBeLessThanOrEqual(160);
      }
    }
  });

  it.each(ANIMATED)('a reduced-motion rule sets transition: none on .%s (Req 12.5)', (cls) => {
    const reduced = rulesStyling(rules, cls).filter((r) =>
      inMediaMatching(r, /prefers-reduced-motion:\s*reduce/),
    );
    expect(reduced.some((r) => has(r, 'transition', /^none$/))).toBe(true);
  });

  it('.sb-list__rows is an inline-size container named sb-scenes (Req 5.5)', () => {
    const rows = baseRules('sb-list__rows');
    expect(rows.some((r) => has(r, 'container', /^sb-scenes\s*\/\s*inline-size$/))).toBe(true);
  });

  it('an @container sb-scenes rule places the actions on the first line (Req 5.5)', () => {
    const wide = rulesStyling(rules, 'sb-list__item').filter((r) =>
      atRulesOf(r, 'container').some((a) => /^@container\s+sb-scenes\b/.test(a)),
    );
    const firstLineHasActions = (r: Rule): boolean =>
      values(r, 'grid-template-areas').some((v) => {
        const firstLine = /['"]([^'"]*)['"]/.exec(v)?.[1] ?? '';
        return firstLine.split(/\s+/).includes('actions');
      });
    expect(wide.some(firstLineHasActions)).toBe(true);
  });

  describe('first-line Row_Actions thresholds per pointer (Req 5.5, 5.6, 5.11, 5.12, 13.9)', () => {
    const firstLineHasActions = (r: Rule): boolean =>
      values(r, 'grid-template-areas').some((v) => {
        const firstLine = /['"]([^'"]*)['"]/.exec(v)?.[1] ?? '';
        return firstLine.split(/\s+/).includes('actions');
      });

    /** min-width of the enclosing `@container sb-scenes` header, in rem (px converted at 16 px). */
    const containerMinRem = (r: Rule): number | null => {
      for (const a of atRulesOf(r, 'container')) {
        if (!/^@container\s+sb-scenes\b/.test(a)) continue;
        const m = /min-width:\s*(\d*\.?\d+)(rem|px)/.exec(a);
        if (m) return m[2] === 'px' ? parseFloat(m[1]) / 16 : parseFloat(m[1]);
      }
      return null;
    };

    type Pointer = 'fine' | 'coarse' | null;
    const pointerOf = (r: Rule): Pointer => {
      const media = atRulesOf(r, 'media');
      if (media.some((a) => /pointer:\s*coarse/.test(a))) return 'coarse';
      if (media.some((a) => /pointer:\s*fine/.test(a))) return 'fine';
      return null;
    };

    const firstLineRules = rulesStyling(rules, 'sb-list__item').filter(
      (r) => containerMinRem(r) !== null && firstLineHasActions(r),
    );

    const isUnedited = (r: Rule): boolean =>
      r.selectors.some((s) => /\.sb-list__item:not\(\[data-edited\]\)/.test(subject(s)));
    const isAllRows = (r: Rule): boolean =>
      r.selectors.some((s) => /^\.sb-list__item$/.test(subject(s)));

    const hasRule = (pointer: Pointer, kind: (r: Rule) => boolean, maxRem: number): boolean =>
      firstLineRules.some(
        (r) => pointerOf(r) === pointer && kind(r) && (containerMinRem(r) ?? Infinity) <= maxRem,
      );

    it('the fine-pointer block moves unedited rows from <= 24rem and all rows from <= 26.5rem', () => {
      expect(hasRule('fine', isUnedited, 24)).toBe(true);
      expect(hasRule('fine', isAllRows, 26.5)).toBe(true);
    });

    it('the coarse-pointer block moves unedited rows from <= 25rem and all rows from <= 28rem', () => {
      expect(hasRule('coarse', isUnedited, 25)).toBe(true);
      expect(hasRule('coarse', isAllRows, 28)).toBe(true);
    });

    it('no first-line rule sits outside a pointer media block', () => {
      expect(firstLineRules.length).toBeGreaterThan(0);
      for (const r of firstLineRules) {
        expect(pointerOf(r), `${r.selectors.join(', ')} in ${r.atRules.join(' ')}`).not.toBeNull();
      }
    });
  });

  it('.sb-step--scenes wraps, and its total does not break (Req 11.9)', () => {
    expect(rulesStyling(rules, 'sb-step--scenes').some((r) => has(r, 'flex-wrap', /^wrap$/))).toBe(true);
    const total = rulesStyling(rules, 'sb-list__total').filter((r) =>
      r.selectors.some((s) => /\.sb-step--scenes\b/.test(s)),
    );
    expect(total.some((r) => has(r, 'white-space', /^nowrap$/))).toBe(true);
  });

  it('hover rules on .sb-list__item set only background (Req 13.8)', () => {
    const hover = rulesStyling(rules, 'sb-list__item').filter((r) =>
      r.selectors.some((s) => /\.sb-list__item[^\s>+~]*:hover/.test(s)),
    );
    expect(hover.length).toBeGreaterThan(0);
    for (const r of hover) {
      expect(r.decls.map(([p]) => p)).toEqual(['background']);
    }
    // The hover background applies only where the pointer is fine and hovers (Req 12.3).
    expect(hover.every((r) => inMedia(r) && inMediaMatching(r, /hover:\s*hover/))).toBe(true);
  });
});
