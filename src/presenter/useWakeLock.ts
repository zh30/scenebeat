/**
 * Runs the Wake_Lock_Policy (`src/core/wakeLockPolicy.ts`) against the injected Wake_Lock API.
 *
 * The `open` flag sends `open` and `close`, page visibility sends `visible` and `hidden`, and
 * the request results send `granted`, `rejected`, and `released`. The policy decides; this hook
 * only performs its `request` and `release` effects. A missing Wake_Lock API, a throw, or a
 * rejected promise counts as `rejected` with no message, and errors from `release` are ignored
 * (Requirements 8.5, 9.1 to 9.5, 12.7).
 */

import { useEffect } from 'react';
import {
  initialWakeLock,
  wakeLockStep,
  type WakeLockEffect,
  type WakeLockEvent,
  type WakeLockState,
} from '../core/wakeLockPolicy';
import type { PresenterDeps, WakeLockHandle } from './deps';

/** Calls `handle.release()` and swallows a throw or a rejection. */
function releaseQuietly(handle: WakeLockHandle): void {
  try {
    void handle.release().catch(() => {});
  } catch {
    // Ignored: the lock is gone either way.
  }
}

/** Runs `f`; a throw counts as the API being unavailable for this call (criterion 12.7). */
function attempt<T>(f: () => T, fallback: T): T {
  try {
    return f();
  } catch {
    return fallback;
  }
}

export function useWakeLock(deps: PresenterDeps, open: boolean): void {
  useEffect(() => {
    if (!open) return undefined;

    let disposed = false;
    let state: WakeLockState = initialWakeLock(attempt(() => deps.visibility.visible(), true));
    let held: { handle: WakeLockHandle; unsubscribe: () => void } | null = null;

    const dropHeld = (): void => {
      if (held === null) return;
      const { handle, unsubscribe } = held;
      held = null;
      attempt(unsubscribe, undefined);
      releaseQuietly(handle);
    };

    const request = (): void => {
      const env = deps.wakeLock;
      if (env === null) {
        dispatch({ type: 'rejected' });
        return;
      }
      let pending: Promise<WakeLockHandle>;
      try {
        pending = env.request();
      } catch {
        dispatch({ type: 'rejected' });
        return;
      }
      Promise.resolve(pending).then(
        (handle) => {
          if (disposed) {
            releaseQuietly(handle);
            return;
          }
          dropHeld();
          const unsubscribe = attempt(
            () =>
              handle.onRelease(() => {
                // Our own release clears `held` first, so only a browser release gets here.
                if (disposed || held === null || held.handle !== handle) return;
                attempt(held.unsubscribe, undefined);
                held = null;
                dispatch({ type: 'released' });
              }),
            () => {},
          );
          held = { handle, unsubscribe };
          dispatch({ type: 'granted' });
        },
        () => {
          if (!disposed) dispatch({ type: 'rejected' });
        },
      );
    };

    const run = (effect: WakeLockEffect): void => {
      if (effect === 'request') request();
      else dropHeld();
    };

    function dispatch(event: WakeLockEvent): void {
      const result = wakeLockStep(state, event);
      state = result.state;
      for (const effect of result.effects) run(effect);
    }

    const unsubscribeVisibility = attempt(
      () =>
        deps.visibility.onChange((visible) => {
          if (!disposed) dispatch({ type: visible ? 'visible' : 'hidden' });
        }),
      () => {},
    );

    dispatch({ type: 'open' });

    return () => {
      dispatch({ type: 'close' });
      disposed = true;
      attempt(unsubscribeVisibility, undefined);
      // The policy releases a held lock on close; this also covers a lock it does not know about.
      dropHeld();
    };
  }, [deps, open]);
}
