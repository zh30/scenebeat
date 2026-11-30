/**
 * Control_Visibility: when the Presenter_Controls and the pointer are shown.
 * Pure and deterministic; times arrive as numbers (ms).
 *
 * Requirements 7.1 to 7.6, 12.3.
 */

/** Controls_Hide_Delay: time without Pointer_Activity before the controls hide. */
export const CONTROLS_HIDE_DELAY_MS = 2000;

export interface VisibilityState {
  /** Time of the last open, Pointer_Activity, or Tab reveal. */
  lastActivityAt: number;
  /** Keyboard focus is inside the Presenter_Controls. */
  keyboardFocusInside: boolean;
  /** The pointer is over the Presenter_Controls. */
  hoverInside: boolean;
}

export type VisibilityEvent =
  | { type: 'open'; at: number }
  /** Pointer_Activity on the surface (including a click on the stage). */
  | { type: 'activity'; at: number }
  /** Tab or Shift+Tab. */
  | { type: 'reveal'; at: number }
  | { type: 'focus'; inside: boolean; keyboard: boolean }
  | { type: 'hover'; inside: boolean }
  /** Keyboard Navigation_Command: no change (7.6). */
  | { type: 'navigation' };

/** State when Presenter_Mode opens at `at`: controls shown, delay running (7.1). */
export function initialVisibility(at: number): VisibilityState {
  return { lastActivityAt: at, keyboardFocusInside: false, hoverInside: false };
}

export function visibilityStep(s: VisibilityState, e: VisibilityEvent): VisibilityState {
  switch (e.type) {
    case 'open':
      return initialVisibility(e.at);
    case 'activity':
    case 'reveal':
      return { ...s, lastActivityAt: e.at };
    case 'focus': {
      const keyboardFocusInside = e.inside && e.keyboard;
      return keyboardFocusInside === s.keyboardFocusInside ? s : { ...s, keyboardFocusInside };
    }
    case 'hover':
      return e.inside === s.hoverInside ? s : { ...s, hoverInside: e.inside };
    case 'navigation':
      return s;
  }
}

/** Whether the Presenter_Controls and the pointer are shown at `now` (7.2 to 7.4). */
export function controlsShown(s: VisibilityState, now: number): boolean {
  return s.keyboardFocusInside || s.hoverInside || now - s.lastActivityAt < CONTROLS_HIDE_DELAY_MS;
}

/** When the controls hide, or null while focus or hover keeps them shown. */
export function hideDueAt(s: VisibilityState): number | null {
  if (s.keyboardFocusInside || s.hoverInside) return null;
  return s.lastActivityAt + CONTROLS_HIDE_DELAY_MS;
}
