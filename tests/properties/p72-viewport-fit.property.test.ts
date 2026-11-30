// Feature: scenebeat-app-layout, Property 72: Viewport fit for the On_Screen_Keyboard.
// For any layout height, visual viewport (`null`, or height, `offsetTop`, and
// `scale` > 0), and text-field focus flag, `fitViewport` reports `keyboardOpen`
// exactly when a visual viewport is present, a text field has focus, and
// `layoutHeight − visual.height × visual.scale ≥ 120`; when open, `keyboardInset`
// equals that difference and `offsetTop` equals `max(0, visual.offsetTop)`; when
// closed, both are 0.
// **Validates: Requirements 8.1, 8.2, 8.4**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { fitViewport } from '../../src/core/viewportFit';
import { visualViewportArb } from './arbitraries';

const layoutHeightArb = fc.oneof(
  fc.integer({ min: 0, max: 3000 }),
  fc.double({ min: 0, max: 3000, noNaN: true }),
);

describe('Property 72: Viewport fit for the On_Screen_Keyboard', () => {
  it('opens exactly on focus with an inset of at least 120 and reports inset and offset', () => {
    fc.assert(
      fc.property(layoutHeightArb, visualViewportArb, fc.boolean(), (layoutHeight, visual, focused) => {
        const fit = fitViewport({ layoutHeight, visual, textFieldFocused: focused });

        const difference = visual === null ? null : layoutHeight - visual.height * visual.scale;
        const shouldOpen = visual !== null && focused && difference !== null && difference >= 120;

        expect(fit.keyboardOpen).toBe(shouldOpen);
        if (shouldOpen) {
          expect(fit.keyboardInset).toBe(difference);
          expect(fit.offsetTop).toBe(Math.max(0, visual!.offsetTop));
        } else {
          expect(fit.keyboardInset).toBe(0);
          expect(fit.offsetTop).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
