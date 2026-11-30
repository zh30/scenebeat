// Feature: scenebeat-scene-visuals, Property 85: Stable value layout during count-up
// For any countable value, measure function, and Count_Up progress, the Prefix
// and Suffix positions equal their final positions, the right edge of the
// shown Number_Part equals the final right edge, and every digit occupies a
// cell of the widest-digit width.
// **Validates: Requirements 14.6, 8.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatCountUp } from '../../src/core/countUp';
import { layoutScene, shownCells, type ValueElement } from '../../src/core/sceneLayout';
import { detectVariant } from '../../src/core/sceneVariant';
import { aspectRatioIdArb, bigNumberCaseArb, monotoneMeasureFn } from './arbitraries';

describe('Property 85: stable value layout during count-up', () => {
  it('keeps affixes and the right edge fixed', () => {
    fc.assert(
      fc.property(bigNumberCaseArb, aspectRatioIdArb, monotoneMeasureFn, fc.double({ min: 0, max: 1, noNaN: true }), (c, ratio, measure, p) => {
        const scene = { index: 0, text: c.text, template: 'big-number' as const, durationMs: 3000, data: { value: c.value } };
        const layout = layoutScene(scene, detectVariant(scene), ratio, measure);
        const el = layout.elements.find((e): e is ValueElement => e.type === 'value');
        if (!el) return;
        expect(el.prefix.x + el.prefix.width).toBeCloseTo(el.cells[0]?.x ?? el.numberRight, 6);
        expect(el.suffix.x).toBeCloseTo(el.numberRight, 6);
        const final = shownCells(el, el.numberPart);
        final.forEach((cell, i) => {
          expect(cell.x).toBeCloseTo(el.cells[i].x, 6);
          if (/\d/.test(cell.char)) expect(cell.w).toBe(el.digitWidth);
        });
        const shown = shownCells(el, formatCountUp(el.numberPart, p));
        const last = shown[shown.length - 1];
        expect(last.x + last.w).toBeCloseTo(el.numberRight, 6);
        for (const cell of shown) if (/\d/.test(cell.char)) expect(cell.w).toBe(el.digitWidth);
      }),
      { numRuns: 100 },
    );
  });
});
