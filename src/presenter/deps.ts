/**
 * Every browser API Presenter_Mode uses, gathered into one injected object.
 *
 * `App` receives a `PresenterDeps` through its optional `presenter` prop. The
 * real browser values are built by `src/presenter/browserDeps.ts`, which only
 * `src/main.tsx` imports. `defaultPresenterDeps()` is the safe fallback used
 * when no prop is passed (tests, existing component tests): no Fullscreen API
 * (the Overlay_Surface), no Wake_Lock, always visible, a fixed 1024x768 screen
 * reported once, `keydown` on the global `document`, real timers, and
 * `performance.now` (Requirements 12.1, 12.3).
 */

import type { ScreenSize } from '../core/presentationFit';
import type { Timers } from '../pwa/storage';

export interface FullscreenEnv {
  /** requestFullscreen or webkitRequestFullscreen; rejects when refused. */
  request(el: HTMLElement): Promise<void>;
  /** exitFullscreen or webkitExitFullscreen; resolves at once when nothing is fullscreen. */
  exit(): Promise<void>;
  /** fullscreenElement ?? webkitFullscreenElement ?? null */
  element(): Element | null;
  /** fullscreenchange and webkitfullscreenchange; returns the unsubscribe function. */
  onChange(cb: () => void): () => void;
}

export interface WakeLockHandle {
  release(): Promise<void>;
  /** The sentinel's `release` event; returns the unsubscribe function. */
  onRelease(cb: () => void): () => void;
}

export interface WakeLockEnv {
  request(): Promise<WakeLockHandle>;
}

export interface VisibilityEnv {
  visible(): boolean;
  /** Page visibility changes; returns the unsubscribe function. */
  onChange(cb: (visible: boolean) => void): () => void;
}

export interface ScreenEnv {
  /** Calls cb with the surface's CSS size now and on every change; returns the unsubscribe function. */
  observe(surface: HTMLElement, cb: (size: ScreenSize) => void): () => void;
}

export interface KeyEventLike {
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  target: EventTarget | null;
  preventDefault(): void;
}

export interface PresenterDeps {
  /** `null`: no Fullscreen API, so the Overlay_Surface is used. */
  fullscreen: FullscreenEnv | null;
  /** `null`: no Wake_Lock. */
  wakeLock: WakeLockEnv | null;
  visibility: VisibilityEnv;
  screen: ScreenEnv;
  /** Subscribes to `keydown`; returns the unsubscribe function. */
  onKeyDown(cb: (e: KeyEventLike) => void): () => void;
  timers: Timers;
  now(): number;
}

/**
 * Default screen size: jsdom's default window size. It is independent of
 * `defaultLayoutDeps()`, which reports a 1280x800 viewport (the Wide_Layout).
 */
const DEFAULT_SCREEN_SIZE: ScreenSize = { width: 1024, height: 768 };

/** Real timers, typed as numeric ids regardless of the runtime (browser or Node). */
const realTimers: Timers = {
  setTimeout: (f, ms) => globalThis.setTimeout(f, ms) as unknown as number,
  clearTimeout: (id) => {
    globalThis.clearTimeout(id as unknown as Parameters<typeof globalThis.clearTimeout>[0]);
  },
};

/** `keydown` on the global `document`; a no-op subscription when there is no document. */
function documentKeyDown(cb: (e: KeyEventLike) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const listener = (e: KeyboardEvent): void => cb(e);
  document.addEventListener('keydown', listener);
  return () => document.removeEventListener('keydown', listener);
}

/** No Fullscreen API, no Wake_Lock, always visible, a fixed 1024x768 screen, document keydown, real timers. */
export function defaultPresenterDeps(): PresenterDeps {
  return {
    fullscreen: null,
    wakeLock: null,
    visibility: {
      visible: () => true,
      onChange: () => () => {},
    },
    screen: {
      observe: (_surface, cb) => {
        cb({ ...DEFAULT_SCREEN_SIZE });
        return () => {};
      },
    },
    onKeyDown: documentKeyDown,
    timers: realTimers,
    now: () => performance.now(),
  };
}
