import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { selectLayout, type LayoutMode } from '../core/layoutMode';
import { fitViewport } from '../core/viewportFit';
import type { ViewportEnv } from './deps';

export interface UseViewportOptions {
  mode: LayoutMode;
  onModeChange(mode: LayoutMode): void;
  textFieldFocused: boolean;
}

/**
 * Tracks the viewport for the App_Frame (Requirements 2.10, 3.5, 8.1, 8.2, 8.4).
 *
 * Subscribes once to `viewport.onViewportChange`. On every change it computes
 * `selectLayout(layoutSize())` and calls `onModeChange` only when the mode differs
 * from `opts.mode`, and computes `fitViewport` to write `--sb-kb-inset` and
 * `--sb-vv-top` on the frame element directly (no re-render per scroll event).
 * `keyboardOpen` is React state. It also recomputes when `textFieldFocused`
 * changes, so focusing a field while the keyboard is already up opens the
 * keyboard state.
 */
export function useViewport(
  viewport: ViewportEnv,
  frameRef: RefObject<HTMLElement>,
  opts: UseViewportOptions,
): { keyboardOpen: boolean } {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const update = useCallback(() => {
    const env = viewportRef.current;
    const { mode, onModeChange, textFieldFocused } = optsRef.current;

    const size = env.layoutSize();
    const next = selectLayout(size);
    if (next !== mode) onModeChange(next);

    const fit = fitViewport({
      layoutHeight: size.height,
      visual: env.visualViewport(),
      textFieldFocused,
    });
    const frame = frameRef.current;
    if (frame) {
      frame.style.setProperty('--sb-kb-inset', `${fit.keyboardInset}px`);
      frame.style.setProperty('--sb-vv-top', `${fit.offsetTop}px`);
    }
    setKeyboardOpen(fit.keyboardOpen);
  }, [frameRef]);

  useLayoutEffect(() => viewport.onViewportChange(update), [viewport, update]);

  useLayoutEffect(() => {
    update();
  }, [opts.textFieldFocused, update]);

  return { keyboardOpen };
}
