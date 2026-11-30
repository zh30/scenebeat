import { describe, expect, it } from 'vitest';
import {
  CONTROLS_HIDE_DELAY_MS,
  controlsShown,
  hideDueAt,
  initialVisibility,
  visibilityStep,
} from '../src/core/controlVisibility.ts';

// Requirements 7.1 to 7.6: when the Presenter_Controls and the pointer are shown.

describe('Control_Visibility', () => {
  it('uses a 2000 ms Controls_Hide_Delay', () => {
    expect(CONTROLS_HIDE_DELAY_MS).toBe(2000);
  });

  it('shows the controls on open and hides them at 2000 ms (7.1, 7.2)', () => {
    const s = initialVisibility(1000);
    expect(controlsShown(s, 1000)).toBe(true);
    expect(controlsShown(s, 2999)).toBe(true);
    expect(controlsShown(s, 3000)).toBe(false);
    expect(hideDueAt(s)).toBe(3000);
  });

  it('an open event resets the state like initialVisibility', () => {
    const kept = visibilityStep(initialVisibility(0), { type: 'hover', inside: true });
    expect(visibilityStep(kept, { type: 'open', at: 500 })).toEqual(initialVisibility(500));
  });

  it('shows the controls again on Pointer_Activity and restarts the delay (7.3)', () => {
    let s = initialVisibility(0);
    expect(controlsShown(s, 2500)).toBe(false);
    s = visibilityStep(s, { type: 'activity', at: 2500 });
    expect(controlsShown(s, 2500)).toBe(true);
    expect(hideDueAt(s)).toBe(4500);
    expect(controlsShown(s, 4499)).toBe(true);
    expect(controlsShown(s, 4500)).toBe(false);
  });

  it('shows the controls again on reveal (Tab) and restarts the delay (7.5)', () => {
    let s = initialVisibility(0);
    s = visibilityStep(s, { type: 'reveal', at: 5000 });
    expect(controlsShown(s, 5000)).toBe(true);
    expect(hideDueAt(s)).toBe(7000);
    expect(controlsShown(s, 7000)).toBe(false);
  });

  it('keeps the controls shown while keyboard focus is inside (7.4)', () => {
    let s = visibilityStep(initialVisibility(0), { type: 'focus', inside: true, keyboard: true });
    expect(controlsShown(s, 60_000)).toBe(true);
    expect(hideDueAt(s)).toBeNull();
    s = visibilityStep(s, { type: 'focus', inside: false, keyboard: true });
    expect(hideDueAt(s)).toBe(2000);
    expect(controlsShown(s, 60_000)).toBe(false);
  });

  it('keeps the controls shown while the pointer is over them (7.4)', () => {
    let s = visibilityStep(initialVisibility(0), { type: 'hover', inside: true });
    expect(controlsShown(s, 60_000)).toBe(true);
    expect(hideDueAt(s)).toBeNull();
    s = visibilityStep(s, { type: 'hover', inside: false });
    expect(controlsShown(s, 60_000)).toBe(false);
  });

  it('does not restart the delay on focus', () => {
    const s = visibilityStep(initialVisibility(0), { type: 'focus', inside: true, keyboard: true });
    const out = visibilityStep(s, { type: 'focus', inside: false, keyboard: true });
    expect(out.lastActivityAt).toBe(0);
  });

  it('pointer-modality focus inside the controls does not keep them shown', () => {
    const s = visibilityStep(initialVisibility(0), { type: 'focus', inside: true, keyboard: false });
    expect(s.keyboardFocusInside).toBe(false);
    expect(hideDueAt(s)).toBe(2000);
    expect(controlsShown(s, 2000)).toBe(false);
  });

  it('a keyboard Navigation_Command changes nothing (7.6)', () => {
    const hidden = initialVisibility(0);
    const out = visibilityStep(hidden, { type: 'navigation' });
    expect(out).toBe(hidden);
    expect(controlsShown(out, 2500)).toBe(false);
  });
});
