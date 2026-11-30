import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Player, type PlayerProps } from '../src/components/Player';
import { REDUCED_MOTION_TRANSITION_MS, TRANSITION_MS } from '../src/components/SceneView';
import type { Scene, Storyboard } from '../src/core/types';
import { ASPECT_RATIOS } from '../src/core/aspectRatio';
import { layoutScene } from '../src/core/sceneLayout';
import { fitStage } from '../src/core/stageFit';
import { fallbackMeasure } from '../src/video/measure';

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

/** Installs a matchMedia stub reporting the given reduced-motion preference. */
function mockMatchMedia(reduce: boolean) {
  const impl = vi.fn((query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: impl });
  return impl;
}

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
});

describe('Player template layouts (Req 5.1)', () => {
  it('renders the big-number layout with the highlighted value', () => {
    const { container } = renderPlayer({ index: 0 });
    expect(sceneView().dataset.template).toBe('big-number');
    expect(container.querySelector('.sb-big-number__value')?.textContent).toBe('45%');
    expect(screen.getByText(scenes[0].text)).toBeTruthy();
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

describe('Player transitions (Req 5.10, 5.11)', () => {
  const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
  const keyframes = (name: string) => {
    const match = css.match(new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`));
    return match?.[1] ?? '';
  };

  it('uses a motion transition between 300 and 600 ms with no reduced-motion preference', () => {
    mockMatchMedia(false);
    renderPlayer();
    const view = sceneView();
    const ms = Number(view.dataset.transitionMs);
    expect(ms).toBe(TRANSITION_MS);
    expect(ms).toBeGreaterThanOrEqual(300);
    expect(ms).toBeLessThanOrEqual(600);
    expect(view.style.animationDuration).toBe(`${ms}ms`);
    expect(view.classList.contains('sb-scene--motion')).toBe(true);
    expect(view.classList.contains('sb-scene--reduced-motion')).toBe(false);
  });

  it('treats missing matchMedia as no preference', () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: undefined });
    renderPlayer();
    expect(sceneView().classList.contains('sb-scene--motion')).toBe(true);
    expect(Number(sceneView().dataset.transitionMs)).toBe(TRANSITION_MS);
  });

  it('switches to an opacity-only fade of 200 ms or less when the OS reports reduced motion', () => {
    const mm = mockMatchMedia(true);
    renderPlayer();
    expect(mm).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    const view = sceneView();
    const ms = Number(view.dataset.transitionMs);
    expect(ms).toBe(REDUCED_MOTION_TRANSITION_MS);
    expect(ms).toBeLessThanOrEqual(200);
    expect(view.style.animationDuration).toBe(`${ms}ms`);
    expect(view.classList.contains('sb-scene--reduced-motion')).toBe(true);
    expect(view.classList.contains('sb-scene--motion')).toBe(false);
  });

  it('lets the reducedMotion prop override the OS preference', () => {
    mockMatchMedia(false);
    renderPlayer({ reducedMotion: true });
    expect(sceneView().classList.contains('sb-scene--reduced-motion')).toBe(true);
  });

  it('defines the reduced-motion keyframes with opacity only and the motion keyframes with transform', () => {
    const fade = keyframes('sb-scene-fade');
    const enter = keyframes('sb-scene-enter');
    expect(fade).toContain('opacity');
    expect(fade).not.toMatch(/transform|translate|scale/);
    expect(enter).toContain('opacity');
    expect(enter).toContain('transform');
    expect(css).toMatch(/\.sb-scene--reduced-motion\s*\{[^}]*animation-name:\s*sb-scene-fade/);
    expect(css).toMatch(/\.sb-scene--motion\s*\{[^}]*animation-name:\s*sb-scene-enter/);
  });
});

describe('Player aspect ratio stage (Req 8.5)', () => {
  const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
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
    'sets data-ratio, ratio custom properties, and stage size for %s',
    (id, spec) => {
      const { container } = renderPlayer({ ratio: id });
      const el = screenEl(container);
      const [w, h] = id.split(':');
      expect(el.dataset.ratio).toBe(id);
      expect(el.style.getPropertyValue('--sb-ratio-w')).toBe(w);
      expect(el.style.getPropertyValue('--sb-ratio-h')).toBe(h);
      expect(Number(w) * spec.height).toBe(Number(h) * spec.width);
      const stage = stageEl(container);
      expect(stage.style.width).toBe(`${spec.width}px`);
      expect(stage.style.height).toBe(`${spec.height}px`);
      expect(stage.style.transformOrigin).toMatch(/^0(px)? 0(px)?$/);
    },
  );

  it('derives aspect-ratio in app.css from the ratio custom properties', () => {
    expect(css).toMatch(
      /\.sb-player__screen\s*\{[^}]*aspect-ratio:\s*var\(--sb-ratio-w\)\s*\/\s*var\(--sb-ratio-h\)/,
    );
  });

  it('scales the stage by screen width / frame width', () => {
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

describe('Player layout matches layoutScene (Req 8.6)', () => {
  /** Line texts of each rendered block, read from the <span> per line. */
  function renderedBlocks(container: HTMLElement) {
    return Array.from(container.querySelectorAll<HTMLElement>('.sb-scene__block')).map((block) => ({
      role: block.dataset.role,
      lines: Array.from(block.querySelectorAll(':scope > :not([aria-hidden]) > span')).map((s) => s.textContent),
    }));
  }

  it.each(ASPECT_RATIOS.flatMap((r) => scenes.map((s) => [r.id, s.index] as const)))(
    'renders the fallbackMeasure layout lines at %s for scene %i',
    (ratio, index) => {
      const { container } = renderPlayer({ ratio, index });
      const layout = layoutScene(scenes[index], ratio, fallbackMeasure);
      expect(sceneView().dataset.scale).toBe(String(layout.scale));
      expect(renderedBlocks(container)).toEqual(
        layout.blocks.map((b) => ({ role: b.role, lines: b.lines.map((l) => l.text) })),
      );
    },
  );

  it('splits a long text into several lines that join back to the text', () => {
    const text = 'Growth beats perfection when teams ship small changes every single day. '.repeat(4).trim();
    const long: Scene = { index: 0, text, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['Growth'] } };
    const { container } = renderPlayer({ storyboard: { ...storyboard, sceneCount: 1, scenes: [long] }, ratio: '9:16' });
    const block = renderedBlocks(container).find((b) => b.role === 'keywords');
    expect(block!.lines.length).toBeGreaterThan(1);
    expect(block!.lines.join('')).toBe(text);
    expect(container.querySelectorAll('.sb-keyword-highlight__text br').length).toBe(block!.lines.length - 1);
    expect(sceneView().dataset.truncated).toBeUndefined();
  });

  it('marks a scene that does not fit as truncated with an ellipsis', () => {
    const text = '增长'.repeat(1000); // 2000 code points; does not fit even at scale 0.4
    const long: Scene = { index: 0, text, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['增长'] } };
    const { container } = renderPlayer({ storyboard: { ...storyboard, sceneCount: 1, scenes: [long] }, ratio: '9:16' });
    expect(sceneView().dataset.truncated).toBe('true');
    expect(sceneView().dataset.scale).toBe('0.4');
    const lines = renderedBlocks(container).flatMap((b) => b.lines);
    expect(lines[lines.length - 1]!.trimEnd().endsWith('…')).toBe(true);
  });

  it('uses the measure prop for layout', () => {
    const measure = vi.fn(fallbackMeasure);
    renderPlayer({ measure });
    expect(measure).toHaveBeenCalled();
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
