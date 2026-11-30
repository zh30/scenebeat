// Preview and video parity (scenebeat-scene-visuals Requirements 8.6, 16.4, 17.1, 17.4, 21.5):
// the Player's canvas stage and renderVideo paint the same draw calls for the same
// (scene, elapsedMs) pairs, apart from the backing-store scale.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { Player } from '../src/components/Player';
import { buildStoryboard } from '../src/core/buildStoryboard';
import type { AspectRatioId } from '../src/core/aspectRatio';
import { FPS, planFrames } from '../src/core/framePlan';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import type { FrameClock } from '../src/video/frameClock';
import { fallbackMeasure } from '../src/video/measure';
import type { Recorder } from '../src/video/recorder';
import { renderVideo, type RenderDeps } from '../src/video/renderJob';
import { createScenePainter } from '../src/video/scenePainter';
import { createManualStage } from './manualStage';
import { createRecordingContext, framesOf, withoutScale } from './recordingContext';

const RATIO: AspectRatioId = '9:16';
const TRANSCRIPT = 'Revenue grew 45% last year.\n她说：「别放弃。」\nThen we launched the beta.';
const storyboard = buildStoryboard(TRANSCRIPT, new Date(0));
const plan = planFrames(storyboard.scenes.map((s) => s.durationMs), FPS);

/** Gradient and pattern ids count per context; the grain pattern is created once per painter. */
const normalize = (frame: readonly string[]): string[] =>
  withoutScale(frame)
    .filter((c) => !c.startsWith('createPattern('))
    .map((c) => c.replace(/(Gradient|pattern)#\d+/g, '$1#'));

let widthDesc: PropertyDescriptor | undefined;
const originalMatchMedia = window.matchMedia;
beforeEach(() => {
  widthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 480 });
});
afterEach(() => {
  if (widthDesc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDesc);
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
});

/** Every frame of renderVideo, in frame order, with the OS reporting reduced motion. */
async function exportFrames(): Promise<string[][]> {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)', media: q, addEventListener() {}, removeEventListener() {} })),
  });
  const rec = createRecordingContext();
  let now = 0;
  let pending: ((t: number) => void) | null = null;
  const clock: FrameClock = {
    now: () => now,
    request(cb) {
      pending = cb;
      return 1;
    },
    cancel() {
      pending = null;
    },
  };
  const recorder: Recorder = { start() {}, stop: () => Promise.resolve([new Blob(['v'])]), discard() {}, onError() {} };
  const stream = { getTracks: () => [], getVideoTracks: () => [], getAudioTracks: () => [] } as unknown as MediaStream;
  const deps: RenderDeps = {
    createCanvas: () => ({ ctx: rec.ctx, captureStream: () => stream }),
    createRecorder: () => recorder,
    clock,
    fontsReady: () => Promise.resolve(),
    isTypeSupported: (t) => t.startsWith('video/webm'),
    visibility: { isHidden: () => false, onHidden: () => () => {} },
    measure: fallbackMeasure,
    createTile: () => ({}) as CanvasImageSource,
  };
  const job = renderVideo({ storyboard, ratio: RATIO }, deps, { signal: new AbortController().signal, onProgress() {} });
  await new Promise((r) => setTimeout(r, 0));
  // Half a frame past each frame time, so float rounding never skips a frame.
  for (let k = 1; pending !== null; k++) {
    now = (k * 1000) / FPS + 0.5;
    const cb: (t: number) => void = pending;
    pending = null;
    cb(now);
  }
  expect((await job).kind).toBe('completed');
  return framesOf(rec.calls);
}

/** The Player's frame for scene `index` at each elapsed time, playing from the scene start. */
function previewFrames(index: number, elapsed: readonly number[]): string[][] {
  const stage = createManualStage({ reduced: false });
  const scene = storyboard.scenes[index];
  render(
    <Player
      storyboard={storyboard}
      index={index}
      playing
      remainingMs={scene.durationMs}
      ratio={RATIO}
      measure={fallbackMeasure}
      stage={stage.deps}
      onPlay={() => {}}
      onPause={() => {}}
      onPrev={() => {}}
      onNext={() => {}}
    />,
  );
  const out = elapsed.map((e) => {
    stage.rec.reset();
    act(() => stage.advanceTo(e));
    const frames = framesOf(stage.rec.calls);
    expect(frames.length).toBeGreaterThan(0);
    return frames[frames.length - 1];
  });
  cleanup();
  return out;
}

describe('preview and video parity', () => {
  it('paints equal frames for equal (scene, elapsedMs) pairs', async () => {
    expect(storyboard.scenes.map((s) => s.template)).toEqual(['big-number', 'quote', 'timeline']);
    const exported = await exportFrames();
    expect(exported).toHaveLength(plan.length);
    for (let i = 0; i < storyboard.scenes.length; i++) {
      const frames = plan.filter((f) => f.sceneIndex === i);
      const preview = previewFrames(i, frames.map((f) => f.elapsedMs));
      frames.forEach((f, j) => {
        expect(normalize(preview[j]), `scene ${i} at ${f.elapsedMs} ms`).toEqual(normalize(exported[f.k]));
      });
    }
  });

  it('exports the last scene without an exit, in full motion', async () => {
    const exported = await exportFrames();
    const last = storyboard.scenes.length - 1;
    const scene = storyboard.scenes[last];
    const f = plan[plan.length - 1];
    expect(f.sceneIndex).toBe(last);
    const variant = detectVariant(scene);
    const layout = layoutScene(scene, variant, RATIO, fallbackMeasure);
    const paint = (isLast: boolean, mode: 'full' | 'reduced') => {
      const rec = createRecordingContext();
      createScenePainter({ createTile: () => ({}) as CanvasImageSource }).paint(
        rec.ctx,
        { layout, plan: buildMotionPlan(layout, variant, scene.index, scene.durationMs, isLast), template: scene.template },
        f.elapsedMs,
        mode,
        1,
      );
      return normalize(rec.calls);
    };
    expect(normalize(exported[f.k])).toEqual(paint(true, 'full'));
    expect(paint(true, 'full')).not.toEqual(paint(false, 'full'));
    expect(paint(true, 'full')).not.toEqual(paint(true, 'reduced'));
  });
});
