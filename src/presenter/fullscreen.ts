/**
 * The Fullscreen API adapter for Presenter_Mode, standard and webkit-prefixed.
 *
 * `createFullscreenEnv` returns `null` when the host reports no fullscreen
 * support (iPhone Safari), so Presenter_Mode uses the Overlay_Surface
 * (Requirements 2.1, 2.2). Every failure, including a synchronous throw, a
 * refused request, and a prefix-only WebKit that never answers, becomes a
 * rejected promise (Requirements 12.2, 12.7).
 */

import type { Timers } from '../pwa/storage';
import type { FullscreenEnv } from './deps';

/** The subset of `Document` used, with the standard and webkit names. */
export interface FullscreenHost {
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => void;
  addEventListener(type: string, cb: () => void): void;
  removeEventListener(type: string, cb: () => void): void;
}

/** How long a request without a promise waits for a change or error event. */
export const FULLSCREEN_TIMEOUT_MS = 1500;

/** The element methods used, with the standard and webkit names. */
interface FullscreenTarget {
  requestFullscreen?: (options?: { navigationUI?: 'auto' | 'hide' | 'show' }) => Promise<void> | void;
  webkitRequestFullscreen?: () => void;
}

const CHANGE_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'] as const;
const ERROR_EVENTS = ['fullscreenerror', 'webkitfullscreenerror'] as const;

function isPromiseLike(v: unknown): v is PromiseLike<void> {
  return (
    v !== null &&
    (typeof v === 'object' || typeof v === 'function') &&
    typeof (v as { then?: unknown }).then === 'function'
  );
}

/** Builds the env, or `null` unless the host reports fullscreen support. */
export function createFullscreenEnv(host: FullscreenHost, timers: Timers): FullscreenEnv | null {
  if (host.fullscreenEnabled !== true && host.webkitFullscreenEnabled !== true) return null;

  const element = (): Element | null => host.fullscreenElement ?? host.webkitFullscreenElement ?? null;

  /**
   * Waits for a change event that makes `el` the fullscreen element (resolve),
   * an error event (reject), or the timeout (reject). Listeners are attached
   * before the request is made, so a synchronous event is not missed.
   */
  function waitFor(el: Element): { promise: Promise<void>; cancel(): void } {
    let cleanup = (): void => {};
    const promise = new Promise<void>((resolve, reject) => {
      const onChange = (): void => {
        if (element() === el) {
          cleanup();
          resolve();
        }
      };
      const onError = (): void => {
        cleanup();
        reject(new Error('fullscreen request failed'));
      };
      const timer = timers.setTimeout(() => {
        cleanup();
        reject(new Error('fullscreen request timed out'));
      }, FULLSCREEN_TIMEOUT_MS);
      cleanup = () => {
        timers.clearTimeout(timer);
        for (const t of CHANGE_EVENTS) host.removeEventListener(t, onChange);
        for (const t of ERROR_EVENTS) host.removeEventListener(t, onError);
        cleanup = () => {};
      };
      for (const t of CHANGE_EVENTS) host.addEventListener(t, onChange);
      for (const t of ERROR_EVENTS) host.addEventListener(t, onError);
    });
    return { promise, cancel: () => cleanup() };
  }

  return {
    request(el: HTMLElement): Promise<void> {
      const target = el as unknown as FullscreenTarget;
      if (typeof target.requestFullscreen !== 'function' && typeof target.webkitRequestFullscreen !== 'function') {
        return Promise.reject(new Error('fullscreen request unsupported'));
      }
      const waiter = waitFor(el);
      try {
        const result =
          typeof target.requestFullscreen === 'function'
            ? target.requestFullscreen({ navigationUI: 'hide' })
            : target.webkitRequestFullscreen?.();
        if (isPromiseLike(result)) {
          waiter.cancel();
          return Promise.resolve(result);
        }
        return waiter.promise;
      } catch (err) {
        waiter.cancel();
        return Promise.reject(err);
      }
    },

    exit(): Promise<void> {
      if (element() === null) return Promise.resolve();
      try {
        if (typeof host.exitFullscreen === 'function') {
          const result: unknown = host.exitFullscreen();
          return isPromiseLike(result) ? Promise.resolve(result) : Promise.resolve();
        }
        if (typeof host.webkitExitFullscreen === 'function') {
          host.webkitExitFullscreen();
          return Promise.resolve();
        }
        return Promise.resolve();
      } catch (err) {
        return Promise.reject(err);
      }
    },

    element,

    onChange(cb: () => void): () => void {
      const listener = (): void => cb();
      for (const t of CHANGE_EVENTS) host.addEventListener(t, listener);
      return () => {
        for (const t of CHANGE_EVENTS) host.removeEventListener(t, listener);
      };
    },
  };
}
