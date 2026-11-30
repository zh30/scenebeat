// Presenter parity (scenebeat-presenter-mode Requirements 3.1, 3.2, 13.3): the
// Player stage and the Presentation_Stage paint equal draw calls for the same
// (Scene, elapsedMs) pair, apart from the backing-store scale.
import { createRef, type MutableRefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { Player } from '../src/components/Player';
import { PresentationSurface } from '../src/components/PresentationSurface';
import type { StageHandle } from '../src/components/StageCanvas';
import type { AspectRatioId } from '../src/core/aspectRatio';
import { buildStoryboard } from '../src/core/buildStoryboard';
import { settleTime } from '../src/core/sceneMotion';
import { fallbackMeasure } from '../src/video/measure';
import { createManualPresenter } from './manualPresenter';
import { createManualStage, type ManualStage } from './manualStage';
import { framesOf, withoutScale } from './recordingContext';

const TRANSCRIPT = 'Revenue grew 45% last year.\n她说：「别放弃。」\nThen we launched the beta.';
const storyboard = buildStoryboard(TRANSCRIPT, new Date(0));
const RATIOS: AspectRatioId[] = ['16:9', '9:16'];

/** Gradient and pattern ids count per context; the grain pattern is created once per painter. */
const normalize = (frame: readonly string[]): string[] =>
  withoutScale(frame)
    .filter((c) => !c.startsWith('createPattern('))
    .map((c) => c.replace(/(Gradient|pattern)#\d+/g, '$1#'));

let widthDesc: PropertyDescriptor | undefined;
beforeEach(() => {
  widthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 480 });
});
afterEach(() => {
  cleanup();
  if (widthDesc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDesc);
});

/** The last frame painted after advancing the stage clock to each elapsed time. */
function framesAt(stage: ManualStage, elapsed: readonly number[]): string[][] {
  return elapsed.map((e) => {
    stage.rec.reset();
    act(() => stage.advanceTo(e));
    const frames = framesOf(stage.rec.calls);
    expect(frames.length, `a frame at ${e} ms`).toBeGreaterThan(0);
    return normalize(frames[frames.length - 1]);
  });
}

function playerFrames(index: number, ratio: AspectRatioId, elapsed: readonly number[]): string[][] {
  const stage = createManualStage({ reduced: false });
  const scene = storyboard.scenes[index];
  render(
    <Player
      storyboard={storyboard}
      index={index}
      playing
      remainingMs={scene.durationMs}
      ratio={ratio}
      measure={fallbackMeasure}
      stage={stage.deps}
      onPlay={() => {}}
      onPause={() => {}}
      onPrev={() => {}}
      onNext={() => {}}
    />,
  );
  const out = framesAt(stage, elapsed);
  cleanup();
  return out;
}

function presentationFrames(index: number, ratio: AspectRatioId, elapsed: readonly number[]): string[][] {
  const stage = createManualStage({ reduced: false });
  const presenter = createManualPresenter({ fullscreen: false, wakeLock: false, screen: { width: 1280, height: 800 } });
  const scene = storyboard.scenes[index];
  const stageHandleRef: MutableRefObject<StageHandle | null> = { current: null };
  render(
    <PresentationSurface
      storyboard={storyboard}
      index={index}
      playing={false}
      remainingMs={scene.durationMs}
      ratio={ratio}
      measure={fallbackMeasure}
      stage={stage.deps}
      presenter={presenter.deps}
      state={{ phase: 'open', surface: 'overlay', mode: 'manual', index, total: storyboard.scenes.length }}
      surfaceRef={createRef<HTMLDivElement>()}
      stageHandleRef={stageHandleRef}
      onCommand={() => {}}
      onAutoAdvance={() => {}}
    />,
  );
  expect(stageHandleRef.current, 'the Presentation_Stage uses a canvas controller').not.toBeNull();
  const out = framesAt(stage, elapsed);
  cleanup();
  return out;
}

describe('Player and Presentation_Stage parity', () => {
  for (const ratio of RATIOS) {
    it(`paints equal frames at 0 ms, settle / 2, and settle in ${ratio}`, () => {
      expect(storyboard.scenes[0].template).toBe('big-number');
      for (const index of [0, 1]) {
        const settle = settleTime(storyboard.scenes[index].durationMs);
        const times = [0, settle / 2, settle];
        const player = playerFrames(index, ratio, times);
        const presented = presentationFrames(index, ratio, times);
        times.forEach((t, j) => {
          expect(presented[j], `scene ${index} at ${t} ms`).toEqual(player[j]);
        });
        // The frames move with time, so the comparison is not trivially equal.
        expect(player[0]).not.toEqual(player[2]);
      }
    });
  }
});
