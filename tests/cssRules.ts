// Shared CSS text parser for the CSS rule tests (layoutCss, sceneListCss). No tests of its own;
// the file name has no `.test.` so Vitest's include pattern (`tests/**/*.test.{ts,tsx}`) skips it.

export interface Rule {
  selectors: string[];
  /**
   * Every enclosing at-rule header, outermost first (for example
   * `['@media (pointer: coarse)']` or `['@container sb-scenes (min-width: 480px)']`).
   */
  atRules: string[];
  decls: Array<[prop: string, value: string]>;
}

/** Removes `/* … *\/` comments. */
export const stripComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * Parses plain CSS (no nesting inside style rules) into style rules with their at-rule context.
 * Throws on unbalanced braces.
 */
export function parseCss(text: string): Rule[] {
  const css = stripComments(text);
  const rules: Rule[] = [];
  const stack: Array<{ header: string; start: number }> = [];
  let last = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') {
      stack.push({ header: css.slice(last, i).trim(), start: i + 1 });
      last = i + 1;
    } else if (ch === '}') {
      const block = stack.pop();
      if (!block) throw new Error(`unbalanced } at ${i}`);
      if (!block.header.startsWith('@')) {
        const decls = css
          .slice(block.start, i)
          .split(';')
          .map((d) => d.trim())
          .filter((d) => d.includes(':'))
          .map((d): [string, string] => {
            const at = d.indexOf(':');
            return [d.slice(0, at).trim().toLowerCase(), d.slice(at + 1).trim()];
          });
        rules.push({
          selectors: block.header.split(',').map((s) => s.trim().replace(/\s+/g, ' ')),
          atRules: stack.map((s) => s.header).filter((h) => h.startsWith('@')),
          decls,
        });
      }
      last = i + 1;
    } else if (ch === ';' && (stack.length === 0 || stack[stack.length - 1].header.startsWith('@'))) {
      // At-rule statements such as @import between blocks.
      last = i + 1;
    }
  }
  if (stack.length !== 0) throw new Error(`unbalanced braces: ${stack.length} block(s) left open`);
  return rules;
}

/** Values of every declaration of `prop` in the rule, in source order. */
export const values = (r: Rule, prop: string): string[] =>
  r.decls.filter(([p]) => p === prop).map(([, v]) => v);

/** True when some declaration of `prop` in the rule matches `value`. */
export const has = (r: Rule, prop: string, value: RegExp): boolean =>
  values(r, prop).some((v) => value.test(v));

/** Enclosing at-rule headers of the given kind, e.g. `atRulesOf(r, 'container')`. */
export const atRulesOf = (r: Rule, kind: string): string[] =>
  r.atRules.filter((a) => a === `@${kind}` || a.startsWith(`@${kind} `) || a.startsWith(`@${kind}(`));

/** True when the rule sits inside any `@media` block. */
export const inMedia = (r: Rule): boolean => atRulesOf(r, 'media').length > 0;

/** True when the rule sits inside any `@container` block. */
export const inContainer = (r: Rule): boolean => atRulesOf(r, 'container').length > 0;

/** The last compound selector, i.e. the element the rule styles. */
export function subject(selector: string): string {
  const parts = selector.split(/\s*[\s>+~]\s*/).filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

/** Rules whose subject carries the given class (exact class name, `.sb-panel` does not match `.sb-panels`). */
export function rulesStyling(rules: Rule[], className: string): Rule[] {
  const re = new RegExp(`\\.${className}(?![\\w-])`);
  return rules.filter((r) => r.selectors.some((s) => re.test(subject(s))));
}
