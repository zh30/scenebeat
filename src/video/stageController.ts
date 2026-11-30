/**
 * Preview loop of the Player's canvas stage (scenebeat-scene-visuals
 * Requirements 17 and 18). Owns the Preview_Clock state, paints with the
 * shared Scene_Painter, and requests animation frames only while the frame
 * still changes. No React state is read or written in the loop.
 */
import { elapsedAt, needsFrames, nextClock, settledClock, type ClockState } from '../core/previewClock';
import type { MotionMode } from '../core/sceneMotion';
import type { FrameContext } from './canvasTypes';
import { createScenePainter, type PaintSource } from './scenePainter';
import type { StageDeps } from './stageDeps';

/** Backing-store scale cap (Requirement 17.2). */
export const MAX_DPR = 2;

export interface StagePlayback {
  playing: boolean;
  /** Remaining time of the current Scene at the last playback event. */
  remainingMs: number;
}

/** The parts of a canvas element the controller touches. */
export interface StageCanvasElement {
  width: number;
  height: number;
}

export interface StageController {
  /** Attaches a canvas; returns false when no 2D context could be created. */
  setCanvas(canvas: StageCanvasElement | null): boolean;
  /** The Scene to paint, its id (scene changes reset the clock), and the playback state. */
  setInput(src: PaintSource | null, sceneId: string, playback: StagePlayback): void;
  setMotionMode(mode: MotionMode): void;
  /** Resizes the backing store to `css × dpr` (capped at 2) and repaints at once. */
  setSize(cssWidth: number, cssHeight: number): void;
  /**
   * Stops painting and cancels the pending frame (scenebeat-presenter-mode
   * criterion 3.6). `setInput` and `setSize` still update the clock and the
   * backing store while suspended.
   */
  suspend(): void;
  /**
   * Ends the suspension and paints the current Scene's Settled_Frame once,
   * requesting no frames (scenebeat-presenter-mode criterion 8.3).
   */
  resumeSettled(): void;
  dispose(): void;
  /** Current elapsed time in the Scene (for tests). */
  elapsed(): number;
}

export function createStageController(deps: StageDeps): StageController {
  const painter = createScenePainter({ createTile: deps.createTile });
  let canvas: StageCanvasElement | null = null;
  let ctx: FrameContext | null = null;
  let source: PaintSource | null = null;
  let sceneId = '';
  let clock: ClockState | null = null;
  let mode: MotionMode = 'full';
  let pending: number | null = null;
  let disposed = false;
  let suspended = false;

  const paintAt = (now: number): void => {
    if (suspended || !ctx || !source || !clock || !canvas || canvas.width < 1) return;
    painter.paint(ctx, source, elapsedAt(clock, now), mode, canvas.width / source.layout.width);
  };

  const frame = (now: number): void => {
    pending = null;
    if (disposed) return;
    paintAt(now);
    if (clock && needsFrames(clock, now)) schedule();
  };

  function schedule(): void {
    if (disposed || suspended || pending !== null) return;
    pending = deps.clock.request(frame);
  }

  return {
    setCanvas(next) {
      canvas = next;
      ctx = next ? deps.getContext(next as HTMLCanvasElement) : null;
      if (next && ctx) {
        paintAt(deps.clock.now());
        schedule();
      }
      return next === null || ctx !== null;
    },
    setInput(src, id, playback) {
      source = src;
      if (!src) return;
      const now = deps.clock.now();
      if (id !== sceneId) {
        sceneId = id;
        clock = null;
      }
      clock = nextClock(
        clock,
        {
          sceneId: id,
          durationMs: src.plan.durationMs,
          settleMs: src.plan.settleMs,
          exitStartMs: src.plan.exitStartMs,
          playing: playback.playing,
          remainingMs: playback.remainingMs,
        },
        now,
      );
      paintAt(now);
      schedule();
    },
    setMotionMode(next) {
      if (next === mode) return;
      mode = next;
      schedule();
    },
    setSize(cssWidth, cssHeight) {
      if (!canvas || !(cssWidth >= 1) || !(cssHeight >= 1)) return;
      const dpr = Math.min(Math.max(deps.devicePixelRatio(), 1), MAX_DPR);
      const w = Math.round(cssWidth * dpr);
      const h = Math.round(cssHeight * dpr);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      paintAt(deps.clock.now());
    },
    suspend() {
      suspended = true;
      if (pending !== null) deps.clock.cancel(pending);
      pending = null;
    },
    resumeSettled() {
      suspended = false;
      if (disposed) return;
      const now = deps.clock.now();
      if (clock) clock = settledClock(clock, now);
      paintAt(now);
    },
    dispose() {
      disposed = true;
      if (pending !== null) deps.clock.cancel(pending);
      pending = null;
    },
    elapsed() {
      return clock ? elapsedAt(clock, deps.clock.now()) : 0;
    },
  };
}
