// Feature: scenebeat-scene-visuals, Property 89: Layout fits the Content_Zone
// For any Scene, Aspect_Ratio, and measure function, every line and decoration
// lies inside the Content_Zone; each block respects its Max_Lines and
// Floor_Size; the scale is one of 1.0 to 0.4 (0.4 when truncated); the hero
// is at least 2.5 times the context size; and the gap between consecutive text
// blocks is at least `max(24, 0.45 × larger font size)`.
// **Validates: Requirements 8.1, 8.2, 8.3, 8.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 11.6, 11.7, 11.8**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FIT_SCALES, layoutScene, textGap, type TextElement, type ValueElement } from '../../src/core/sceneLayout';
import { detectVariant } from '../../src/core/sceneVariant';
import { floorSize, LONG_QUOTE_TYPE, TYPE_SCALE, type TypeRole } from '../../src/core/sceneTheme';
import { aspectRatioIdArb, monotoneMeasureFn, visualSceneArb } from './arbitraries';

const EPS = 0.5;

describe('Property 89: layout fits the Content_Zone', () => {
  it('holds for every scene, ratio, and measure', () => {
    fc.assert(
      fc.property(visualSceneArb, aspectRatioIdArb, monotoneMeasureFn, (scene, ratio, measure) => {
        const variant = detectVariant(scene);
        const l = layoutScene(scene, variant, ratio, measure);
        const z = l.zone;
        expect(FIT_SCALES).toContain(l.scale);
        if (l.truncated) expect(l.scale).toBe(0.4);
        for (const e of l.elements) {
          expect(e.box.x).toBeGreaterThanOrEqual(z.x - EPS);
          expect(e.box.y).toBeGreaterThanOrEqual(z.y - EPS);
          expect(e.box.x + e.box.width).toBeLessThanOrEqual(z.x + z.width + EPS);
          expect(e.box.y + e.box.height).toBeLessThanOrEqual(z.y + z.height + EPS);
        }
        // Max_Lines and Floor_Size per text block.
        const blocks = new Map<string, TextElement[]>();
        for (const e of l.elements) {
          if (e.type !== 'text' || e.role === 'mark' || e.role === 'qmark') continue;
          const key = e.id.replace(/-\d+$/, '');
          blocks.set(key, [...(blocks.get(key) ?? []), e]);
        }
        for (const lines of blocks.values()) {
          const role = lines[0].role as TypeRole;
          const spec = role === 'quote' && variant.template === 'quote' && variant.variant === 'long' ? LONG_QUOTE_TYPE : TYPE_SCALE[role];
          expect(lines.length).toBeLessThanOrEqual(spec.maxLines);
          expect(lines[0].font.sizePx).toBeGreaterThanOrEqual(floorSize(spec, spec.sizes[ratio]));
        }
        // Hero to context ratio.
        const ctx = blocks.get('context')?.[0];
        const value = l.elements.find((e): e is ValueElement => e.type === 'value');
        const heroSize = value?.numberFont.sizePx ?? blocks.get('label')?.[0].font.sizePx ?? blocks.get('value')?.[0].font.sizePx;
        if (ctx && heroSize !== undefined) expect(heroSize / ctx.font.sizePx).toBeGreaterThanOrEqual(2.5);
        // Gap between consecutive text blocks.
        const order = [...blocks.entries()].map(([, lines]) => lines);
        const textBlocks = value ? [{ top: value.box.y, bottom: value.box.y + value.box.height, size: value.numberFont.sizePx }] : [];
        for (const lines of order) {
          textBlocks.push({ top: lines[0].box.y, bottom: lines.at(-1)!.box.y + lines.at(-1)!.box.height, size: lines[0].font.sizePx });
        }
        textBlocks.sort((a, b) => a.top - b.top);
        for (let i = 1; i < textBlocks.length; i += 1) {
          const gap = textBlocks[i].top - textBlocks[i - 1].bottom;
          expect(gap).toBeGreaterThanOrEqual(textGap(textBlocks[i].size, textBlocks[i - 1].size) - EPS);
        }
      }),
      { numRuns: 100 },
    );
  });
});
