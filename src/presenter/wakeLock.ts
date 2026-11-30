/**
 * The Screen Wake Lock adapter for Presenter_Mode.
 *
 * `createWakeLockEnv` returns `null` when `navigator.wakeLock` is missing, so
 * Presenter_Mode runs without a lock and shows no message (Requirements 9.1,
 * 9.2). A synchronous throw from `request` becomes a rejected promise
 * (Requirement 12.7).
 */

import type { WakeLockEnv, WakeLockHandle } from './deps';

/** The subset of `WakeLockSentinel` used. */
export interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
  removeEventListener(type: 'release', cb: () => void): void;
}

export interface WakeLockNavigator {
  wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
}

function wrapSentinel(sentinel: WakeLockSentinelLike): WakeLockHandle {
  return {
    release(): Promise<void> {
      try {
        return Promise.resolve(sentinel.release());
      } catch (err) {
        return Promise.reject(err);
      }
    },
    onRelease(cb: () => void): () => void {
      const listener = (): void => cb();
      sentinel.addEventListener('release', listener);
      return () => sentinel.removeEventListener('release', listener);
    },
  };
}

/** Builds the env, or `null` without `navigator.wakeLock`. */
export function createWakeLockEnv(nav: WakeLockNavigator): WakeLockEnv | null {
  const wakeLock = nav.wakeLock;
  if (wakeLock == null) return null;
  return {
    request(): Promise<WakeLockHandle> {
      try {
        return Promise.resolve(wakeLock.request('screen')).then(wrapSentinel);
      } catch (err) {
        return Promise.reject(err);
      }
    },
  };
}
