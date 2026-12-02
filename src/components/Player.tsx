import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Ref, type RefObject } from 'react';
import { DEFAULT_ASPECT_RATIO, getAspectRatio, type AspectRatioId } from '../core/aspectRatio';
import type { MeasureText } from '../core/sceneLayout';
import { fitStage, type RegionSize } from '../core/stageFit';
import type { Storyboard } from '../core/types';
import { useElementSize } from '../layout/useElementSize';
import { formatPosition } from '../playback/positionLabel';
import { fallbackMeasure } from '../video/measure';
import { defaultStageDeps, type ReducedMotionSource, type StageDeps } from '../video/stageDeps';
import { NextIcon, PauseIcon, PlayIcon, PresentIcon, PrevIcon } from './icons';
import { StageCanvas } from './StageCanvas';
import { useStageSource } from './stageSource';
import { TEMPLATE_LABELS } from './templateLabels';

/**
 * Tracks the reduced-motion preference from an injected source (scene-visuals
 * Requirement 16.5): a change re-renders the Player, and the stage uses the
 * new Motion_Mode from the next painted frame.
 */
export function usePrefersReducedMotion(source: ReducedMotionSource): boolean {
  const [reduced, setReduced] = useState<boolean>(() => source.matches());
  useEffect(() => {
    setReduced(source.matches());
    return source.subscribe(setReduced);
  }, [source]);
  return reduced;
}

/**
 * Width in CSS px of the referenced element, tracked with ResizeObserver.
 * Falls back to `clientWidth`, then 1, when ResizeObserver or layout is unavailable.
 */
export function useElementWidth(ref: RefObject<HTMLElement>): number {
  const [width, setWidth] = useState(1);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setWidth(el.clientWidth || 1);
    read();
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (typeof w === 'number' && w > 0) setWidth(w);
      else read();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);

  return width;
}

export interface PlayerProps {
  storyboard: Storyboard;
  /** Zero-based index of the current scene (from playback state). */
  index: number;
  /** Whether playback is advancing (from playback state). */
  playing: boolean;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** Overrides the detected OS reduced-motion preference when provided. */
  reducedMotion?: boolean;
  /** Output shape of the screen and stage. Defaults to 16:9. */
  ratio?: AspectRatioId;
  /** Text measurer shared with the video renderer. Defaults to `fallbackMeasure`. */
  measure?: MeasureText;
  /** Disables every playback control (while a video renders). */
  disabled?: boolean;
  /** Remaining time of the current scene at the last playback event (from playback state). */
  remainingMs?: number;
  /** Canvas, frame clock, and reduced-motion preference for the stage. Defaults to `defaultStageDeps()`. */
  stage?: StageDeps;
  /** Opens Presenter_Mode; the Present_Button renders only when given (presenter-mode 1.1). */
  onPresent?: () => void;
  /** Ref to the Present_Button, so focus can return to it on close (presenter-mode 8.4). */
  presentButtonRef?: Ref<HTMLButtonElement>;
  /** Suspends the Preview_Canvas while Presenter_Mode is open (presenter-mode 3.6, 8.3). */
  suspended?: boolean;
}

const defaultStage = defaultStageDeps();

/**
 * Presentational player: renders the current Scene and the playback controls
 * (Req 5.1, 5.2, 5.3, 5.5 to 5.8, 5.12, 5.13). Timing lives in usePlayback.
 * Play and Pause share one toggle button whose name follows the state.
 * The stage paints the Scene on a canvas with the same Scene_Painter as the
 * video (scene-visuals Requirement 17), or shows the Fallback_View when the
 * browser has no 2D context.
 */
export function Player({
  storyboard,
  index,
  playing,
  onPlay,
  onPause,
  onPrev,
  onNext,
  reducedMotion,
  ratio = DEFAULT_ASPECT_RATIO,
  measure = fallbackMeasure,
  disabled = false,
  remainingMs,
  stage = defaultStage,
  onPresent,
  presentButtonRef,
  suspended = false,
}: PlayerProps) {
  const prefersReducedMotion = usePrefersReducedMotion(stage.reducedMotion);
  const reduced = reducedMotion ?? prefersReducedMotion;
  const screenRef = useRef<HTMLDivElement>(null);
  const screenWidth = useElementWidth(screenRef);
  const regionRef = useRef<HTMLDivElement>(null);
  const regionSize = useElementSize(regionRef);
  // Last Stage_Region size of at least 1 px on both sides; kept while the region
  // measures below 1 px so the Stage_Frame keeps its last applied size (Req 7.4, 7.5).
  const lastRegionRef = useRef<RegionSize | null>(null);
  if (regionSize.width >= 1 && regionSize.height >= 1) lastRegionRef.current = regionSize;
  const region = lastRegionRef.current;

  const { scene, current, total, built, sceneId } = useStageSource(storyboard, index, ratio, measure);
  const isEmpty = total === 0;

  const spec = getAspectRatio(ratio);
  const playback = useMemo(
    () => ({ playing, remainingMs: remainingMs ?? scene?.durationMs ?? 0 }),
    [playing, remainingMs, scene?.durationMs],
  );
  const [ratioW, ratioH] = spec.id.split(':');
  const fit = useMemo(() => (region ? fitStage(region, ratio) : null), [region, ratio]);
  const screenStyle = {
    '--sb-ratio-w': ratioW,
    '--sb-ratio-h': ratioH,
    ...(fit ? { width: `${fit.width}px`, height: `${fit.height}px` } : {}),
  } as CSSProperties;
  const stageSize = fit
    ? { width: fit.width, height: fit.height }
    : { width: screenWidth, height: (screenWidth * spec.height) / spec.width };
  // Unused Stage_Region height below the Stage_Frame; the medium and compact
  // CSS moves the progress bar and the Transport_Row up by it (compact-layout 13.3, 13.4).
  const lift = fit && region ? Math.max(0, region.height - fit.height) : 0;
  const playerStyle = { '--sb-stage-lift': `${lift}px` } as CSSProperties;

  return (
    <section className="sb-player" aria-label="Preview" style={playerStyle}>
      <div className="sb-player__stage-region" ref={regionRef}>
        <div
          className="sb-player__screen"
          ref={screenRef}
          data-ratio={spec.id}
          data-raised={fit?.raised ? 'true' : undefined}
          style={screenStyle}
        >
          {scene && built ? (
            <>
              <StageCanvas
                scene={scene}
                layout={built.layout}
                source={built.source}
                sceneId={sceneId}
                playback={playback}
                reducedMotion={reduced}
                size={stageSize}
                deps={stage}
                suspended={suspended}
              />
              <span className={`sb-player__tag sb-badge sb-badge--${scene.template}`}>
                {TEMPLATE_LABELS[scene.template]}
              </span>
            </>
          ) : (
            <div className="sb-player__empty" role="status">
              <strong>Nothing to preview yet</strong>
              <span>Paste some text in step 1, or load the sample.</span>
            </div>
          )}
        </div>
      </div>

      <ol className="sb-progress" aria-hidden="true">
        {storyboard.scenes.map((s) => (
          <li
            key={s.index}
            className={s.index < current ? 'is-done' : s.index === current ? 'is-current' : undefined}
          />
        ))}
      </ol>

      <div className="sb-player__controls" role="group" aria-label="Playback controls">
        <button
          type="button"
          className="sb-icon-button"
          aria-label="Previous"
          title="Previous scene"
          onClick={onPrev}
          disabled={disabled || isEmpty || current === 0}
        >
          <PrevIcon />
        </button>
        <button
          type="button"
          className="sb-play-button"
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play'}
          onClick={playing ? onPause : onPlay}
          disabled={disabled || isEmpty}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="sb-icon-button"
          aria-label="Next"
          title="Next scene"
          onClick={onNext}
          disabled={disabled || isEmpty || current === total - 1}
        >
          <NextIcon />
        </button>
        <div className="sb-player__aside">
          <span className="sb-player__position" aria-live="polite">
            {isEmpty ? '0 / 0' : formatPosition(current, total)}
          </span>
          {onPresent ? (
            <button
              type="button"
              className="sb-button sb-present-button"
              aria-label="Present full screen"
              title="Present"
              ref={presentButtonRef}
              onClick={onPresent}
              disabled={disabled || isEmpty}
            >
              <PresentIcon />
              <span>Present</span>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default Player;
