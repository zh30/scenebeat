// Component tests for the Presentation_Surface (scenebeat-presenter-mode
// Requirements 2.3 to 2.6, 3.3 to 3.5, 4.7, 7.1 to 7.9, 11.3 to 11.7), with
// fake PresenterDeps (tests/manualPresenter.ts) and fake StageDeps
// (tests/manualStage.ts).
import { createRef, useState, type MutableRefObject } from 'react';
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PresentationSurface } from '../src/components/PresentationSurface';
import type { StageHandle } from '../src/components/StageCanvas';
import { TEMPLATE_LABELS } from '../src/components/templateLabels';
import type { AspectRatioId } from '../src/core/aspectRatio';
import type { NavigationCommand } from '../src/core/presenterKeys';
import type { AdvanceMode } from '../src/core/presenterState';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import type { Scene, Storyboard } from '../src/core/types';
import { fallbackMeasure } from '../src/video/measure';
import { createScenePainter } from '../src/video/scenePainter';
import type { StageDeps } from '../src/video/stageDeps';
import { createManualPresenter, type ManualPresenter } from './manualPresenter';
import { createManualStage, type ManualStage } from './manualStage';
import { createRecordingContext, framesOf } from './recordingContext';

const scenes: Scene[] = [
  { index: 0, text: 'Revenue grew 45% last year.', template: 'big-number', durationMs: 2500, data: { value: '45%' } },
  { index: 1, text: '她说：「别放弃。」', template: 'quote', durationMs: 2600, data: { quote: '别放弃。' } },
  { index: 2, text: 'Then we launched the beta.', template: 'timeline', durationMs: 2250, data: { label: 'Then' } },
];
const storyboard: Storyboard = { version: '1.0', createdAt: '2026-01-01T00:00:00.000Z', sceneCount: scenes.length, scenes };

interface HarnessOptions {
  index?: number;
  ratio?: AspectRatioId;
  mode?: AdvanceMode;
  surface?: 'fullscreen' | 'overlay';
  stage?: ManualStage;
  presenter?: ManualPresenter;
}

/** Renders the surface; Previous, Next, First, and Last move the index as usePresenter would. */
function renderSurface(opts: HarnessOptions = {}) {
  const stage = opts.stage ?? createManualStage();
  const presenter = opts.presenter ?? createManualPresenter();
  const surfaceRef = createRef<HTMLDivElement>();
  const stageHandleRef = createRef<StageHandle>() as MutableRefObject<StageHandle | null>;
  const commands: NavigationCommand[] = [];
  const autoAdvance: boolean[] = [];
  const total = storyboard.scenes.length;

  function Harness({ deps }: { deps: StageDeps }) {
    const [index, setIndex] = useState(opts.index ?? 0);
    const onCommand = (c: NavigationCommand) => {
      commands.push(c);
      if (c === 'next') setIndex((i) => Math.min(i + 1, total - 1));
      if (c === 'previous') setIndex((i) => Math.max(i - 1, 0));
      if (c === 'first') setIndex(0);
      if (c === 'last') setIndex(total - 1);
    };
    return (
      <PresentationSurface
        storyboard={storyboard}
        index={index}
        playing={false}
        remainingMs={storyboard.scenes[index].durationMs}
        ratio={opts.ratio ?? '16:9'}
        measure={fallbackMeasure}
        stage={deps}
        presenter={presenter.deps}
        state={{ phase: 'open', surface: opts.surface ?? 'overlay', mode: opts.mode ?? 'manual', index, total }}
        surfaceRef={surfaceRef}
        stageHandleRef={stageHandleRef}
        onCommand={onCommand}
        onAutoAdvance={(on) => autoAdvance.push(on)}
      />
    );
  }

  const utils = render(<Harness deps={stage.deps} />);
  const surface = () => surfaceRef.current as HTMLDivElement;
  const stageEl = () => surface().querySelector('.sb-present__stage') as HTMLDivElement;
  const canvas = () => surface().querySelector('canvas');
  const controls = () => surface().querySelector('.sb-present__controls') as HTMLDivElement;
  const state = () => surface().dataset.controls;
  const advance = (ms: number) => act(() => presenter.advance(ms));
  return { ...utils, stage, presenter, commands, autoAdvance, surface, stageEl, canvas, controls, state, advance };
}

const rectOf = (el: HTMLElement) => ({
  left: el.style.left,
  top: el.style.top,
  width: el.style.width,
  height: el.style.height,
});

function expectedFrame(stage: ManualStage, scene: Scene, elapsed: number, mode: 'full' | 'reduced', scale: number) {
  const variant = detectVariant(scene);
  const layout = layoutScene(scene, variant, '16:9', fallbackMeasure);
  const plan = buildMotionPlan(layout, variant, scene.index, scene.durationMs, scene.index === scenes.length - 1);
  const painter = createScenePainter({ createTile: stage.deps.createTile });
  const rec = createRecordingContext();
  const src = { layout, plan, template: scene.template };
  // The first paint creates the grain tile; compare the steady-state frame.
  painter.paint(rec.ctx, src, elapsed, mode, scale);
  rec.reset();
  painter.paint(rec.ctx, src, elapsed, mode, scale);
  return normalize(framesOf(rec.calls)[0]);
}

/** Gradient and pattern ids count per recording context; drop them before comparing frames. */
const normalize = (frame: readonly string[]) => frame.map((c) => c.replace(/(Gradient|pattern)#\d+/g, '$1#'));

describe('PresentationSurface fit and resize (2.3 to 2.6, 3.3)', () => {
  it('places the stage at the Presentation_Fit of the fake screen, with only the stage and controls inside', () => {
    const { surface, stageEl } = renderSurface({ presenter: createManualPresenter({ screen: { width: 1024, height: 768 } }) });
    expect(rectOf(stageEl())).toEqual({ left: '0px', top: '96px', width: '1024px', height: '576px' });
    const children = Array.from(surface().children).map((c) => c.className);
    expect(children).toEqual(['sb-present__stage', 'sb-present__controls']);
    expect(surface().getAttribute('role')).toBe('dialog');
    expect(surface().getAttribute('aria-modal')).toBe('true');
    expect(surface().getAttribute('aria-label')).toBe('Presentation');
  });

  it('letterboxes a portrait ratio left and right', () => {
    const { stageEl } = renderSurface({ ratio: '9:16', presenter: createManualPresenter({ screen: { width: 1024, height: 768 } }) });
    expect(rectOf(stageEl())).toEqual({ left: '296px', top: '0px', width: '432px', height: '768px' });
  });

  it('refits and repaints synchronously when the screen size changes', () => {
    const stage = createManualStage();
    const { presenter, stageEl, canvas } = renderSurface({ stage });
    expect([canvas()!.width, canvas()!.height]).toEqual([1024, 576]);
    stage.rec.reset();
    act(() => {
      presenter.resize({ width: 1920, height: 1200 });
      // Inside act nothing else has flushed yet: the refit and repaint are synchronous.
      expect(rectOf(stageEl())).toEqual({ left: '0px', top: '60px', width: '1920px', height: '1080px' });
      expect([canvas()!.width, canvas()!.height]).toEqual([1920, 1080]);
      expect(framesOf(stage.rec.calls).length).toBeGreaterThan(0);
    });
    const last = framesOf(stage.rec.calls).at(-1)!;
    expect(last[0]).toBe('setTransform(1,0,0,1,0,0)');
  });

  it('sizes the backing store to css × dpr, capped at 2 with dpr 3', () => {
    const { canvas } = renderSurface({ stage: createManualStage({ dpr: 3 }) });
    expect([canvas()!.width, canvas()!.height]).toEqual([2048, 1152]);
  });
});

describe('PresentationSurface controls visibility (7.1 to 7.9, 11.4)', () => {
  it('shows the controls on open and hides them after 2000 ms without pointer activity', () => {
    const { state, advance } = renderSurface();
    expect(state()).toBe('shown');
    advance(1999);
    expect(state()).toBe('shown');
    advance(1);
    expect(state()).toBe('hidden');
  });

  it('shows the controls again on a pointer move and restarts the delay', () => {
    const { state, advance, surface } = renderSurface();
    advance(2000);
    expect(state()).toBe('hidden');
    fireEvent.pointerMove(surface());
    expect(state()).toBe('shown');
    advance(1999);
    expect(state()).toBe('shown');
    advance(1);
    expect(state()).toBe('hidden');
  });

  it('shows the controls on Tab and restarts the delay', () => {
    const { state, advance, presenter, surface } = renderSurface();
    advance(2000);
    act(() => {
      presenter.press('Tab', { target: surface() });
    });
    expect(state()).toBe('shown');
    advance(1999);
    expect(state()).toBe('shown');
    advance(1);
    expect(state()).toBe('hidden');
  });

  it('keeps the controls shown while keyboard focus is inside them', () => {
    const { state, advance, presenter, surface } = renderSurface();
    act(() => {
      presenter.press('Tab', { target: surface() });
    });
    fireEvent.keyDown(surface(), { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Previous scene' }));
    advance(10_000);
    expect(state()).toBe('shown');
  });

  it('keeps the controls shown while the pointer is over them', () => {
    const { state, advance, controls, surface } = renderSurface();
    fireEvent.pointerEnter(controls());
    advance(10_000);
    expect(state()).toBe('shown');
    // Leaving the bar is a pointer move, which restarts the delay.
    fireEvent.pointerLeave(controls());
    fireEvent.pointerMove(surface());
    advance(1999);
    expect(state()).toBe('shown');
    advance(1);
    expect(state()).toBe('hidden');
  });

  it('keeps the controls hidden on a PageDown Navigation_Command', () => {
    const { state, advance, presenter, surface, commands } = renderSurface();
    advance(2000);
    let event: ReturnType<ManualPresenter['press']> | undefined;
    act(() => {
      event = presenter.press('PageDown', { target: surface() });
    });
    expect(commands).toEqual(['next']);
    expect(event!.defaultPrevented).toBe(true);
    expect(state()).toBe('hidden');
    expect(screen.getByText('2 / 3')).toBeTruthy();
  });

  it('shows the controls on a click on the stage without changing the Scene', () => {
    const { state, advance, stageEl, commands } = renderSurface();
    advance(2000);
    fireEvent.pointerDown(stageEl());
    fireEvent.click(stageEl());
    expect(state()).toBe('shown');
    expect(commands).toEqual([]);
    expect(screen.getByText('1 / 3')).toBeTruthy();
  });

  it('marks hidden controls with data-controls="hidden" and keeps the position label in the tree', () => {
    const { surface, controls, advance } = renderSurface();
    advance(2000);
    expect(surface().getAttribute('data-controls')).toBe('hidden');
    expect(controls().dataset.shown).toBe('false');
    const label = screen.getByText('1 / 3');
    expect(label.closest('[aria-hidden="true"]')).toBeNull();
    expect(label.closest('[hidden]')).toBeNull();
  });

  it('moves focus to the surface when the controls hide while a pointer-focused button has focus', () => {
    const { surface, advance } = renderSurface();
    const next = screen.getByRole('button', { name: 'Next scene' });
    fireEvent.pointerDown(next);
    act(() => next.focus());
    expect(document.activeElement).toBe(next);
    advance(2000);
    expect(document.activeElement).toBe(surface());
  });
});

describe('PresentationSurface Tab focus wrap (11.3)', () => {
  it('wraps Tab and Shift+Tab within the controls and the surface', () => {
    const { surface } = renderSurface();
    expect(document.activeElement).toBe(surface());
    const first = screen.getByRole('button', { name: 'Previous scene' });
    const last = screen.getByRole('button', { name: 'Exit presentation' });

    fireEvent.keyDown(surface(), { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    act(() => last.focus());
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    act(() => surface().focus());
    fireEvent.keyDown(surface(), { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});

describe('PresentationSurface accessibility (11.5 to 11.7, 4.7)', () => {
  it('hides the canvas and keeps the full text alternative outside the live region', () => {
    const { canvas } = renderSurface({ index: 1 });
    expect(canvas()?.getAttribute('aria-hidden')).toBe('true');
    const alt = screen.getByTestId('scene-text-alt');
    expect(alt.textContent).toBe(`${TEMPLATE_LABELS.quote}: ${scenes[1].text}`);
    expect(alt.closest('[aria-live]')).toBeNull();
  });

  it('announces the position through a polite live region', () => {
    const { presenter, surface } = renderSurface();
    const label = screen.getByText('1 / 3');
    expect(label.getAttribute('aria-live')).toBe('polite');
    act(() => {
      presenter.press('ArrowRight', { target: surface() });
    });
    expect(label.textContent).toBe('2 / 3');
    expect(screen.getByTestId('scene-text-alt').textContent).toBe(`${TEMPLATE_LABELS.quote}: ${scenes[1].text}`);
  });

  it('names every control button', () => {
    renderSurface();
    for (const name of ['Previous scene', 'Next scene', 'Auto-advance', 'Exit presentation']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Auto-advance' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('marks Previous aria-disabled on the first Scene and ignores its click', () => {
    const { commands, stage } = renderSurface({ index: 0 });
    const prev = screen.getByRole('button', { name: 'Previous scene' });
    const next = screen.getByRole('button', { name: 'Next scene' });
    expect(prev.getAttribute('aria-disabled')).toBe('true');
    expect(prev.hasAttribute('disabled')).toBe(false);
    expect(next.hasAttribute('aria-disabled')).toBe(false);
    const pending = stage.pendingCount();
    fireEvent.click(prev);
    expect(commands).toEqual([]);
    expect(stage.pendingCount()).toBe(pending);
  });

  it('marks Next aria-disabled on the last Scene and ignores its click', () => {
    const { commands } = renderSurface({ index: 2 });
    const prev = screen.getByRole('button', { name: 'Previous scene' });
    const next = screen.getByRole('button', { name: 'Next scene' });
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(prev.hasAttribute('aria-disabled')).toBe(false);
    fireEvent.click(next);
    expect(commands).toEqual([]);
    expect(screen.getByText('3 / 3')).toBeTruthy();
  });
});

describe('PresentationSurface stage (3.4, 3.5)', () => {
  it('shows the Fallback_View scaled to the stage without a 2D context', () => {
    const { canvas, stageEl } = renderSurface({ index: 1, stage: createManualStage({ supports2d: false }) });
    expect(canvas()).toBeNull();
    const view = screen.getByTestId('scene-view');
    expect(view.dataset.template).toBe('quote');
    const scaled = stageEl().querySelector('.sb-stage') as HTMLElement;
    const factor = Number(/^scale\(([\d.]+)\)$/.exec(scaled.style.transform)?.[1]);
    expect(factor).toBeCloseTo(1024 / 1920, 5);
  });

  it('sets data-motion="reduced" and paints in the reduced Motion_Mode', () => {
    const stage = createManualStage({ reduced: true });
    const { surface, canvas } = renderSurface({ stage });
    expect(surface().dataset.motion).toBe('reduced');
    act(() => stage.advanceTo(100));
    const painted = normalize(framesOf(stage.rec.calls).at(-1)!);
    const scale = canvas()!.width / 1920;
    expect(painted).toEqual(expectedFrame(stage, scenes[0], 100, 'reduced', scale));
    expect(painted).not.toEqual(expectedFrame(stage, scenes[0], 100, 'full', scale));
  });

  it('follows a change of the reduced-motion preference', () => {
    const stage = createManualStage({ reduced: false });
    const { surface } = renderSurface({ stage });
    expect(surface().dataset.motion).toBe('full');
    act(() => stage.setReduced(true));
    expect(surface().dataset.motion).toBe('reduced');
  });
});
