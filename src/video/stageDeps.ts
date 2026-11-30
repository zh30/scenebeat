/**
 * StageDeps (scenebeat-scene-visuals Requirement 17.6): every browser API the
 * Player's canvas stage needs, injected so tests pass fakes. Only
 * `src/main.tsx` calls `createBrowserStageDeps()`.
 */
import type { FrameContext } from './canvasTypes';
import { rafClock, type FrameClock } from './frameClock';
import { createCanvasTile } from './renderJob';
import type { PainterDeps } from './scenePainter';

export interface ReducedMotionSource {
  matches(): boolean;
  /** Calls `cb` when the preference changes; returns the unsubscribe function. */
  subscribe(cb: (matches: boolean) => void): () => void;
}

export interface StageDeps {
  /** True when the browser can create a 2D canvas context. */
  supports2d(): boolean;
  getContext(canvas: HTMLCanvasElement): FrameContext | null;
  clock: FrameClock;
  devicePixelRatio(): number;
  reducedMotion: ReducedMotionSource;
  createTile: PainterDeps['createTile'];
}

/** No 2D context (the Player shows the Fallback_View), a timer clock, dpr 1, no reduced motion. */
export function defaultStageDeps(): StageDeps {
  return {
    supports2d: () => false,
    getContext: () => null,
    clock: {
      now: () => Date.now(),
      request: (cb) => setTimeout(() => cb(Date.now()), 0) as unknown as number,
      cancel: (id) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>),
    },
    devicePixelRatio: () => 1,
    reducedMotion: { matches: () => false, subscribe: () => () => {} },
    createTile: () => null,
  };
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Real browser dependencies. Reads globals only when called. */
export function createBrowserStageDeps(doc: Document = document, win: Window = window): StageDeps {
  let probed: boolean | null = null;
  const query = (): MediaQueryList | null => {
    try {
      return typeof win.matchMedia === 'function' ? win.matchMedia(REDUCED_MOTION_QUERY) : null;
    } catch {
      return null;
    }
  };
  return {
    supports2d() {
      if (probed === null) {
        try {
          probed = doc.createElement('canvas').getContext('2d') !== null;
        } catch {
          probed = false;
        }
      }
      return probed;
    },
    getContext(canvas) {
      try {
        return canvas.getContext('2d') as unknown as FrameContext | null;
      } catch {
        return null;
      }
    },
    clock: rafClock,
    devicePixelRatio: () => (typeof win.devicePixelRatio === 'number' && win.devicePixelRatio > 0 ? win.devicePixelRatio : 1),
    reducedMotion: {
      matches: () => query()?.matches ?? false,
      subscribe(cb) {
        const mql = query();
        if (!mql) return () => {};
        const listener = (e: MediaQueryListEvent): void => cb(e.matches);
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', listener);
          return () => mql.removeEventListener('change', listener);
        }
        if (typeof mql.addListener === 'function') {
          mql.addListener(listener);
          return () => mql.removeListener(listener);
        }
        return () => {};
      },
    },
    createTile: (size, rgba) => createCanvasTile(doc, size, rgba),
  };
}
