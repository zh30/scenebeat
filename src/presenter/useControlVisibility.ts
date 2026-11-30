/**
 * Control_Visibility hook: holds the pure `VisibilityState`, runs the
 * Controls_Hide_Delay on the injected timers, and tracks input modality so
 * that only keyboard focus inside the Presenter_Controls keeps them shown.
 *
 * Mount it for the open phase of Presenter_Mode only: the state starts at
 * `initialVisibility(deps.now())` (controls shown, delay running).
 *
 * Requirements 7.1 to 7.6, 7.8.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  FocusEvent as ReactFocusEvent,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  TouchEvent as ReactTouchEvent,
} from 'react';
import {
  controlsShown,
  hideDueAt,
  initialVisibility,
  visibilityStep,
  type VisibilityEvent,
  type VisibilityState,
} from '../core/controlVisibility';
import type { PresenterDeps } from './deps';

/** Class name of the Presenter_Controls bar; focus inside it keeps the controls shown. */
export const CONTROLS_SELECTOR = '.sb-present__controls';

export type InputModality = 'keyboard' | 'pointer';

/** Spread on the Presentation_Surface. */
export interface SurfaceHandlers {
  onPointerMove(e: ReactPointerEvent<HTMLElement>): void;
  onPointerDown(e: ReactPointerEvent<HTMLElement>): void;
  onTouchStart(e: ReactTouchEvent<HTMLElement>): void;
  onFocus(e: ReactFocusEvent<HTMLElement>): void;
  onBlur(e: ReactFocusEvent<HTMLElement>): void;
  onKeyDown(e: ReactKeyboardEvent<HTMLElement>): void;
}

/** Spread on the Presenter_Controls bar. */
export interface ControlsHandlers {
  onPointerEnter(e: ReactPointerEvent<HTMLElement>): void;
  onPointerLeave(e: ReactPointerEvent<HTMLElement>): void;
}

export interface ControlVisibility {
  shown: boolean;
  dispatch(e: VisibilityEvent): void;
  surfaceHandlers: SurfaceHandlers;
  controlsHandlers: ControlsHandlers;
}

/** Whether `target` is an element inside (or is) the Presenter_Controls bar. */
function insideControls(target: EventTarget | null): boolean {
  const el = target as { closest?: (s: string) => Element | null } | null;
  return typeof el?.closest === 'function' && el.closest(CONTROLS_SELECTOR) !== null;
}

/**
 * `reducedMotion` only affects the CSS fade (`data-motion` on the surface), not
 * when the controls are shown; it is accepted so the surface has one entry point.
 */
export function useControlVisibility(
  deps: PresenterDeps,
  _reducedMotion: boolean,
): ControlVisibility {
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const [state, setState] = useState<VisibilityState>(() => initialVisibility(deps.now()));
  // Bumped when the hide timer fires so `shown` is recomputed at the new time.
  const [, setTick] = useState(0);
  const modalityRef = useRef<InputModality>('pointer');

  const dispatch = useCallback((e: VisibilityEvent): void => {
    setState((s) => visibilityStep(s, e));
  }, []);

  // One pending timer at `hideDueAt - now`; none while focus or hover keeps the controls shown.
  useEffect(() => {
    const due = hideDueAt(state);
    if (due === null) return undefined;
    const { timers, now } = depsRef.current;
    let id: number | null = null;
    const arm = (): void => {
      id = timers.setTimeout(() => {
        id = null;
        if (now() < due) {
          arm();
          return;
        }
        setTick((t) => t + 1);
      }, Math.max(0, due - now()));
    };
    arm();
    return () => {
      if (id !== null) timers.clearTimeout(id);
    };
  }, [state]);

  const surfaceHandlers = useMemo<SurfaceHandlers>(() => {
    const activity = (): void => dispatch({ type: 'activity', at: depsRef.current.now() });
    return {
      onPointerMove: activity,
      onPointerDown: () => {
        modalityRef.current = 'pointer';
        activity();
      },
      onTouchStart: activity,
      onFocus: (e) => {
        const inside = insideControls(e.target);
        dispatch({ type: 'focus', inside, keyboard: modalityRef.current === 'keyboard' });
      },
      onBlur: (e) => {
        // Focus moving to another control keeps it inside; leaving the bar (or the surface) ends it.
        if (insideControls(e.relatedTarget)) return;
        dispatch({ type: 'focus', inside: false, keyboard: modalityRef.current === 'keyboard' });
      },
      onKeyDown: () => {
        modalityRef.current = 'keyboard';
      },
    };
  }, [dispatch]);

  const controlsHandlers = useMemo<ControlsHandlers>(
    () => ({
      onPointerEnter: () => dispatch({ type: 'hover', inside: true }),
      onPointerLeave: () => dispatch({ type: 'hover', inside: false }),
    }),
    [dispatch],
  );

  return {
    shown: controlsShown(state, deps.now()),
    dispatch,
    surfaceHandlers,
    controlsHandlers,
  };
}
