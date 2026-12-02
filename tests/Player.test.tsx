import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Player, type PlayerProps } from '../src/components/Player';
import { FALLBACK_FADE_MS } from '../src/components/SceneView';
import { TEMPLATE_LABELS } from '../src/components/templateLabels';
import type { Scene, Storyboard } from '../src/core/types';
import { ASPECT_RATIOS, getAspectRatio } from '../src/core/aspectRatio';
import { layoutScene, type SceneLayout } from '../src/core/sceneLayout';
import { detectVariant } from '../src/core/sceneVariant';
import { fitStage } from '../src/core/stageFit';
import { fallbackMeasure } from '../src/video/measure';
import { createManualStage } from './manualStage';

const scenes: Scene[] = [
  { index: 0, text: 'Revenue grew 45% last year.', template: 'big-number', durationMs: 2500, data: { value: '45%' } },
  { index: 1, text: '她说：「别放弃。」', template: 'quote', durationMs: 2600, data: { quote: '别放弃。' } },
  { index: 2, text: 'Then we launched the beta.', template: 'timeline', durationMs: 2250, data: { label: 'Then' } },
  { index: 3, text: 'Growth beats perfection.', template: 'keyword-highlight', durationMs: 2000, data: { keywords: ['Growth', 'perfection'] } },
];

const storyboard: Storyboard = {
  version: '1.0',
  createdAt: '2026-01-01T00:00:00.000Z',
  sceneCount: scenes.length,
  scenes,
};

const emptyStoryboard: Storyboard = { ...storyboard, sceneCount: 0, scenes: [] };

function renderPlayer(overrides: Partial<PlayerProps> = {}) {
  const props: PlayerProps = {
    storyboard,
    index: 0,
    playing: false,
    onPlay: vi.fn(),
    onPause: vi.fn(),
    onPrev: vi.fn(),
    onNext: vi.fn(),
    ...overrides,
  };
  const utils = render(<Player {...props} />);
  return { ...utils, props };
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const sceneView = () => screen.getByTestId('scene-view');

describe('Player template layouts (Req 5.1)', () => {
  it('renders the big-number layout with the highlighted value', () => {
    const { container } = renderPlayer({ index: 0 });
    expect(sceneView().dataset.template).toBe('big-number');
    expect(container.querySelector('.sb-big-number__value')?.textContent).toBe('45%');
    const caption = Array.from(container.querySelectorAll('.sb-scene__caption')).map((c) => c.textContent).join(' ');
    expect(caption).toContain('Revenue grew');
  });

  it('renders the quote layout with the quoted text', () => {
    const { container } = renderPlayer({ index: 1 });
    expect(sceneView().dataset.template).toBe('quote');
    expect(container.querySelector('blockquote.sb-quote__text')?.textContent).toBe('别放弃。');
  });

  it('renders the timeline layout with the label', () => {
    const { container } = renderPlayer({ index: 2 });
    expect(sceneView().dataset.template).toBe('timeline');
    expect(container.querySelector('.sb-timeline__label')?.textContent).toBe('Then');
  });

  it('renders the keyword-highlight layout with marked keywords', () => {
    const { container } = renderPlayer({ index: 3 });
    expect(sceneView().dataset.template).toBe('keyword-highlight');
    const marks = Array.from(container.querySelectorAll('mark.sb-keyword')).map((m) => m.textContent);
    expect(marks).toEqual(['Growth', 'perfection']);
    expect(container.querySelector('.sb-keyword-highlight__text')?.textContent).toBe(scenes[3].text);
  });
});

describe('Player controls (Req 5.5 to 5.8, 5.13)', () => {
  it('calls the matching callbacks when controls are clicked', () => {
    const { props, rerender } = renderPlayer({ index: 1 });
    fireEvent.click(button('Next'));
    fireEvent.click(button('Previous'));
    fireEvent.click(button('Play'));
    expect(props.onNext).toHaveBeenCalledTimes(1);
    expect(props.onPrev).toHaveBeenCalledTimes(1);
    expect(props.onPlay).toHaveBeenCalledTimes(1);

    rerender(<Player {...props} playing />);
    fireEvent.click(button('Pause'));
    expect(props.onPause).toHaveBeenCalledTimes(1);
  });

  it('disables Previous on the first scene and enables Next', () => {
    renderPlayer({ index: 0 });
    expect(button('Previous').disabled).toBe(true);
    expect(button('Next').disabled).toBe(false);
  });

  it('disables Next on the last scene and enables Previous', () => {
    renderPlayer({ index: scenes.length - 1 });
    expect(button('Next').disabled).toBe(true);
    expect(button('Previous').disabled).toBe(false);
  });

  it('enables both Previous and Next on a middle scene', () => {
    renderPlayer({ index: 1 });
    expect(button('Previous').disabled).toBe(false);
    expect(button('Next').disabled).toBe(false);
  });

  it('shows one Play/Pause toggle whose name and action follow the playing state', () => {
    const { props, rerender } = renderPlayer({ playing: false });
    expect(button('Play').disabled).toBe(false);
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    rerender(<Player {...props} playing />);
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(button('Pause').disabled).toBe(false);
    fireEvent.click(button('Pause'));
    expect(props.onPause).toHaveBeenCalledTimes(1);
    expect(props.onPlay).not.toHaveBeenCalled();
  });

  it('shows the current position as "current / total"', () => {
    const { container, props, rerender } = renderPlayer({ index: 0 });
    const label = () => container.querySelector('.sb-player__position')?.textContent;
    expect(label()).toBe('1 / 4');
    rerender(<Player {...props} index={2} />);
    expect(label()).toBe('3 / 4');
  });

  it('displays the scene at the given index after a change', () => {
    const { props, rerender } = renderPlayer({ index: 0 });
    rerender(<Player {...props} index={1} />);
    expect(sceneView().dataset.template).toBe('quote');
  });
});

describe('Player empty state (Req 5.12)', () => {
  it('shows an empty-state message and disables every control', () => {
    const { container, props, rerender } = renderPlayer({ storyboard: emptyStoryboard });
    expect(container.querySelector('.sb-player__empty')?.textContent).toMatch(/\S/);
    expect(screen.queryByTestId('scene-view')).toBeNull();
    for (const name of ['Play', 'Previous', 'Next']) {
      expect(button(name).disabled).toBe(true);
    }
    rerender(<Player {...props} playing />);
    expect(button('Pause').disabled).toBe(true);
  });

  it('keeps Play disabled when empty even if playing is false', () => {
    renderPlayer({ storyboard: emptyStoryboard, playing: false });
    expect(button('Play').disabled).toBe(true);
  });
});

describe('Player Fallback_View motion (scene-visuals Req 17.5, 22.1)', () => {
  it('fades the Fallback_View only, with no motion classes', () => {
    renderPlayer();
    const view = sceneView();
    expect(view.classList.contains('sb-scene--motion')).toBe(false);
    expect(view.classList.contains('sb-scene--reduced-motion')).toBe(false);
    expect(view.style.animationName).toBe('sb-scene-fade');
    expect(view.style.animationDuration).toBe(`${FALLBACK_FADE_MS}ms`);
    expect(FALLBACK_FADE_MS).toBeLessThanOrEqual(200);
  });

  it('replays the fade on scene change by remounting the Fallback_View', () => {
    const { props, rerender } = renderPlayer({ index: 0 });
    const first = sceneView();
    rerender(<Player {...props} index={1} />);
    expect(sceneView()).not.toBe(first);
  });

  it('shows no canvas and no text alternative without a 2D context', () => {
    const { container } = renderPlayer();
    expect(container.querySelector('canvas')).toBeNull();
    expect(screen.queryByTestId('scene-text-alt')).toBeNull();
  });
});

describe('Player aspect ratio stage (Req 8.5)', () => {
  const screenEl = (container: HTMLElement) => container.querySelector('.sb-player__screen') as HTMLElement;
  const stageEl = (container: HTMLElement) => container.querySelector('.sb-stage') as HTMLElement;

  it('defaults to 16:9 when no ratio is given', () => {
    const { container } = renderPlayer();
    const el = screenEl(container);
    expect(el.dataset.ratio).toBe('16:9');
    expect(el.style.getPropertyValue('--sb-ratio-w')).toBe('16');
    expect(el.style.getPropertyValue('--sb-ratio-h')).toBe('9');
  });

  it.each(ASPECT_RATIOS.map((r) => [r.id, r] as const))(
    'sets data-ratio, ratio custom properties, and the Fallback_View frame size for %s',
    (id, spec) => {
      const { container } = renderPlayer({ ratio: id });
      const el = screenEl(container);
      const [w, h] = id.split(':');
      expect(el.dataset.ratio).toBe(id);
      expect(el.style.getPropertyValue('--sb-ratio-w')).toBe(w);
      expect(el.style.getPropertyValue('--sb-ratio-h')).toBe(h);
      const stage = stageEl(container);
      expect(stage.style.width).toBe(`${spec.width}px`);
      expect(stage.style.height).toBe(`${spec.height}px`);
      expect(stage.style.transformOrigin).toMatch(/^0(px)? 0(px)?$/);
    },
  );

  it('scales the Fallback_View from frame px to the Stage_Frame width', () => {
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 540 });
    try {
      const { container } = renderPlayer({ ratio: '9:16' });
      expect(stageEl(container).style.transform).toBe(`scale(${540 / 1080})`);
    } finally {
      if (desc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', desc);
    }
  });
});

describe('Player stage fit (Req 7.4, 7.5)', () => {
  const screenEl = (container: HTMLElement) => container.querySelector('.sb-player__screen') as HTMLElement;
  const hadResizeObserver = 'ResizeObserver' in globalThis;
  const originalResizeObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;

  /**
   * Installs a fake ResizeObserver that reports `region` for `.sb-player__stage-region`
   * and 400x225 for any other element (the screen), once, when observe is called.
   */
  function installResizeObserver(region: { width: number; height: number }) {
    class FakeResizeObserver {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        const size = target.classList.contains('sb-player__stage-region') ? region : { width: 400, height: 225 };
        const entry = { target, contentRect: { ...size, x: 0, y: 0, top: 0, left: 0, right: size.width, bottom: size.height } };
        this.callback([entry as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, writable: true, value: FakeResizeObserver });
  }

  afterEach(() => {
    if (hadResizeObserver) {
      Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, writable: true, value: originalResizeObserver });
    } else {
      delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    }
  });

  /** Inline px value; jsdom serializes lengths to about six significant digits. */
  const px = (value: string) => {
    expect(value).toMatch(/^\d+(\.\d+)?px$/);
    return parseFloat(value);
  };

  it('sizes the screen with fitStage for the measured region and follows ratio changes', () => {
    installResizeObserver({ width: 600, height: 300 });
    const { container, props, rerender } = renderPlayer({ ratio: '16:9' });
    const wide = fitStage({ width: 600, height: 300 }, '16:9');
    expect(px(screenEl(container).style.width)).toBeCloseTo(wide.width, 3);
    expect(px(screenEl(container).style.height)).toBeCloseTo(wide.height, 3);

    rerender(<Player {...props} ratio="9:16" />);
    const tall = fitStage({ width: 600, height: 300 }, '9:16');
    expect(tall.width).not.toBeCloseTo(wide.width, 3);
    expect(px(screenEl(container).style.width)).toBeCloseTo(tall.width, 3);
    expect(px(screenEl(container).style.height)).toBeCloseTo(tall.height, 3);
  });

  it('sets --sb-stage-lift to the region height minus the fitted height (compact-layout 13.3, 13.4)', () => {
    const region = { width: 300, height: 400 };
    installResizeObserver(region);
    const { container, props, rerender } = renderPlayer({ ratio: '16:9' });
    const player = () => container.querySelector('.sb-player') as HTMLElement;
    const wide = fitStage(region, '16:9');
    expect(wide.height).toBeLessThan(region.height);
    expect(px(player().style.getPropertyValue('--sb-stage-lift'))).toBeCloseTo(region.height - wide.height, 3);

    rerender(<Player {...props} ratio="1:1" />);
    const square = fitStage(region, '1:1');
    expect(px(player().style.getPropertyValue('--sb-stage-lift'))).toBeCloseTo(region.height - square.height, 3);
  });

  it('sets --sb-stage-lift to 0px without a ResizeObserver (compact-layout 13.4)', () => {
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    const { container } = renderPlayer();
    expect((container.querySelector('.sb-player') as HTMLElement).style.getPropertyValue('--sb-stage-lift')).toBe('0px');
  });

  it('leaves the inline size absent without a measurement', () => {
    const { container, unmount } = renderPlayer();
    expect(screenEl(container).style.width).toBe('');
    expect(screenEl(container).style.height).toBe('');
    unmount();

    installResizeObserver({ width: 0, height: 0 });
    const zero = renderPlayer();
    expect(screenEl(zero.container).style.width).toBe('');
    expect(screenEl(zero.container).style.height).toBe('');
  });
});

describe('Player Fallback_View matches the Canvas_Layout (scene-visuals Req 17.5, 21.6)', () => {
  /** Visible text of the Fallback_View, without the aria-hidden decorations. */
  function visibleText(view: HTMLElement): string {
    const clone = view.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    return clone.textContent ?? '';
  }

  /** The same text read from the layout: every text line and value in element order. */
  function layoutText(layout: SceneLayout): string {
    let out = '';
    for (const el of layout.elements) {
      if (el.type === 'value') out += el.prefix.text + el.numberPart + el.suffix.text;
      else if (el.type === 'text' && el.role !== 'mark' && el.role !== 'qmark') out += el.lines.map((l) => l.text).join('');
    }
    return out;
  }

  it.each(ASPECT_RATIOS.flatMap((r) => scenes.map((s) => [r.id, s.index] as const)))(
    'renders the fallbackMeasure layout text at %s for scene %i',
    (ratio, index) => {
      renderPlayer({ ratio, index });
      const layout = layoutScene(scenes[index], detectVariant(scenes[index]), ratio, fallbackMeasure);
      expect(sceneView().dataset.scale).toBe(String(layout.scale));
      expect(visibleText(sceneView())).toBe(layoutText(layout));
      expect(layout.width).toBe(getAspectRatio(ratio).width);
    },
  );

  it('marks a scene that does not fit as truncated with an ellipsis', () => {
    const text = '增长'.repeat(1000);
    const long: Scene = { index: 0, text, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['增长'] } };
    renderPlayer({ storyboard: { ...storyboard, sceneCount: 1, scenes: [long] }, ratio: '9:16' });
    expect(sceneView().dataset.truncated).toBe('true');
    expect(visibleText(sceneView()).trimEnd().endsWith('…')).toBe(true);
  });

  it('lays out with the measure prop, the measurer App also gives the video renderer', () => {
    const measure = vi.fn(fallbackMeasure);
    renderPlayer({ measure });
    expect(measure).toHaveBeenCalled();
  });
});

describe('Player canvas stage (scene-visuals Req 16.5, 17, 20)', () => {
  it('paints on an aria-hidden canvas with a text alternative outside any live region', () => {
    const stage = createManualStage();
    const long = '增长'.repeat(1000);
    const scene: Scene = { index: 0, text: long, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['增长'] } };
    const { container } = renderPlayer({ stage: stage.deps, storyboard: { ...storyboard, sceneCount: 1, scenes: [scene] } });
    const canvas = container.querySelector('canvas.sb-stage-canvas');
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByTestId('scene-view')).toBeNull();
    const alt = screen.getByTestId('scene-text-alt');
    expect(alt.textContent).toBe(`${TEMPLATE_LABELS['keyword-highlight']}: ${long}`);
    expect(alt.closest('[aria-live]')).toBeNull();
    expect(stage.rec.calls.length).toBeGreaterThan(0);
  });

  it('keeps the controls working with the canvas stage', () => {
    const stage = createManualStage();
    const { props } = renderPlayer({ stage: stage.deps, index: 1 });
    fireEvent.click(button('Next'));
    expect(props.onNext).toHaveBeenCalledTimes(1);
  });
});

describe('Player disabled prop (Req 15.3)', () => {
  it('disables Play, Previous, and Next on a middle scene', () => {
    const { props, rerender } = renderPlayer({ index: 1, disabled: true });
    for (const name of ['Play', 'Previous', 'Next']) {
      expect(button(name).disabled).toBe(true);
    }
    rerender(<Player {...props} playing />);
    expect(button('Pause').disabled).toBe(true);
  });

  it('keeps the controls enabled by default', () => {
    renderPlayer({ index: 1 });
    expect(button('Play').disabled).toBe(false);
  });
});

describe('Player Present_Button (presenter-mode Req 1.1, 1.2, 1.3, 11.1)', () => {
  const present = () => screen.getByRole('button', { name: 'Present full screen' }) as HTMLButtonElement;

  it('shows the visible text "Present" with the accessible name "Present full screen"', () => {
    renderPlayer({ onPresent: vi.fn() });
    const btn = present();
    expect(btn.textContent).toBe('Present');
    expect(btn.querySelector('svg')).not.toBeNull();
    expect(btn.disabled).toBe(false);
  });

  it('has the tooltip "Present" and keeps the name "Present full screen" (compact-layout 14.4)', () => {
    renderPlayer({ onPresent: vi.fn() });
    const btn = present();
    expect(btn.getAttribute('title')).toBe('Present');
    expect(btn.getAttribute('aria-label')).toBe('Present full screen');
    expect(btn.textContent).toBe('Present');
  });

  it('sits in the playback controls after the position label', () => {
    const { container } = renderPlayer({ onPresent: vi.fn() });
    const controls = screen.getByRole('group', { name: 'Playback controls' });
    const btn = present();
    const label = container.querySelector('.sb-player__position') as HTMLElement;
    expect(controls.contains(btn)).toBe(true);
    expect(label.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is reached with Tab after Next and activated with Enter and Space', async () => {
    const user = userEvent.setup();
    const onPresent = vi.fn();
    renderPlayer({ index: 1, onPresent });
    button('Next').focus();
    await user.tab();
    expect(document.activeElement).toBe(present());
    await user.keyboard('{Enter}');
    expect(onPresent).toHaveBeenCalledTimes(1);
    await user.keyboard(' ');
    expect(onPresent).toHaveBeenCalledTimes(2);
  });

  it('forwards presentButtonRef to the button', () => {
    const ref = { current: null as HTMLButtonElement | null };
    renderPlayer({ onPresent: vi.fn(), presentButtonRef: ref });
    expect(ref.current).toBe(present());
  });

  it('is disabled when the Storyboard has no Scenes', () => {
    renderPlayer({ storyboard: emptyStoryboard, onPresent: vi.fn() });
    expect(present().disabled).toBe(true);
  });

  it('is disabled with the disabled prop (Render_Job in progress)', () => {
    const onPresent = vi.fn();
    renderPlayer({ index: 1, disabled: true, onPresent });
    expect(present().disabled).toBe(true);
    fireEvent.click(present());
    expect(onPresent).not.toHaveBeenCalled();
  });

  it('renders no Present_Button without onPresent', () => {
    renderPlayer();
    expect(screen.queryByRole('button', { name: 'Present full screen' })).toBeNull();
    expect(screen.queryByText('Present')).toBeNull();
  });
});
