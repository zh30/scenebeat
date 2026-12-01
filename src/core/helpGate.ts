// Help_Gate: keeps at most one of the Help_Dialog, the Replace_Confirmation,
// and the Presentation_Surface open, and decides whether the Help_Button shows.
// Pure: no React, no DOM, no I/O.

export interface HelpGateState {
  /** Help_Dialog open. */
  readonly help: boolean;
  /** A Replace_Confirmation (Launch_Intent or Agent_Confirmation) is open. */
  readonly confirm: boolean;
  /** Presenter_Mode is open. */
  readonly presenting: boolean;
  /** Closes requested by the user (Escape, "Close guide"); each one returns focus to the Help_Button. */
  readonly userCloses: number;
}

export type HelpGateEvent =
  | { type: 'open-help' }
  | { type: 'close-help' }
  | { type: 'confirm-opened' }
  | { type: 'confirm-closed' }
  | { type: 'presenter-opened' }
  | { type: 'presenter-closed' }
  /** Mirrors the live app state: applies the opened/closed events that differ, confirm first. */
  | { type: 'sync'; confirm: boolean; presenting: boolean };

export const INITIAL_HELP_GATE: HelpGateState = Object.freeze({
  help: false,
  confirm: false,
  presenting: false,
  userCloses: 0,
});

/** Pure; returns the same object when nothing changes. */
export function helpGateStep(s: HelpGateState, e: HelpGateEvent): HelpGateState {
  switch (e.type) {
    case 'open-help':
      if (s.help || s.confirm || s.presenting) return s;
      return { ...s, help: true };
    case 'close-help':
      if (!s.help) return s;
      return { ...s, help: false, userCloses: s.userCloses + 1 };
    case 'confirm-opened':
      if (s.presenting || (s.confirm && !s.help)) return s;
      return { ...s, confirm: true, help: false };
    case 'confirm-closed':
      if (!s.confirm) return s;
      return { ...s, confirm: false };
    case 'presenter-opened':
      if (s.confirm || (s.presenting && !s.help)) return s;
      return { ...s, presenting: true, help: false };
    case 'presenter-closed':
      if (!s.presenting) return s;
      return { ...s, presenting: false };
    case 'sync': {
      let next = s;
      if (e.confirm !== next.confirm) {
        next = helpGateStep(next, { type: e.confirm ? 'confirm-opened' : 'confirm-closed' });
      }
      if (e.presenting !== next.presenting) {
        next = helpGateStep(next, { type: e.presenting ? 'presenter-opened' : 'presenter-closed' });
      }
      return next;
    }
    default:
      return s;
  }
}

export interface HelpGateView {
  /** `!presenting` (criterion 3.1). */
  readonly buttonShown: boolean;
  /** Always true when shown (criterion 1.7). */
  readonly buttonEnabled: boolean;
  /** `help && !confirm && !presenting`. */
  readonly dialogOpen: boolean;
}

export function helpGateView(s: HelpGateState): HelpGateView {
  const buttonShown = !s.presenting;
  return {
    buttonShown,
    buttonEnabled: buttonShown,
    dialogOpen: s.help && !s.confirm && !s.presenting,
  };
}
