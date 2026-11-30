/**
 * Owns the Presenter_State of Presenter_Mode and applies its effects.
 *
 * `presenterStep` (`src/core/presenterState.ts`) decides; this hook keeps the state in a ref
 * plus `useState` and executes the returned effects, in order, against `usePlayback` (through
 * `PresenterPlayback`) and the injected `PresenterDeps`. `open()` commits the open state inside
 * `flushSync`, so the surface element exists when `request-fullscreen` runs and the Fullscreen
 * request happens synchronously within the click (criterion 1.4).
 *
 * While open, the hook listens to fullscreen changes and page visibility, sends `sync` when the
 * playback or the Storyboard changes, and holds the Wake_Lock through `useWakeLock`. Every
 * subscription is scoped to the open phase and removed on close or unmount (criterion 8.5).
 * Requirements 1.4, 2.1, 2.2, 4.1, 4.2, 5.2 to 5.7, 8.1, 8.2, 8.3, 8.5, 8.6, 10.4, 10.5,
 * 10.7, 12.7.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import {
  CLOSED,
  presenterStep,
  type PresenterEffect,
  type PresenterEvent,
  type PresenterState,
} from '../core/presenterState';
import type { StageHandle } from '../components/StageCanvas';
import type { PresenterDeps } from './deps';
import { useWakeLock } from './useWakeLock';

export type { StageHandle };

export interface PresenterPlayback {
  index: number;
  playing: boolean;
  total: number;
  /** The Storyboard object identity; a new value means the Storyboard was rebuilt or retimed. */
  storyboardKey: unknown;
  pause(): void;
  play(): void;
  select(i: number): void;
  tick(elapsedMs: number): void;
}

export interface UsePresenterResult {
  state: PresenterState;
  /** Called inside the Present_Button click handler, after the regeneration flush. */
  open(index: number, total: number): void;
  send(e: PresenterEvent): void;
  surfaceRef: RefObject<HTMLDivElement>;
  stageHandleRef: MutableRefObject<StageHandle | null>;
  /** Number of completed closes; App focuses the Present_Button when it grows. */
  closeCount: number;
}

/** Runs `f`; a throw counts as the API being unavailable for this call (criterion 12.7). */
function attempt<T>(f: () => T, fallback: T): T {
  try {
    return f();
  } catch {
    return fallback;
  }
}

export function usePresenter(deps: PresenterDeps, playback: PresenterPlayback): UsePresenterResult {
  const [state, setState] = useState<PresenterState>(CLOSED);
  const [closeCount, setCloseCount] = useState(0);
  const stateRef = useRef<PresenterState>(CLOSED);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const stageHandleRef = useRef<StageHandle | null>(null);
  /** The surface element of the current opening, for the unmount cleanup (refs are detached by then). */
  const openSurfaceRef = useRef<HTMLDivElement | null>(null);

  // Latest props for effect handlers and promise callbacks.
  const depsRef = useRef(deps);
  const playbackRef = useRef(playback);
  useLayoutEffect(() => {
    depsRef.current = deps;
    playbackRef.current = playback;
  });

  /** Incremented on every opening, so a late fullscreen result of an older opening is recognised. */
  const generationRef = useRef(0);
  /** The `storyboardKey` seen at the last `sync` (or at the opening). */
  const lastKeyRef = useRef<unknown>(playback.storyboardKey);

  // `send` and `run` call each other (promise results send events), so `send` goes through a ref.
  const sendRef = useRef<(e: PresenterEvent) => void>(() => {});

  const exitFullscreen = useCallback((): void => {
    const env = depsRef.current.fullscreen;
    if (env === null) return;
    try {
      void env.exit().catch(() => {});
    } catch {
      // Ignored: the close already happened (design: "exitFullscreen rejects").
    }
  }, []);

  const requestFullscreen = useCallback((): void => {
    const env = depsRef.current.fullscreen;
    const el = surfaceRef.current;
    const send = sendRef.current;
    if (env === null || el === null) {
      send({ type: 'fullscreen-failed' });
      return;
    }
    const generation = generationRef.current;
    let pending: Promise<void>;
    try {
      pending = env.request(el);
    } catch {
      send({ type: 'fullscreen-failed' });
      return;
    }
    const current = (): boolean =>
      generationRef.current === generation && stateRef.current.phase === 'open';
    Promise.resolve(pending).then(
      () => {
        if (current()) {
          sendRef.current({ type: 'fullscreen-entered' });
          return;
        }
        // Closed (or reopened) while the request was pending: leave the stale fullscreen again.
        if (attempt(() => env.element(), null) === el) exitFullscreen();
      },
      () => {
        if (current()) sendRef.current({ type: 'fullscreen-failed' });
      },
    );
  }, [exitFullscreen]);

  const run = useCallback(
    (effect: PresenterEffect): void => {
      const pb = playbackRef.current;
      switch (effect.type) {
        case 'pause':
          pb.pause();
          break;
        case 'select':
          pb.select(effect.index);
          break;
        case 'play-from-elapsed': {
          // Both dispatches in one handler, so usePlayback schedules one timer for D - e (5.2).
          const elapsed = attempt(() => stageHandleRef.current?.elapsed() ?? 0, 0);
          pb.play();
          pb.tick(elapsed);
          break;
        }
        case 'request-fullscreen':
          requestFullscreen();
          break;
        case 'exit-fullscreen':
          exitFullscreen();
          break;
        case 'closed':
          pb.pause();
          if (pb.index !== effect.index) pb.select(effect.index);
          setCloseCount((c) => c + 1);
          break;
      }
    },
    [exitFullscreen, requestFullscreen],
  );

  /** Steps the reducer and stores the state; returns the effects to run. */
  const step = useCallback((e: PresenterEvent): readonly PresenterEffect[] => {
    const result = presenterStep(stateRef.current, e);
    if (result.state !== stateRef.current) {
      if (stateRef.current.phase === 'closed' && result.state.phase === 'open') {
        generationRef.current += 1;
        lastKeyRef.current = playbackRef.current.storyboardKey;
      }
      stateRef.current = result.state;
    }
    return result.effects;
  }, []);

  const send = useCallback(
    (e: PresenterEvent): void => {
      const effects = step(e);
      setState(stateRef.current);
      for (const effect of effects) run(effect);
    },
    [run, step],
  );
  sendRef.current = send;

  const open = useCallback(
    (index: number, total: number): void => {
      let effects: readonly PresenterEffect[] = [];
      // Commit the open state now, so the surface is in the DOM for request-fullscreen (1.4).
      flushSync(() => {
        effects = step({
          type: 'open',
          index,
          total,
          fullscreenAvailable: depsRef.current.fullscreen !== null,
        });
        setState(stateRef.current);
      });
      for (const effect of effects) run(effect);
    },
    [run, step],
  );

  const isOpen = state.phase === 'open';

  // Fullscreen changes and page visibility, scoped to the open phase (2.1, 2.2, 5.7, 8.2, 8.5).
  useEffect(() => {
    if (!isOpen) return undefined;
    const surface = surfaceRef.current;
    const env = deps.fullscreen;

    const unsubscribeFullscreen =
      env === null
        ? () => {}
        : attempt(
            () =>
              env.onChange(() => {
                const el = attempt(() => env.element(), null);
                if (el !== null && el === surfaceRef.current) sendRef.current({ type: 'fullscreen-entered' });
                else if (el === null) sendRef.current({ type: 'fullscreen-left' });
              }),
            () => {},
          );

    const unsubscribeVisibility = attempt(
      () =>
        deps.visibility.onChange((visible) => {
          if (!visible) sendRef.current({ type: 'hidden' });
        }),
      () => {},
    );

    openSurfaceRef.current = surface;

    return () => {
      attempt(unsubscribeFullscreen, undefined);
      attempt(unsubscribeVisibility, undefined);
    };
  }, [deps, isOpen]);

  // Unmount while open (App error boundary): leave fullscreen when the surface still holds it.
  useEffect(
    () => () => {
      const env = depsRef.current.fullscreen;
      const surface = openSurfaceRef.current;
      if (stateRef.current.phase !== 'open' || env === null || surface === null) return;
      if (attempt(() => env.element(), null) === surface) exitFullscreen();
    },
    [exitFullscreen],
  );

  // Keep the Presenter_State and usePlayback consistent (4.2, 5.3, 5.5, 10.4, 10.5, 10.7).
  const { total, storyboardKey, index: playbackIndex, playing } = playback;
  useEffect(() => {
    if (!isOpen) return;
    const storyboardChanged = storyboardKey !== lastKeyRef.current;
    lastKeyRef.current = storyboardKey;
    send({ type: 'sync', total, storyboardChanged, playbackIndex, playing });
  }, [isOpen, total, storyboardKey, playbackIndex, playing, send]);

  useWakeLock(deps, isOpen);

  return { state, open, send, surfaceRef, stageHandleRef, closeCount };
}
