// Component tests for the Player's canvas stage (scenebeat-scene-visuals
// Requirements 16.5, 17.2, 17.3, 17.5, 18.2, 18.3, 18.6, 18.7, 20.1 to 20.3, 21.6).
import { Profiler, createRef, type MutableRefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Player, type PlayerProps } from '../src/components/Player';
import { StageCanvas, type StageCanvasProps, type StageHandle } from '../src/components/StageCanvas';
import { TEMPLATE_LABELS } from '../src/components/templateLabels';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import type { Scene, Storyboard } from '../src/core/types';
import { fallbackMeasure } from '../src/video/measure';
import { createScenePainter } from '../src/video/scenePainter';
import type { StageDeps } from '../src/video/stageDeps';
import { createManualStage, type ManualStage } from './manualStage';
import { createRecordingContext, framesOf } from './recordingContext';

const scenes: Scene[] = [
  { index: 0, text: 'Revenue grew 45% last year.', template: 'big-number', durationMs: 2500, data: { value: '45%' } },
  { index: 1, text: '她说：「别放弃。」', template: 'quote', durationMs: 2600, data: { quote: '别放弃。' } },
  { index: 2, text: 'Then we launched the beta.', template: 'timeline', durationMs: 2250, data: { label: 'Then' } },
];
const storyboard: Storyboard = { version: '1.0', createdAt: '2026-01-01T00:00:00.000Z', sceneCount: scenes.length, scenes };

const SCREEN_WIDTH = 480;
let widthDesc: PropertyDescriptor | undefined;
beforeEach(() => {
  widthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => SCREEN_WIDTH });
});
afterEach(() => {
  if (widthDesc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDesc);
});

function renderPlayer(stage: StageDeps | undefined, overrides: Partial<PlayerProps> = {}, onRender?: () => void) {
  const props: PlayerProps = {
    storyboard,
    index: 0,
    playing: false,
    onPlay: vi.fn(),
    onPause: vi.fn(),
    onPrev: vi.fn(),
    onNext: vi.fn(),
    stage,
    ...overrides,
  };
  const tree = (p: PlayerProps) => (
    <Profiler id="player" onRender={() => onRender?.()}>
      <Player {...p} />
    </Profiler>
  );
  const utils = render(tree(props));
  return { ...utils, props, update: (next: Partial<PlayerProps>) => utils.rerender(tree({ ...props, ...next })) };
}

/** Runs frames 16 ms apart until none is pending; returns how many ran. */
function runFrames(stage: ManualStage, limitMs = 10_000): number {
  let frames = 0;
  while (stage.pendingCount() > 0 && frames * 16 < limitMs) {
    act(() => stage.advanceTo(stage.now() + 16));
    frames += 1;
  }
  return frames;
}

const canvasEl = (container: HTMLElement) => container.querySelector('canvas') as HTMLCanvasElement | null;

describe('StageCanvas without a 2D context', () => {
  it('shows the Fallback_View text, no canvas, no text alternative, and working controls', () => {
    const { container, props } = renderPlayer(undefined, { index: 1 });
    expect(canvasEl(container)).toBeNull();
    expect(screen.queryByTestId('scene-text-alt')).toBeNull();
    expect(container.querySelector('blockquote.sb-quote__text')?.textContent).toBe('别放弃。');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(props.onNext).toHaveBeenCalledTimes(1);
  });

  it('falls back when getContext returns null after mount', () => {
    const stage = createManualStage();
    const { container } = renderPlayer({ ...stage.deps, getContext: () => null }, { index: 1 });
    expect(canvasEl(container)).toBeNull();
    expect(screen.queryByTestId('scene-text-alt')).toBeNull();
    expect(screen.getByTestId('scene-view').dataset.template).toBe('quote');
  });
});

describe('StageCanvas with a 2D context', () => {
  it('renders an aria-hidden canvas and a text alternative with the full text outside live regions', () => {
    const stage = createManualStage();
    const text = '增长'.repeat(1000);
    const long: Scene = { index: 0, text, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['增长'] } };
    const { container } = renderPlayer(stage.deps, { storyboard: { ...storyboard, sceneCount: 1, scenes: [long] } });
    expect(layoutScene(long, detectVariant(long), '16:9', fallbackMeasure).truncated).toBe(true);
    expect(canvasEl(container)?.getAttribute('aria-hidden')).toBe('true');
    const alt = screen.getByTestId('scene-text-alt');
    expect(alt.textContent).toBe(`${TEMPLATE_LABELS['keyword-highlight']}: ${text}`);
    expect(alt.closest('[aria-live]')).toBeNull();
    expect(screen.queryByTestId('scene-view')).toBeNull();
  });

  it('sizes the backing store to css × dpr and resizes it when the stage changes', () => {
    const stage = createManualStage({ dpr: 2 });
    const { container, update } = renderPlayer(stage.deps);
    const canvas = canvasEl(container)!;
    expect([canvas.width, canvas.height]).toEqual([960, 540]);
    stage.rec.reset();
    update({ ratio: '9:16' });
    expect([canvas.width, canvas.height]).toEqual([960, Math.round(((SCREEN_WIDTH * 1920) / 1080) * 2)]);
    expect(stage.rec.calls.length).toBeGreaterThan(0);
  });

  it('sizes the backing store from the canvas box when ResizeObserver measures it', () => {
    const had = 'ResizeObserver' in globalThis;
    const original = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    class FakeResizeObserver {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe(target: Element) {
        const size = target.tagName === 'CANVAS' ? { width: 478, height: 268.875 } : { width: 0, height: 0 };
        this.cb([{ target, contentRect: size } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, writable: true, value: FakeResizeObserver });
    try {
      const stage = createManualStage({ dpr: 2 });
      const { container } = renderPlayer(stage.deps);
      const canvas = canvasEl(container)!;
      expect([canvas.width, canvas.height]).toEqual([956, 538]);
    } finally {
      if (had) Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, writable: true, value: original });
      else delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    }
  });

  it('replays the entrance once when paused, then stops requesting frames', () => {
    const stage = createManualStage();
    const { update } = renderPlayer(stage.deps);
    expect(runFrames(stage)).toBeGreaterThan(1);
    expect(stage.pendingCount()).toBe(0);
    update({ index: 1 });
    expect(stage.pendingCount()).toBe(1);
    const frames = runFrames(stage);
    expect(frames).toBeGreaterThan(1);
    expect(frames * 16).toBeLessThan(scenes[1].durationMs);
    expect(stage.pendingCount()).toBe(0);
  });

  it('stops requesting frames after a pause', () => {
    const stage = createManualStage();
    const { update } = renderPlayer(stage.deps, { playing: true, remainingMs: 2500 });
    act(() => stage.advanceTo(100));
    act(() => stage.advanceTo(116));
    expect(stage.pendingCount()).toBe(1);
    update({ playing: false, remainingMs: 2384 });
    runFrames(stage, 32);
    expect(stage.pendingCount()).toBe(0);
  });

  it('does not re-render React while frames run', () => {
    const stage = createManualStage();
    let renders = 0;
    renderPlayer(stage.deps, { playing: true, remainingMs: 2500 }, () => {
      renders += 1;
    });
    const before = renders;
    const frames = runFrames(stage);
    expect(frames).toBeGreaterThan(100);
    expect(renders).toBe(before);
  });

  it('repaints in reduced mode on the next frame after the preference changes', () => {
    const stage = createManualStage({ reduced: false });
    const { container } = renderPlayer(stage.deps, { index: 1 });
    runFrames(stage);
    stage.rec.reset();
    act(() => stage.setReduced(true));
    runFrames(stage);
    const painted = framesOf(stage.rec.calls);
    expect(painted.length).toBeGreaterThan(0);

    const scene = scenes[1];
    const variant = detectVariant(scene);
    const layout = layoutScene(scene, variant, '16:9', fallbackMeasure);
    const plan = buildMotionPlan(layout, variant, scene.index, scene.durationMs, false);
    const painter = createScenePainter({ createTile: stage.deps.createTile });
    const expected = createRecordingContext();
    const scale = canvasEl(container)!.width / layout.width;
    const src = { layout, plan, template: scene.template };
    painter.paint(expected.ctx, src, plan.settleMs, 'reduced', scale);
    expected.reset();
    painter.paint(expected.ctx, src, plan.settleMs, 'reduced', scale);
    expect(painted[painted.length - 1]).toEqual(framesOf(expected.calls)[0]);
  });
});

// scenebeat-presenter-mode criteria 3.6, 8.3 (and the StageHandle of 5.2).
describe('StageCanvas suspended and handleRef', () => {
  const scene = scenes[0];
  const variant = detectVariant(scene);
  const layout = layoutScene(scene, variant, '16:9', fallbackMeasure);
  const plan = buildMotionPlan(layout, variant, scene.index, scene.durationMs, true);
  const source = { layout, plan, template: scene.template };
  const size = { width: SCREEN_WIDTH, height: (SCREEN_WIDTH * 9) / 16 };

  function renderStage(deps: StageDeps, overrides: Partial<StageCanvasProps> = {}) {
    const props: StageCanvasProps = {
      scene,
      layout,
      source,
      sceneId: 'scene-0',
      playback: { playing: true, remainingMs: scene.durationMs },
      reducedMotion: false,
      size,
      deps,
      ...overrides,
    };
    const utils = render(<StageCanvas {...props} />);
    return { ...utils, update: (next: Partial<StageCanvasProps>) => utils.rerender(<StageCanvas {...props} {...next} />) };
  }

  function settledFrame(stage: ManualStage, canvas: HTMLCanvasElement) {
    const painter = createScenePainter({ createTile: stage.deps.createTile });
    const expected = createRecordingContext();
    const scale = canvas.width / layout.width;
    painter.paint(expected.ctx, source, plan.settleMs, 'full', scale);
    expected.reset();
    painter.paint(expected.ctx, source, plan.settleMs, 'full', scale);
    return framesOf(expected.calls)[0];
  }

  it('requests no frames and paints nothing while suspended, then paints the Settled_Frame once', () => {
    const stage = createManualStage();
    const { container, update } = renderStage(stage.deps);
    act(() => stage.advanceTo(100));
    expect(stage.pendingCount()).toBe(1);

    update({ suspended: true });
    expect(stage.pendingCount()).toBe(0);
    stage.rec.reset();
    update({ suspended: true, playback: { playing: false, remainingMs: scene.durationMs - 300 } });
    update({ suspended: true, playback: { playing: true, remainingMs: scene.durationMs - 300 } });
    act(() => stage.advanceTo(400));
    expect(stage.pendingCount()).toBe(0);
    expect(stage.rec.calls).toHaveLength(0);

    update({ suspended: false, playback: { playing: false, remainingMs: scene.durationMs - 300 } });
    const painted = framesOf(stage.rec.calls);
    expect(painted).toHaveLength(1);
    expect(painted[0]).toEqual(settledFrame(stage, canvasEl(container)!));
    expect(stage.pendingCount()).toBe(0);
  });

  it('exposes the controller elapsed time through handleRef, and null after unmount', () => {
    const stage = createManualStage();
    const handleRef = createRef<StageHandle>() as MutableRefObject<StageHandle | null>;
    const { unmount } = renderStage(stage.deps, { handleRef });
    expect(handleRef.current?.elapsed()).toBe(0);
    act(() => stage.advanceTo(100));
    expect(handleRef.current?.elapsed()).toBe(100);
    act(() => stage.advanceTo(116));
    expect(handleRef.current?.elapsed()).toBe(116);
    unmount();
    expect(handleRef.current).toBeNull();
  });

  it('leaves handleRef null without a 2D context', () => {
    const stage = createManualStage({ supports2d: false });
    const handleRef = createRef<StageHandle>() as MutableRefObject<StageHandle | null>;
    const { container } = renderStage(stage.deps, { handleRef });
    expect(canvasEl(container)).toBeNull();
    expect(handleRef.current).toBeNull();
  });
});
