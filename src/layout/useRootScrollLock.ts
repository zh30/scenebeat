/**
 * Keeps the document root at scroll offset (0, 0) (Requirements 1.2, 1.5, 1.6, 1.7, 9.4).
 *
 * On every root scroll or viewport change, when the root is scrolled away from
 * (0, 0) and no reset is already pending, one frame is requested that resets
 * the root scroll. At most one frame is pending at a time. Unmounting cancels a
 * pending frame and removes both listeners.
 */

import { useEffect } from 'react';
import type { FrameScheduler, ViewportEnv } from './deps';

export function useRootScrollLock(viewport: ViewportEnv, frames: FrameScheduler): void {
  useEffect(() => {
    let pending: number | null = null;

    const check = (): void => {
      if (pending !== null) return;
      const { x, y } = viewport.rootScroll();
      if (x === 0 && y === 0) return;
      pending = frames.request(() => {
        pending = null;
        viewport.resetRootScroll();
      });
    };

    const offScroll = viewport.onRootScroll(check);
    const offViewport = viewport.onViewportChange(check);

    return () => {
      offScroll();
      offViewport();
      if (pending !== null) {
        frames.cancel(pending);
        pending = null;
      }
    };
  }, [viewport, frames]);
}
