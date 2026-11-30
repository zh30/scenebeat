/**
 * Real browser `LayoutDeps`. This is the only module in the layout layer that
 * reads window size, `visualViewport`, the root scroll position, and animation
 * frames. Only `src/main.tsx` imports it; tests use `defaultLayoutDeps()` or
 * fakes (Requirements 1.7, 2.10, 8.1, 12.3).
 */

import type { LayoutDeps, ViewportEnv, VisualViewportLike, FrameScheduler } from './deps';

/** The larger-magnitude of two offsets, so a non-zero value from either source is reported. */
function pick(a: number, b: number): number {
  return Math.abs(a) >= Math.abs(b) ? a : b;
}

function browserViewport(): ViewportEnv {
  return {
    layoutSize: () => ({ width: window.innerWidth, height: window.innerHeight }),
    visualViewport(): VisualViewportLike | null {
      const vv = window.visualViewport;
      if (!vv) return null;
      return { height: vv.height, offsetTop: vv.offsetTop, scale: vv.scale };
    },
    onViewportChange(f) {
      const handler = (): void => f();
      const vv = window.visualViewport;
      window.addEventListener('resize', handler);
      window.addEventListener('orientationchange', handler);
      vv?.addEventListener('resize', handler);
      vv?.addEventListener('scroll', handler);
      return () => {
        window.removeEventListener('resize', handler);
        window.removeEventListener('orientationchange', handler);
        vv?.removeEventListener('resize', handler);
        vv?.removeEventListener('scroll', handler);
      };
    },
    rootScroll() {
      const el = document.scrollingElement;
      const elX = el ? el.scrollLeft : 0;
      const elY = el ? el.scrollTop : 0;
      return { x: pick(elX, window.scrollX), y: pick(elY, window.scrollY) };
    },
    resetRootScroll() {
      const el = document.scrollingElement;
      if (el && typeof el.scrollTo === 'function') el.scrollTo(0, 0);
      window.scrollTo(0, 0);
    },
    onRootScroll(f) {
      const handler = (): void => f();
      window.addEventListener('scroll', handler, { passive: true });
      return () => window.removeEventListener('scroll', handler);
    },
  };
}

const browserFrames: FrameScheduler = {
  request: (f) => window.requestAnimationFrame(() => f()),
  cancel: (id) => window.cancelAnimationFrame(id),
};

export function createBrowserLayoutDeps(): LayoutDeps {
  return { viewport: browserViewport(), frames: browserFrames };
}
