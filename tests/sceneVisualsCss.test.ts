// CSS rules for the canvas stage and the Fallback_View (scenebeat-scene-visuals).
// Validates: Requirements 9.5, 17.5
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE } from '../src/core/sceneTheme';
import { TEMPLATES } from '../src/core/types';
import { has, parseCss, stripComments } from './cssRules';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const text = stripComments(css);
const rules = parseCss(css);
const base = (selector: string) => rules.filter((r) => r.atRules.length === 0 && r.selectors.includes(selector));

describe('scene visuals CSS', () => {
  it('drops the old enter animation and motion classes', () => {
    expect(text).not.toMatch(/@keyframes\s+sb-scene-enter\b/);
    expect(text).not.toMatch(/\.sb-scene--motion\b/);
    expect(text).not.toMatch(/\.sb-scene--reduced-motion\b/);
    expect(text).not.toMatch(/--sb-enter-offset/);
    for (const cls of ['sb-quote__mark', 'sb-timeline__track', 'sb-timeline__dot', 'sb-scene__block']) {
      expect(text).not.toMatch(new RegExp(`\\.${cls}\\b`));
    }
  });

  it('keeps the sb-scene-fade keyframes as opacity only', () => {
    const m = text.match(/@keyframes\s+sb-scene-fade\s*\{([\s\S]*?)\n\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain('opacity');
    expect(m![1]).not.toMatch(/transform|translate|scale/);
  });

  it('makes the stage canvas fill its frame', () => {
    const r = base('.sb-stage-canvas');
    expect(r.length).toBeGreaterThan(0);
    expect(r.some((x) => has(x, 'display', /^block$/))).toBe(true);
    expect(r.some((x) => has(x, 'width', /^100%$/))).toBe(true);
    expect(r.some((x) => has(x, 'height', /^100%$/))).toBe(true);
  });

  it('defines the --sb-c-* template colours equal to the PALETTE accents', () => {
    for (const t of TEMPLATES) {
      const m = text.match(new RegExp(`--sb-c-${t}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
      expect(m?.[1]?.toLowerCase()).toBe(PALETTE[t].accent.toLowerCase());
    }
  });
});
