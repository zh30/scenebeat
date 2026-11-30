/**
 * Wake_Lock_Policy: when Presenter_Mode requests and releases a screen wake lock.
 * Pure and deterministic; the browser layer (`src/presenter/useWakeLock.ts`) runs the effects
 * and feeds the results back as events. Requirements 9.1 to 9.5, 12.3.
 */

/** Requests allowed per visible period of an open Presenter_Mode (criterion 9.4). */
export const MAX_REQUESTS_PER_VISIBLE_PERIOD = 2;

export interface WakeLockState {
  open: boolean;
  visible: boolean;
  held: boolean;
  pending: boolean;
  requests: number;
}

export type WakeLockEvent =
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'visible' }
  | { type: 'hidden' }
  | { type: 'granted' }
  | { type: 'rejected' }
  | { type: 'released' }; // released: by the browser

export type WakeLockEffect = 'request' | 'release';

export interface WakeLockStepResult {
  state: WakeLockState;
  effects: readonly WakeLockEffect[];
}

const NO_EFFECTS: readonly WakeLockEffect[] = [];

export function initialWakeLock(visible: boolean): WakeLockState {
  return { open: false, visible, held: false, pending: false, requests: 0 };
}

function canRequest(s: WakeLockState): boolean {
  return (
    s.open &&
    s.visible &&
    !s.held &&
    !s.pending &&
    s.requests < MAX_REQUESTS_PER_VISIBLE_PERIOD
  );
}

/** Emits a `request` when allowed; every request sets `pending` and counts. */
function requestIfAllowed(s: WakeLockState): WakeLockStepResult {
  if (!canRequest(s)) return { state: s, effects: NO_EFFECTS };
  return {
    state: { ...s, pending: true, requests: s.requests + 1 },
    effects: ['request'],
  };
}

export function wakeLockStep(s: WakeLockState, e: WakeLockEvent): WakeLockStepResult {
  switch (e.type) {
    case 'open':
      return requestIfAllowed({ ...s, open: true, requests: 0 });
    case 'visible':
      return requestIfAllowed({ ...s, visible: true, requests: 0 });
    case 'hidden':
      // The browser drops the lock itself and fires `released`.
      return { state: { ...s, visible: false }, effects: NO_EFFECTS };
    case 'granted':
      if (s.open) {
        return { state: { ...s, pending: false, held: true }, effects: NO_EFFECTS };
      }
      // A grant that arrives after close is released at once (9.5).
      return { state: { ...s, pending: false, held: false }, effects: ['release'] };
    case 'rejected':
      // No retry (9.2).
      return { state: { ...s, pending: false }, effects: NO_EFFECTS };
    case 'released':
      // A release with no lock held is ignored; only a held lock's release may re-request (9.2, 9.4).
      if (!s.held) return { state: s, effects: NO_EFFECTS };
      return requestIfAllowed({ ...s, held: false });
    case 'close':
      return {
        state: { ...s, open: false, held: false },
        effects: s.held ? ['release'] : NO_EFFECTS,
      };
  }
}
