// Feature: scenebeat-scene-visuals, Property 76: Variant detection is total, safe, and grounded in the text
// For any Scene that the Storyboard_Validator accepts, including Scenes with a
// Manual_Template over unrelated text, `detectVariant` returns a variant whose
// template equals the Scene's template, returns the same value on a second
// call, and returns Variant_Details whose text values are substrings of the
// Effective_Text or the Scene's data.
// **Validates: Requirements 1.1, 1.6, 4.1, 4.5, 6.1, 6.2, 6.3**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { detectVariant } from '../../src/core/sceneVariant';
import { validateStoryboard } from '../../src/core/validate';
import { visualSceneArb } from './arbitraries';

const VARIANTS: Record<string, readonly string[]> = {
  'big-number': ['currency', 'percent', 'multiplier', 'scaled-count', 'plain'],
  quote: ['short', 'long'],
  timeline: ['year', 'date', 'sequence', 'plain'],
  'keyword-highlight': ['statement', 'question'],
};

describe('Property 76: variant detection is total, safe, and grounded', () => {
  it('holds for validator-accepted scenes', () => {
    fc.assert(
      fc.property(visualSceneArb, (scene) => {
        const board = { version: '1.1', createdAt: '2026-01-01T00:00:00.000Z', sceneCount: 1, scenes: [scene] };
        fc.pre(validateStoryboard(board).length === 0);
        const v = detectVariant(scene);
        expect(v.template).toBe(scene.template);
        expect(VARIANTS[v.template]).toContain(v.variant);
        expect(detectVariant(scene)).toEqual(v);
        // Raw data strings as well as the JSON form: JSON.stringify escapes quotes and
        // backslashes, so a value copied verbatim from the data would not match it.
        const dataStrings = Object.values(scene.data).flatMap((d) => (Array.isArray(d) ? d : [d])).filter((d): d is string => typeof d === 'string');
        const sources = [scene.text, JSON.stringify(scene.data), ...dataStrings];
        const grounded = (s: string) => s === '' || sources.some((src) => src.includes(s));
        const texts: string[] = [];
        if (v.template === 'big-number') texts.push(v.parts.prefix, v.parts.number, v.parts.suffix);
        if (v.template === 'quote' && v.speaker !== null) texts.push(v.speaker);
        if (v.template === 'timeline' && v.dateParts) texts.push(v.dateParts.year, v.dateParts.day);
        if (v.template === 'keyword-highlight') texts.push(...v.keywords);
        for (const t of texts) expect(grounded(t) || scene.text.includes(t)).toBe(true);
        if (v.template === 'keyword-highlight') for (const k of v.keywords) expect(scene.text.includes(k)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
