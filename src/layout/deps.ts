/**
 * Every browser API the layout layer uses, gathered into one injected object.
 *
 * `App` receives a `LayoutDeps` through its optional `layout` prop. The real
 * browser values are built by `src/layout/browserDeps.ts`, which only
 * `src/main.tsx` imports. `defaultLayoutDeps()` is the safe fallback used when
 * no prop is passed (tests, existing component tests): a fixed 1280x800
 * viewport (the Wide_Layout), no `visualViewport`, no events, and
 * `setTimeout(0)` frames (Requirements 1.7, 2.10, 8.1, 13.5, 13.6; compact
 * layout 19.5). Tests that need the Medium_Layout or the Compact_Layout pass
 * a fake `LayoutDeps`; `src/main.tsx` always passes the browser deps.
 */

import type { ViewportSize } from '../core/layoutMode';

export interface VisualViewportLike {
  height: number;
  offsetTop: number;
  scale: number;
}

export interface ViewportEnv {
  /** Layout viewport size: `innerWidth`, `innerHeight`. */
  layoutSize(): ViewportSize;
  /** `null` when `visualViewport` is unsupported. */
  visualViewport(): VisualViewportLike | null;
  /** Window resize, orientationchange, visualViewport resize and scroll; returns an unsubscribe function. */
  onViewportChange(f: () => void): () => void;
  /** Root scroll offsets (scrollingElement offsets, `window.scrollX/Y`). */
  rootScroll(): { x: number; y: number };
  /** `scrollingElement.scrollTo(0, 0)` and `window.scrollTo(0, 0)`. */
  resetRootScroll(): void;
  /** Window `scroll` (passive); returns an unsubscribe function. */
  onRootScroll(f: () => void): () => void;
}

export interface FrameScheduler {
  request(f: () => void): number;
  cancel(id: number): void;
}

export interface LayoutDeps {
  viewport: ViewportEnv;
  frames: FrameScheduler;
}

/** Default layout size: 1280x800, which selects the Wide_Layout. */
const DEFAULT_LAYOUT_SIZE: ViewportSize = { width: 1280, height: 800 };

/** Frames backed by `setTimeout(0)`, typed as numeric ids regardless of the runtime (browser or Node). */
const timeoutFrames: FrameScheduler = {
  request: (f) => globalThis.setTimeout(f, 0) as unknown as number,
  cancel: (id) => {
    globalThis.clearTimeout(id as unknown as Parameters<typeof globalThis.clearTimeout>[0]);
  },
};

/** Defaults with no browser integration: fixed 1280x800 viewport (wide), no visualViewport, no events, setTimeout(0) frames. */
export function defaultLayoutDeps(): LayoutDeps {
  return {
    viewport: {
      layoutSize: () => ({ ...DEFAULT_LAYOUT_SIZE }),
      visualViewport: () => null,
      onViewportChange: () => () => {},
      rootScroll: () => ({ x: 0, y: 0 }),
      resetRootScroll: () => {},
      onRootScroll: () => () => {},
    },
    frames: timeoutFrames,
  };
}
