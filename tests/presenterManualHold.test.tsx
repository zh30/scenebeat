// Manual hold of Presenter_Mode (scenebeat-presenter-mode Requirements 3.6,
// 3.7, 4.3, 4.4, 13.4): in Manual_Advance the Presentation_Stage plays the
// entrance once, holds the Settled_Frame past the Display_Duration with no
// exit and no pending frame, never changes the Scene on its own, and the
// Player's Preview_Canvas requests no frames while the presentation is open.
import { createRef, type MutableRefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../src/components/App';
import { PresentationSurface } from '../src/components/PresentationSurface';
import type { StageHandle } from '../src/components/StageCanvas';
import { buildStoryboard } from '../src/core/buildStoryboard';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan, evaluateFrame, settleTime } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import type { Storyboard } from '../src/core/types';
import { SAMPLE_TRANSCRIPT } from '../src/data/sampleTranscript';
import type { FrameClock } from '../src/video/frameClock';
import { fallbackMeasure } from '../src/video/measure';
import { createScenePainter } from '../src/video/scenePainter';
import type { StageDeps } from '../src/video/stageDeps';
import { createManualPresenter, type ManualPresenter } from './manualPresenter';
import { createManualStage, type ManualStage } from './manualStage';
import { createRecordingContext, framesOf, withoutScale, type Recording } from './recordingContext';

const SCREEN = { width: 1024, height: 768 };
const STEP_MS = 16;

/** Stage deps with one recording context per canvas (Player or Presentation_Stage) and a logged frame clock. */
interface SplitStage {
  deps: StageDeps;
  manual: ManualStage;
  player: Recording;
  present: Recording;
  /** Every callback passed to `clock.request`, in order. */
  requests: Array<(t: number) => void>;
}

function createSplitStage(): SplitStage {
  const manual = createManualStage();
  const player = createRecordingContext();
  const present = createRecordingContext();
  const requests: Array<(t: number) => void> = [];
  const clock: FrameClock = {
    now: () => manual.deps.clock.now(),
    request(cb) {
      requests.push(cb);
      return manual.deps.clock.request(cb);
    },
    cancel: (id) => manual.deps.clock.cancel(id),
  };
  const deps: StageDeps = {
    ...manual.deps,
    clock,
    getContext: (canvas) => (canvas.closest('.sb-present') ? present.ctx : player.ctx),
  };
  return { deps, manual, player, present, requests };
}

/** Frames of `rec` painted at each clock time, keyed by the time. */
type TimedFrames = Array<{ t: number; frame: string[] }>;

function collect(rec: Recording, t: number, from: number, out: TimedFrames): void {
  for (const frame of framesOf(rec.calls.slice(from))) out.push({ t, frame });
}

/** Advances the stage clock, the fake app timers, and the presenter timers together until `untilMs`. */
function runUntil(stage: SplitStage, mp: ManualPresenter, untilMs: number, out: TimedFrames): void {
  while (stage.manual.now() < untilMs) {
    const t = Math.min(untilMs, stage.manual.now() + STEP_MS);
    const from = stage.present.calls.length;
    act(() => {
      vi.advanceTimersByTime(t - stage.manual.now());
      mp.advance(t - mp.now());
      stage.manual.advanceTo(t);
    });
    collect(stage.present, t, from, out);
  }
}

/** The `globalAlpha` in effect at each `fillText` of a frame (save/restore aware). */
function textAlphas(frame: readonly string[]): number[] {
  const stack: number[] = [];
  let alpha = 1;
  const out: number[] = [];
  for (const c of frame) {
    if (c === 'save()') stack.push(alpha);
    else if (c === 'restore()') alpha = stack.pop() ?? 1;
    else if (c.startsWith('globalAlpha=')) alpha = Number(c.slice('globalAlpha='.length));
    else if (c.startsWith('fillText(')) out.push(alpha);
  }
  return out;
}

/** Drops the gradient and pattern counters, so frames from one recording compare by content. */
const normalize = (frame: readonly string[]): string[] => withoutScale(frame).map((c) => c.replace(/#\d+/g, '#'));

/** Layout and motion plan of Scene 0 at 16:9, as both stages build them. */
function planScene0(storyboard: Storyboard) {
  const scene = storyboard.scenes[0];
  const variant = detectVariant(scene);
  const layout = layoutScene(scene, variant, '16:9', fallbackMeasure);
  const plan = buildMotionPlan(layout, variant, scene.index, scene.durationMs, storyboard.scenes.length === 1);
  return { scene, layout, plan };
}

const presentPosition = (): string | null | undefined =>
  document.querySelector('.sb-present__position')?.textContent;

let widthDesc: PropertyDescriptor | undefined;
let heightDesc: PropertyDescriptor | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  // A non-zero Player screen, so a Player frame would paint something.
  widthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  heightDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 480 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 270 });
});
afterEach(() => {
  if (widthDesc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDesc);
  if (heightDesc) Object.defineProperty(HTMLElement.prototype, 'clientHeight', heightDesc);
  vi.useRealTimers();
});

describe('Presenter_Mode manual hold in App (Req 3.6, 3.7, 4.3, 4.4, 13.4)', () => {
  it('holds the Settled_Frame past the Display_Duration without moving, and the Player stays idle', () => {
    const storyboard = buildStoryboard(SAMPLE_TRANSCRIPT);
    const total = storyboard.scenes.length;
    const { scene, layout, plan } = planScene0(storyboard);
    const settle = settleTime(scene.durationMs);
    expect(plan.settleMs).toBe(settle);
    // Every text element of Scene 0 is fully opaque by design, so any alpha below 1 is motion.
    for (const el of layout.elements) if (el.type === 'text') expect(el.alpha).toBe(1);
    // The model agrees: every element is fully shown at the Settle_Time.
    const settled = evaluateFrame(plan, layout, settle, 'full');
    expect(settled.layer).toBe(1);
    for (const s of settled.elements) expect(s.opacity).toBe(1);

    const stage = createSplitStage();
    const mp = createManualPresenter({ fullscreen: false, screen: SCREEN });
    const { container } = render(<App stage={stage.deps} presenter={mp.deps} />);
    expect(container.querySelector('.sb-player__position')?.textContent).toBe(`1 / ${total}`);

    // The Player is still in its entrance: it has a frame pending.
    const playerCallbacks = new Set(stage.requests);
    expect(playerCallbacks.size).toBeGreaterThan(0);
    expect(stage.player.calls.length).toBeGreaterThan(0);
    expect(stage.manual.pendingCount()).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Present full screen' }));
    expect(document.querySelector('.sb-present')).not.toBeNull();
    expect(presentPosition()).toBe(`1 / ${total}`);
    expect(screen.getByRole('button', { name: 'Auto-advance', hidden: true }).getAttribute('aria-pressed')).toBe('false');

    const playerCallsAtOpen = stage.player.calls.length;
    const requestsAtOpen = stage.requests.length;
    const frames: TimedFrames = [];
    collect(stage.present, 0, 0, frames);

    // Well past the Display_Duration of Scene 0.
    const end = scene.durationMs + 2000;
    runUntil(stage, mp, end, frames);

    // Manual_Advance: no tick moved the Scene (4.3, 4.4).
    expect(presentPosition()).toBe(`1 / ${total}`);
    expect(container.querySelector('.sb-player__position')?.textContent).toBe(`1 / ${total}`);

    // The Presentation_Stage stopped requesting frames once settled (3.7, 13.4).
    expect(stage.manual.pendingCount()).toBe(0);
    const lastFrameAt = Math.max(...frames.map((f) => f.t));
    expect(lastFrameAt).toBeGreaterThanOrEqual(settle);
    expect(lastFrameAt).toBeLessThan(settle + STEP_MS);

    // A repaint long after the Display_Duration (a resize) still shows the Settled_Frame: no exit.
    const from = stage.present.calls.length;
    act(() => mp.resize({ width: 1280, height: 720 }));
    collect(stage.present, end, from, frames);
    expect(stage.manual.pendingCount()).toBe(0);

    const after = frames.filter((f) => f.t >= settle);
    expect(after.length).toBeGreaterThanOrEqual(2);
    expect(after[after.length - 1].t).toBe(end);
    for (const { frame } of after) {
      const alphas = textAlphas(frame);
      expect(alphas.length).toBeGreaterThan(0);
      for (const a of alphas) expect(a).toBe(1);
    }

    // The held frames equal the Scene painted at exactly the Settle_Time.
    const ref = createRecordingContext();
    createScenePainter({ createTile: stage.deps.createTile }).paint(
      ref.ctx,
      { layout, plan, template: scene.template },
      settle,
      'full',
      1,
    );
    const expected = normalize(framesOf(ref.calls)[0]);
    for (const { frame } of after) expect(normalize(frame)).toEqual(expected);

    // The Player's Preview_Canvas painted nothing and requested no frames while presenting (3.6).
    expect(stage.player.calls.length).toBe(playerCallsAtOpen);
    const laterRequests = stage.requests.slice(requestsAtOpen);
    expect(laterRequests.length).toBeGreaterThan(0);
    for (const cb of laterRequests) expect(playerCallbacks.has(cb)).toBe(false);
  });
});

describe('Presentation_Stage controller in Manual_Advance (Req 4.3, 13.4)', () => {
  it('reports elapsed() equal to the Settle_Time after the Display_Duration, with no frame pending', () => {
    const storyboard = buildStoryboard(SAMPLE_TRANSCRIPT);
    const total = storyboard.scenes.length;
    const { scene } = planScene0(storyboard);
    const settle = settleTime(scene.durationMs);

    const stage = createSplitStage();
    const mp = createManualPresenter({ fullscreen: false, screen: SCREEN });
    const surfaceRef = createRef<HTMLDivElement>();
    const stageHandleRef: MutableRefObject<StageHandle | null> = { current: null };
    const onCommand = vi.fn();
    const onAutoAdvance = vi.fn();
    render(
      <PresentationSurface
        storyboard={storyboard}
        index={0}
        playing={false}
        remainingMs={scene.durationMs}
        ratio="16:9"
        measure={fallbackMeasure}
        stage={stage.deps}
        presenter={mp.deps}
        state={{ phase: 'open', surface: 'overlay', mode: 'manual', index: 0, total }}
        surfaceRef={surfaceRef}
        stageHandleRef={stageHandleRef}
        onCommand={onCommand}
        onAutoAdvance={onAutoAdvance}
      />,
    );
    expect(stageHandleRef.current).not.toBeNull();
    expect(stage.manual.pendingCount()).toBeGreaterThan(0);

    const frames: TimedFrames = [];
    runUntil(stage, mp, scene.durationMs + 2000, frames);

    expect(stageHandleRef.current?.elapsed()).toBe(settle);
    expect(stage.manual.pendingCount()).toBe(0);
    expect(presentPosition()).toBe(`1 / ${total}`);
    expect(onCommand).not.toHaveBeenCalled();
    expect(onAutoAdvance).not.toHaveBeenCalled();
  });
});
