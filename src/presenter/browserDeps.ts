/**
 * Real browser `PresenterDeps`. This is the only module that wires the
 * Fullscreen API, `navigator.wakeLock`, page visibility, the document
 * `keydown` listener, ResizeObserver, window timers, and `performance.now`
 * for Presenter_Mode. Only `src/main.tsx` imports it; tests use
 * `defaultPresenterDeps()` or fakes (Requirements 12.1, 12.2).
 *
 * It makes no network request (Requirement 12.5). Subscriptions that throw
 * fall back to "always visible" and to window-size events, so Presenter_Mode
 * keeps working (Requirement 12.7). The screen size is the surface's own CSS
 * size: the surface is `inset: 0`, so it is the screen in fullscreen and the
 * visible viewport on the Overlay_Surface (Requirement 2.6).
 */

import type { ScreenSize } from '../core/presentationFit';
import type { Timers } from '../pwa/storage';
import type { KeyEventLike, PresenterDeps, ScreenEnv, VisibilityEnv } from './deps';
import { createFullscreenEnv, type FullscreenHost } from './fullscreen';
import { createWakeLockEnv, type WakeLockNavigator } from './wakeLock';

const ALWAYS_VISIBLE: VisibilityEnv = {
  visible: () => true,
  onChange: () => () => {},
};

function browserVisibility(doc: Document): VisibilityEnv {
  try {
    const visible = (): boolean => doc.visibilityState !== 'hidden';
    // Probe once so a throwing getter falls back here instead of later.
    visible();
    return {
      visible: () => {
        try {
          return visible();
        } catch {
          return true;
        }
      },
      onChange(cb) {
        try {
          const listener = (): void => cb(visible());
          doc.addEventListener('visibilitychange', listener);
          return () => {
            try {
              doc.removeEventListener('visibilitychange', listener);
            } catch {
              // Nothing to undo.
            }
          };
        } catch {
          return () => {};
        }
      },
    };
  } catch {
    return ALWAYS_VISIBLE;
  }
}

/** The surface's CSS size; the window size when the surface has no box yet. */
function measure(surface: HTMLElement, win: Window): ScreenSize {
  try {
    const rect = surface.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return { width: rect.width, height: rect.height };
  } catch {
    // Fall through to the window size.
  }
  return windowSize(win);
}

function windowSize(win: Window): ScreenSize {
  return { width: win.innerWidth, height: win.innerHeight };
}

/** Reports on `resize` and `orientationchange`; used without ResizeObserver or when it throws. */
function observeWindowEvents(surface: HTMLElement, win: Window, cb: (size: ScreenSize) => void): () => void {
  const handler = (): void => cb(measure(surface, win));
  try {
    win.addEventListener('resize', handler);
    win.addEventListener('orientationchange', handler);
  } catch {
    return () => {};
  }
  return () => {
    try {
      win.removeEventListener('resize', handler);
      win.removeEventListener('orientationchange', handler);
    } catch {
      // Nothing to undo.
    }
  };
}

function browserScreen(win: Window): ScreenEnv {
  return {
    observe(surface, cb) {
      cb(measure(surface, win));
      const RO = (win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
      if (typeof RO === 'function') {
        try {
          const observer = new RO((entries) => {
            const entry = entries[entries.length - 1];
            const box = entry?.contentRect;
            cb(box && box.width > 0 && box.height > 0 ? { width: box.width, height: box.height } : measure(surface, win));
          });
          observer.observe(surface);
          return () => observer.disconnect();
        } catch {
          // Fall back to window-size events.
        }
      }
      return observeWindowEvents(surface, win, cb);
    },
  };
}

function browserTimers(win: Window): Timers {
  return {
    setTimeout: (f, ms) => win.setTimeout(f, ms),
    clearTimeout: (id) => win.clearTimeout(id),
  };
}

/** Capture-phase `keydown` on the document, so the presenter sees keys before focused controls. */
function documentKeyDown(doc: Document): (cb: (e: KeyEventLike) => void) => () => void {
  return (cb) => {
    const listener = (e: KeyboardEvent): void => cb(e);
    try {
      doc.addEventListener('keydown', listener, true);
    } catch {
      return () => {};
    }
    return () => doc.removeEventListener('keydown', listener, true);
  };
}

export function createBrowserPresenterDeps(doc: Document = document, win: Window = window): PresenterDeps {
  const timers = browserTimers(win);
  let fullscreen: PresenterDeps['fullscreen'] = null;
  try {
    fullscreen = createFullscreenEnv(doc as unknown as FullscreenHost, timers);
  } catch {
    fullscreen = null;
  }
  let wakeLock: PresenterDeps['wakeLock'] = null;
  try {
    wakeLock = createWakeLockEnv(win.navigator as unknown as WakeLockNavigator);
  } catch {
    wakeLock = null;
  }
  const perf = win.performance;
  return {
    fullscreen,
    wakeLock,
    visibility: browserVisibility(doc),
    screen: browserScreen(win),
    onKeyDown: documentKeyDown(doc),
    timers,
    now: () => (perf && typeof perf.now === 'function' ? perf.now() : Date.now()),
  };
}
