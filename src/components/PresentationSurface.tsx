/**
 * Presentation_Surface: the full-screen (or overlay) view of Presenter_Mode.
 * It shows the Presentation_Stage, a second `StageCanvas` painted by the same
 * Scene_Painter as the Player and the video, centred on black by
 * `fitPresentation`, and the auto-hiding Presenter_Controls. It shows nothing
 * else of the app: no App_Bar, panel, Tab_Bar, template badge, progress bar,
 * or Notice_Area content.
 *
 * Requirements 2.3 to 2.6, 3.1, 3.3 to 3.5, 3.7, 7.1 to 7.6, 7.8, 7.9,
 * 11.2 to 11.6, 12.4.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import type { AspectRatioId } from '../core/aspectRatio';
import { fitPresentation, type ScreenSize } from '../core/presentationFit';
import type { NavigationCommand } from '../core/presenterKeys';
import type { PresenterState } from '../core/presenterState';
import type { MeasureText } from '../core/sceneLayout';
import type { Storyboard } from '../core/types';
import type { PresenterDeps } from '../presenter/deps';
import { CONTROLS_SELECTOR, useControlVisibility } from '../presenter/useControlVisibility';
import { usePresenterKeys } from '../presenter/usePresenterKeys';
import type { StageDeps } from '../video/stageDeps';
import { usePrefersReducedMotion } from './Player';
import { PresenterControls } from './PresenterControls';
import { StageCanvas, type StageHandle } from './StageCanvas';
import { useStageSource } from './stageSource';
import { TEMPLATE_LABELS } from './templateLabels';

export interface PresentationSurfaceProps {
  storyboard: Storyboard;
  /** The app playback state (`usePlayback`). */
  index: number;
  playing: boolean;
  remainingMs: number;
  ratio: AspectRatioId;
  measure: MeasureText;
  /** The same Stage_Deps object the Player uses (criterion 12.4). */
  stage: StageDeps;
  presenter: PresenterDeps;
  /** Open Presenter_State from `usePresenter`: surface kind, Advance_Mode, index, total. */
  state: Extract<PresenterState, { phase: 'open' }>;
  surfaceRef: RefObject<HTMLDivElement>;
  stageHandleRef: MutableRefObject<StageHandle | null>;
  /** Sends a Navigation_Command (keys, Previous, Next, Exit). */
  onCommand(c: NavigationCommand): void;
  /** The Auto-advance toggle. */
  onAutoAdvance(on: boolean): void;
}

const CONTROL_BUTTONS = `${CONTROLS_SELECTOR} button`;

/** Whether `t` is a Presenter_Controls button (Enter and Space then activate it, criterion 6.4). */
function isControlButton(t: EventTarget | null): boolean {
  const el = t as { closest?: (s: string) => Element | null } | null;
  return typeof el?.closest === 'function' && el.closest(CONTROL_BUTTONS) !== null;
}

export function PresentationSurface({
  storyboard,
  index,
  playing,
  remainingMs,
  ratio,
  measure,
  stage,
  presenter,
  state,
  surfaceRef,
  stageHandleRef,
  onCommand,
  onAutoAdvance,
}: PresentationSurfaceProps) {
  const reduced = usePrefersReducedMotion(stage.reducedMotion);
  const visibility = useControlVisibility(presenter, reduced);
  const { shown, dispatch, surfaceHandlers, controlsHandlers } = visibility;

  const { scene, current, total, built, sceneId } = useStageSource(storyboard, index, ratio, measure);

  // Manual_Advance holds the paused clock for the full duration, so a new
  // sceneId replays the entrance and holds the Settled_Frame; Auto_Advance
  // follows the app playback (criteria 4.3, 5.2).
  const auto = state.mode === 'auto';
  const duration = scene?.durationMs ?? 0;
  const playback = useMemo(
    () => (auto ? { playing, remainingMs } : { playing: false, remainingMs: duration }),
    [auto, playing, remainingMs, duration],
  );

  // Screen_Size: the surface's own size; changes are applied with flushSync so
  // the refit lands before the next paint (criterion 2.6).
  const [screen, setScreen] = useState<ScreenSize | null>(null);
  const { screen: screenEnv } = presenter;
  useLayoutEffect(() => {
    const el = surfaceRef.current;
    if (!el) return undefined;
    // A synchronous first call happens inside this effect, where flushSync is not allowed.
    let subscribing = true;
    const unsubscribe = screenEnv.observe(el, (size) => {
      if (subscribing) setScreen(size);
      else flushSync(() => setScreen(size));
    });
    subscribing = false;
    return unsubscribe;
  }, [screenEnv, surfaceRef]);
  const rect = screen ? fitPresentation(screen, ratio) : null;

  // Focus moves onto the surface when Presenter_Mode opens (criterion 11.2).
  useLayoutEffect(() => {
    surfaceRef.current?.focus({ preventScroll: true });
  }, [surfaceRef]);

  // Hidden controls give focus back to the surface, so Enter and Space map to
  // `next` again (criterion 11.4).
  useEffect(() => {
    if (shown) return;
    const el = surfaceRef.current;
    if (!el) return;
    const active = el.ownerDocument.activeElement;
    if (active && el.contains(active) && isControlButton(active)) el.focus({ preventScroll: true });
  }, [shown, surfaceRef]);

  const reveal = useCallback(() => dispatch({ type: 'reveal', at: presenter.now() }), [dispatch, presenter]);

  usePresenterKeys(presenter, {
    surface: state.surface,
    onCommand,
    onReveal: reveal,
    isOnButton: isControlButton,
    onNavigation: () => dispatch({ type: 'navigation' }),
  });

  // Tab and Shift+Tab stay within the controls and the surface (criterion 11.3).
  const surfaceKeyDown = surfaceHandlers.onKeyDown;
  const handleKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      surfaceKeyDown(e);
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = surfaceRef.current;
      if (!el) return;
      const buttons = Array.from(el.querySelectorAll<HTMLElement>(CONTROL_BUTTONS));
      if (buttons.length === 0) {
        e.preventDefault();
        el.focus({ preventScroll: true });
        return;
      }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      const active = el.ownerDocument.activeElement;
      const onSurface = active === el || !buttons.includes(active as HTMLElement);
      if (e.shiftKey) {
        if (onSurface || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (onSurface || active === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [surfaceKeyDown, surfaceRef],
  );

  return (
    <div
      ref={surfaceRef}
      className="sb-present"
      role="dialog"
      aria-modal="true"
      aria-label="Presentation"
      tabIndex={-1}
      data-surface={state.surface}
      data-controls={shown ? 'shown' : 'hidden'}
      data-motion={reduced ? 'reduced' : 'full'}
      onPointerMove={surfaceHandlers.onPointerMove}
      onPointerDown={surfaceHandlers.onPointerDown}
      onTouchStart={surfaceHandlers.onTouchStart}
      onFocus={surfaceHandlers.onFocus}
      onBlur={surfaceHandlers.onBlur}
      onKeyDown={handleKeyDown}
    >
      {rect && scene ? (
        // A click or tap on the stage is only Pointer_Activity (criterion 7.8).
        <div
          className="sb-present__stage"
          style={{
            left: `${rect.x}px`,
            top: `${rect.y}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          }}
        >
          {built ? (
            <StageCanvas
              scene={scene}
              layout={built.layout}
              source={built.source}
              sceneId={sceneId}
              playback={playback}
              reducedMotion={reduced}
              size={{ width: rect.width, height: rect.height }}
              deps={stage}
              handleRef={stageHandleRef}
            />
          ) : (
            <p className="sb-visually-hidden" data-testid="scene-text-alt">
              {TEMPLATE_LABELS[scene.template]}: {scene.text}
            </p>
          )}
        </div>
      ) : null}
      <PresenterControls
        current={current}
        total={total}
        mode={state.mode}
        shown={shown}
        onPrevious={() => onCommand('previous')}
        onNext={() => onCommand('next')}
        onAutoAdvance={onAutoAdvance}
        onExit={() => onCommand('exit')}
        {...controlsHandlers}
      />
    </div>
  );
}

export default PresentationSurface;
