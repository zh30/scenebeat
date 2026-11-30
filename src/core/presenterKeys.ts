// Key_Map of Presenter_Mode: maps one keydown to a Navigation_Command.
// Pure and deterministic: no DOM, React, timers, or clock.

export type NavigationCommand = 'next' | 'previous' | 'first' | 'last' | 'exit';
export type SurfaceKind = 'pending' | 'fullscreen' | 'overlay';

export interface KeyInput {
  /** KeyboardEvent.key */
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  /** Focus is on a Presenter_Controls button. */
  onButton: boolean;
  surface: SurfaceKind;
}

export interface KeyDecision {
  command: NavigationCommand | null;
  /** Call preventDefault() on the event. */
  preventDefault: boolean;
  /** Show the Presenter_Controls and restart the Controls_Hide_Delay (Tab, Shift+Tab). */
  reveal: boolean;
}

export const NEXT_KEYS: readonly string[] = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'];
export const PREVIOUS_KEYS: readonly string[] = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];

function decide(command: NavigationCommand | null, preventDefault: boolean, reveal = false): KeyDecision {
  return { command, preventDefault, reveal };
}

function tableCommand(key: string): NavigationCommand | null {
  if (NEXT_KEYS.includes(key)) return 'next';
  if (PREVIOUS_KEYS.includes(key)) return 'previous';
  if (key === 'Home') return 'first';
  if (key === 'End') return 'last';
  return null;
}

/** Rules from the design's Key_Map table, first match wins. */
export function mapPresenterKey(k: KeyInput): KeyDecision {
  // 1. Modifier shortcuts belong to the browser and the OS (6.2).
  if (k.ctrlKey || k.metaKey || k.altKey) return decide(null, false);
  // 2. F5 must not reload the page mid-show (6.7).
  if (k.key === 'F5') return decide(null, true);
  // 3. Tab moves focus and reveals the controls (7.5).
  if (k.key === 'Tab') return decide(null, false, true);
  // 4. Escape: the browser handles it in fullscreen (6.6).
  if (k.key === 'Escape') {
    return k.surface === 'fullscreen' ? decide(null, false) : decide('exit', true);
  }
  // 5. A focused button activates on Enter or Space (6.4).
  if (k.onButton && (k.key === 'Enter' || k.key === ' ')) return decide(null, false);
  const command = tableCommand(k.key);
  if (command === null) return decide(null, false); // 8. (6.1)
  // 6. Auto-repeat does not navigate (6.3).
  if (k.repeat) return decide(null, true);
  // 7. Navigation key (6.1, 6.5).
  return decide(command, true);
}
