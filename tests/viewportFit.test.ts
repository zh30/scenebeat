import { describe, expect, it } from 'vitest';
import { fitViewport, KEYBOARD_MIN_INSET } from '../src/core/viewportFit.ts';

const closed = { keyboardOpen: false, keyboardInset: 0, offsetTop: 0 };

describe('fitViewport', () => {
  it('detects an open keyboard when a text field is focused and the visual viewport shrinks', () => {
    expect(
      fitViewport({
        layoutHeight: 800,
        visual: { height: 450, offsetTop: 30, scale: 1 },
        textFieldFocused: true,
      }),
    ).toEqual({ keyboardOpen: true, keyboardInset: 350, offsetTop: 30 });
  });

  it('is closed when no text field has focus', () => {
    expect(
      fitViewport({
        layoutHeight: 800,
        visual: { height: 450, offsetTop: 30, scale: 1 },
        textFieldFocused: false,
      }),
    ).toEqual(closed);
  });

  it('is closed when visualViewport is unsupported', () => {
    expect(fitViewport({ layoutHeight: 800, visual: null, textFieldFocused: true })).toEqual(closed);
  });

  it('is closed when the inset is just below the threshold', () => {
    expect(KEYBOARD_MIN_INSET).toBe(120);
    expect(
      fitViewport({
        layoutHeight: 800,
        visual: { height: 681, offsetTop: 0, scale: 1 },
        textFieldFocused: true,
      }),
    ).toEqual(closed);
  });

  it('does not count pinch-zoom as a keyboard', () => {
    expect(
      fitViewport({
        layoutHeight: 800,
        visual: { height: 400, offsetTop: 200, scale: 2 },
        textFieldFocused: true,
      }),
    ).toEqual(closed);
  });

  it('clamps a negative offsetTop to 0', () => {
    expect(
      fitViewport({
        layoutHeight: 800,
        visual: { height: 450, offsetTop: -20, scale: 1 },
        textFieldFocused: true,
      }),
    ).toEqual({ keyboardOpen: true, keyboardInset: 350, offsetTop: 0 });
  });
});
