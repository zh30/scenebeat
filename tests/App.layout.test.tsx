// Feature: scenebeat-app-layout — App layout wiring (task 7.5)
// Requirements 2.4, 2.7, 2.8, 2.9, 2.10, 3.5, 3.6, 4.5, 5.1, 5.6, 5.7, 5.11, 5.12, 8.2, 9.3, 10.6, 11.5, 13.5
// Feature: scenebeat-compact-layout — medium Side_Switch wiring (task 5.3)
// Requirements 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 8.2, 9.1, 9.5, 9.6, 10.1, 12.1, 12.2, 19.1, 19.5
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../src/components/App';
import { APP_BAR_TITLE } from '../src/components/AppBar';
import type { ViewportSize } from '../src/core/layoutMode';
import type { LayoutDeps, VisualViewportLike } from '../src/layout/deps';
import { defaultPwaDeps } from '../src/pwa/deps';

const WIDE: ViewportSize = { width: 1440, height: 900 };
const MEDIUM: ViewportSize = { width: 1024, height: 768 };
const COMPACT: ViewportSize = { width: 390, height: 844 };
const FOOTER = 'Made with Kiro for Kiroween 2026 · MIT licensed';
const TAGLINE = /^Paste text, watch it play as motion scenes/;

interface FakeLayout {
  deps: LayoutDeps;
  /** Changes the layout viewport size and fires the change callback inside `act`. */
  resize(size: ViewportSize): void;
  /** Changes the visual viewport and fires the change callback inside `act`. */
  setVisual(v: VisualViewportLike | null): void;
}

function fakeLayout(initial: ViewportSize): FakeLayout {
  let size = initial;
  let visual: VisualViewportLike | null = null;
  const listeners = new Set<() => void>();
  const fire = () =>
    act(() => {
      for (const f of [...listeners]) f();
    });
  return {
    deps: {
      viewport: {
        layoutSize: () => ({ ...size }),
        visualViewport: () => (visual === null ? null : { ...visual }),
        onViewportChange: (f) => {
          listeners.add(f);
          return () => listeners.delete(f);
        },
        rootScroll: () => ({ x: 0, y: 0 }),
        resetRootScroll: () => {},
        onRootScroll: () => () => {},
      },
      frames: {
        request: (f) => globalThis.setTimeout(f, 0) as unknown as number,
        cancel: (id) => globalThis.clearTimeout(id as unknown as Parameters<typeof clearTimeout>[0]),
      },
    },
    resize(next) {
      size = next;
      fire();
    },
    setVisual(v) {
      visual = v;
      fire();
    },
  };
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  constructor(private readonly cb: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve() {}
  disconnect() {}
  fire(width: number, height: number) {
    const entry = { contentRect: { width, height } } as unknown as ResizeObserverEntry;
    this.cb([entry], this as unknown as ResizeObserver);
  }
}

const originalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  globalThis.ResizeObserver = originalResizeObserver;
  FakeResizeObserver.instances = [];
});

const frame = () => document.querySelector('.sb-app') as HTMLElement;
const panel = (id: string) => document.querySelector(`[data-panel="${id}"]`) as HTMLElement;
// In compact the Transcript tabpanel is also labelled "Transcript" (by its tab), so select the textarea.
const textarea = () => screen.getByLabelText('Transcript', { selector: 'textarea' }) as HTMLTextAreaElement;
const tab = (name: string | RegExp) => screen.getByRole('tab', { name });
const selectedTab = () => screen.getByRole('tab', { selected: true });
const radio = (name: string | RegExp) => screen.getByRole('radio', { name, hidden: true }) as HTMLInputElement;
const panelOrder = () => [...document.querySelectorAll('[data-panel]')].map((el) => el.getAttribute('data-panel'));

describe('compact layout: Tab_Bar and inactive Panels (Req 5.1, 5.6)', () => {
  it('shows one tablist with four tabs and three inert, aria-hidden Panels', () => {
    render(<App layout={fakeLayout(COMPACT).deps} />);
    expect(frame().getAttribute('data-layout')).toBe('compact');
    const lists = screen.getAllByRole('tablist');
    expect(lists).toHaveLength(1);
    expect(within(lists[0]!).getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Transcript',
      'Preview',
      'Scenes',
      'Download',
    ]);
    const panels = [...document.querySelectorAll<HTMLElement>('[data-panel]')];
    const hidden = panels.filter((p) => p.hasAttribute('inert'));
    expect(hidden).toHaveLength(3);
    for (const p of hidden) expect(p.getAttribute('aria-hidden')).toBe('true');
    const visible = panels.filter((p) => !p.hasAttribute('inert'));
    expect(visible).toHaveLength(1);
    expect(visible[0]!.hasAttribute('aria-hidden')).toBe(false);
  });

  it.each([['wide', WIDE]])('shows no tablist and no inert Panel in %s', (mode, size) => {
    render(<App layout={fakeLayout(size).deps} />);
    expect(frame().getAttribute('data-layout')).toBe(mode);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(document.querySelectorAll('[data-panel][inert], [data-panel][aria-hidden]')).toHaveLength(0);
  });
});

describe('headings, order, landmarks, and Transcript_Panel content in every mode (Req 2.4, 2.7 to 2.9, 4.5, 10.6, 11.5)', () => {
  it.each([
    ['wide', WIDE],
    ['medium', MEDIUM],
    ['compact', COMPACT],
  ])('%s: one h1, Panel order Transcript, Preview, Download, Scenes, intro and footer in Transcript_Panel', (_mode, size) => {
    render(<App layout={fakeLayout(size).deps} />);
    const h1s = document.querySelectorAll('h1');
    expect(h1s).toHaveLength(1);
    expect(h1s[0]!.textContent).toBe(APP_BAR_TITLE);
    expect(panelOrder()).toEqual(['transcript', 'preview', 'download', 'scenes']);

    const transcript = panel('transcript');
    expect(within(transcript).getByText(APP_BAR_TITLE)).not.toBeNull();
    expect(within(transcript).getByText(TAGLINE)).not.toBeNull();
    const footer = within(transcript).getByText(FOOTER);
    // The footer comes after the Transcript_Input in the Panel's content.
    const input = transcript.querySelector('textarea') as HTMLTextAreaElement;
    expect(input.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // App_Bar: brand name in every mode.
    expect(within(document.querySelector('.sb-appbar') as HTMLElement).getByText('SceneBeat')).not.toBeNull();
  });

  it('medium: Preview and Download are regions named by their headings; the Side_View is a tabpanel', () => {
    render(<App layout={fakeLayout(MEDIUM).deps} />);
    // jsdom's name computation drops the space after the visually hidden "Step N:" prefix.
    expect(screen.getByRole('region', { name: /^Step 2: ?Watch the preview$/ })).toBe(panel('preview'));
    expect(screen.getByRole('region', { name: /^Step 3: ?Download$/ })).toBe(panel('download'));
    for (const id of ['transcript', 'scenes']) expect(panel(id).getAttribute('role')).toBe('tabpanel');
    // With the sample, Scenes is the Side_View; the hidden Transcript_Panel is out of the tree.
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(screen.getByRole('tabpanel', { name: 'Scenes' })).toBe(panel('scenes'));
  });

  it('compact: Panels are tabpanels named by their tabs and controlled by them', () => {
    render(<App layout={fakeLayout(COMPACT).deps} />);
    for (const [id, name] of [
      ['transcript', 'Transcript'],
      ['preview', 'Preview'],
      ['scenes', 'Scenes'],
      ['download', 'Download'],
    ] as const) {
      // Hidden Panels have no computed name in the accessibility tree, so check each one while active.
      fireEvent.click(tab(name));
      const p = screen.getByRole('tabpanel', { name });
      expect(p).toBe(panel(id));
      expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
      expect(tab(name).getAttribute('aria-controls')).toBe(p.id);
    }
    expect(screen.queryByRole('region')).toBeNull();
  });
});

describe('wide layout keeps one document order for the full-height Preview (Req 10.6)', () => {
  const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
  const follows = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it.each([
    ['1440x900', WIDE],
    ['1920x1080', { width: 1920, height: 1080 }],
  ])('%s: Preview and Download stay in .sb-column; tab order reaches Preview, Download, then Scenes', (_name, size) => {
    render(<App layout={fakeLayout(size).deps} />);
    expect(frame().getAttribute('data-layout')).toBe('wide');

    const column = document.querySelector('.sb-column') as HTMLElement;
    expect([...column.children].map((el) => el.getAttribute('data-panel'))).toEqual(['preview', 'download']);
    expect(panelOrder()).toEqual(['transcript', 'preview', 'download', 'scenes']);

    const previewHeading = within(panel('preview')).getByRole('heading', { name: /Watch the preview/ });
    const next = within(panel('preview')).getByRole('button', { name: 'Next' });
    const firstDownload = panel('download').querySelector(FOCUSABLE) as HTMLElement;
    expect(firstDownload).not.toBeNull();
    const scenesHeading = within(panel('scenes')).getByRole('heading', { name: 'All scenes' });
    const firstScenes = panel('scenes').querySelector(FOCUSABLE) as HTMLElement;
    expect(firstScenes).not.toBeNull();

    expect(follows(previewHeading, next)).toBe(true);
    expect(follows(next, firstDownload)).toBe(true);
    expect(follows(firstDownload, scenesHeading)).toBe(true);
    expect(follows(scenesHeading, firstScenes)).toBe(true);
    // No positive tabindex reorders the sequential focus order.
    expect(document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex^="-"])')).toHaveLength(0);
  });
});

describe('start Panel in compact (Req 5.7)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is Preview with the sample, and Transcript after Clear and remount', () => {
    const pwa = defaultPwaDeps();
    const first = render(<App pwa={pwa} layout={fakeLayout(COMPACT).deps} />);
    expect(textarea().value).not.toBe('');
    expect(selectedTab().textContent).toBe('Preview');
    expect(panel('preview').hasAttribute('inert')).toBe(false);

    fireEvent.click(tab('Transcript'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    first.unmount();

    render(<App pwa={pwa} layout={fakeLayout(COMPACT).deps} />);
    expect(textarea().value).toBe('');
    expect(selectedTab().textContent).toBe('Transcript');
    expect(panel('transcript').hasAttribute('inert')).toBe(false);
  });
});

describe('switching tabs keeps hidden Panel state (Req 5.6)', () => {
  it('keeps an open Scene_Editor and its unsaved text', () => {
    render(<App layout={fakeLayout(COMPACT).deps} />);
    fireEvent.click(tab('Scenes'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
    fireEvent.change(screen.getByLabelText('Text of scene 1'), { target: { value: 'Unsaved draft' } });

    fireEvent.click(tab('Preview'));
    expect(panel('scenes').hasAttribute('inert')).toBe(true);
    const field = panel('scenes').querySelector('.sb-editor__field') as HTMLTextAreaElement;
    expect(field.value).toBe('Unsaved draft');

    fireEvent.click(tab('Scenes'));
    expect(panel('scenes').hasAttribute('inert')).toBe(false);
    expect((screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement).value).toBe('Unsaved draft');
  });
});

describe('Layout_Mode changes keep app state and focus (Req 2.10, 3.5, 3.6, 13.5)', () => {
  it('wide -> compact -> medium keeps text, caret, ratio, export choice, and focus; focused Panel becomes active', () => {
    const layout = fakeLayout(WIDE);
    render(<App layout={layout.deps} />);
    expect(frame().getAttribute('data-layout')).toBe('wide');

    fireEvent.click(radio(/^9:16/));
    fireEvent.click(radio('Subtitles'));
    const input = textarea();
    const value = input.value;
    act(() => {
      input.focus();
      input.setSelectionRange(5, 5);
    });

    const expectKept = () => {
      const now = screen.getByLabelText('Transcript', { selector: 'textarea' }) as HTMLTextAreaElement;
      expect(now).toBe(input);
      expect(now.value).toBe(value);
      expect(now.selectionStart).toBe(5);
      expect(now.selectionEnd).toBe(5);
      expect(document.activeElement).toBe(input);
      expect(radio(/^9:16/).checked).toBe(true);
      expect(radio('Subtitles').checked).toBe(true);
    };

    layout.resize(COMPACT);
    expect(frame().getAttribute('data-layout')).toBe('compact');
    expect(selectedTab().textContent).toBe('Transcript');
    expect(panel('transcript').hasAttribute('inert')).toBe(false);
    expectKept();

    layout.resize(MEDIUM);
    expect(frame().getAttribute('data-layout')).toBe('medium');
    // Focus in the Transcript_Panel makes it the Side_View (compact-layout Req 9.6).
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
    expect(screen.getByRole('tablist', { name: 'Side panel' })).not.toBeNull();
    expect(selectedTab().textContent).toBe('Transcript');
    expect(panel('transcript').hasAttribute('inert')).toBe(false);
    expect(panel('scenes').hasAttribute('inert')).toBe(true);
    expectKept();
  });

  it('a change to compact with focus in the Scenes_Panel makes Scenes active', () => {
    const layout = fakeLayout(WIDE);
    render(<App layout={layout.deps} />);
    const select = screen.getByRole('combobox', { name: 'Template for scene 2' });
    act(() => select.focus());

    layout.resize(COMPACT);
    expect(selectedTab().textContent).toBe('Scenes');
    expect(panel('scenes').hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(select);
  });
});

describe('medium layout: Side_Switch and Side_View (compact-layout Req 7.5 to 7.10, 8.2, 9.1, 9.5, 9.6, 10.1, 12.1, 12.2)', () => {
  const switchList = () => screen.getByRole('tablist', { name: 'Side panel' });
  const sideTab = (name: 'Transcript' | 'Scenes') => within(switchList()).getByRole('tab', { name });
  const selectedSide = () => within(switchList()).getByRole('tab', { selected: true }).textContent;

  it('shows one tablist "Side panel" with Transcript and Scenes, and no Tab_Bar', () => {
    render(<App layout={fakeLayout(MEDIUM).deps} />);
    expect(frame().getAttribute('data-layout')).toBe('medium');
    const lists = screen.getAllByRole('tablist');
    expect(lists).toHaveLength(1);
    expect(lists[0]).toBe(switchList());
    expect(within(lists[0]!).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Transcript', 'Scenes']);
    expect(document.querySelector('.sb-tabbar')).toBeNull();
  });

  it.each([
    ['wide', WIDE],
    ['compact', COMPACT],
  ])('shows no Side_Switch in %s', (mode, size) => {
    render(<App layout={fakeLayout(size).deps} />);
    expect(frame().getAttribute('data-layout')).toBe(mode);
    expect(screen.queryByRole('tablist', { name: 'Side panel' })).toBeNull();
    expect(document.querySelector('.sb-side-switch')).toBeNull();
  });

  it('keeps the Hidden_Side_Panel mounted, inert, and aria-hidden; the side tabpanel is labelled by its option', () => {
    render(<App layout={fakeLayout(MEDIUM).deps} />);
    const check = (shown: 'transcript' | 'scenes', hidden: 'transcript' | 'scenes') => {
      expect(panel(hidden).isConnected).toBe(true);
      expect(panel(hidden).hasAttribute('inert')).toBe(true);
      expect(panel(hidden).getAttribute('aria-hidden')).toBe('true');
      for (const id of [shown, 'preview', 'download']) {
        expect(panel(id).hasAttribute('inert')).toBe(false);
        expect(panel(id).hasAttribute('aria-hidden')).toBe(false);
      }
      for (const id of [shown, hidden]) {
        expect(panel(id).getAttribute('role')).toBe('tabpanel');
        expect(panel(id).getAttribute('aria-labelledby')).toBe(`sb-side-tab-${id}`);
      }
      const name = shown === 'transcript' ? 'Transcript' : 'Scenes';
      expect(screen.getByRole('tabpanel', { name })).toBe(panel(shown));
      expect(sideTab(name).getAttribute('aria-controls')).toBe(panel(shown).id);
    };
    check('scenes', 'transcript');
    fireEvent.click(sideTab('Transcript'));
    check('transcript', 'scenes');
    // The textarea stays mounted in the hidden Panel.
    fireEvent.click(sideTab('Scenes'));
    expect(panel('transcript').querySelector('textarea')).not.toBeNull();
  });

  describe('start Side_View', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('is Scenes with the sample, and Transcript after Clear and remount', () => {
      const pwa = defaultPwaDeps();
      const first = render(<App pwa={pwa} layout={fakeLayout(MEDIUM).deps} />);
      expect(textarea().value).not.toBe('');
      expect(selectedSide()).toBe('Scenes');

      fireEvent.click(sideTab('Transcript'));
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      first.unmount();

      render(<App pwa={pwa} layout={fakeLayout(MEDIUM).deps} />);
      expect(textarea().value).toBe('');
      expect(selectedSide()).toBe('Transcript');
      expect(panel('transcript').hasAttribute('inert')).toBe(false);
    });
  });

  it.each(['Transcript', 'Scenes'] as const)(
    'tab order with the %s side view: App_Bar, Side_Switch, then the document order without the hidden Panel',
    (side) => {
      render(<App layout={fakeLayout(MEDIUM).deps} />);
      fireEvent.click(sideTab(side));
      const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]';
      const areas = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)]
        .filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.closest('[inert]') === null)
        .map((el) => {
          if (el.closest('.sb-appbar')) return 'appbar';
          if (el.closest('.sb-side-switch')) return 'switch';
          return el.closest('[data-panel]')?.getAttribute('data-panel') ?? null;
        })
        .filter((a): a is string => a !== null)
        .filter((a, i, all) => i === 0 || all[i - 1] !== a);
      expect(areas).toEqual(
        side === 'Transcript'
          ? ['appbar', 'switch', 'transcript', 'preview', 'download']
          : ['appbar', 'switch', 'preview', 'download', 'scenes'],
      );
      // Only the selected option is in the tab order (roving tabIndex).
      expect([...switchList().querySelectorAll('[role="tab"]')].map((t) => (t as HTMLElement).tabIndex)).toEqual(
        side === 'Transcript' ? [0, -1] : [-1, 0],
      );
      expect(document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex^="-"])')).toHaveLength(0);
    },
  );

  it('keeps an open Inline_Editor and its draft across a switch to Transcript and back', () => {
    render(<App layout={fakeLayout(MEDIUM).deps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
    fireEvent.change(screen.getByLabelText('Text of scene 1'), { target: { value: 'Unsaved draft' } });

    fireEvent.click(sideTab('Transcript'));
    expect(panel('scenes').hasAttribute('inert')).toBe(true);
    const field = panel('scenes').querySelector('.sb-editor__field') as HTMLTextAreaElement;
    expect(field.value).toBe('Unsaved draft');

    fireEvent.click(sideTab('Scenes'));
    expect(panel('scenes').hasAttribute('inert')).toBe(false);
    expect((screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement).value).toBe('Unsaved draft');
  });

  it('carries a compact tab choice into medium', () => {
    const layout = fakeLayout(COMPACT);
    render(<App layout={layout.deps} />);
    fireEvent.click(tab('Transcript'));
    fireEvent.click(tab('Preview'));
    expect(document.activeElement).toBe(document.body);

    layout.resize(MEDIUM);
    expect(frame().getAttribute('data-layout')).toBe('medium');
    expect(selectedSide()).toBe('Transcript');
    expect(panel('transcript').hasAttribute('inert')).toBe(false);
  });

  it.each([
    ['wide', 'cards', WIDE],
    ['medium', 'buttons', MEDIUM],
    ['compact', 'buttons', COMPACT],
  ])('%s: the Aspect_Ratio_Selector uses the %s variant', (mode, variant, size) => {
    render(<App layout={fakeLayout(size).deps} />);
    expect(frame().getAttribute('data-layout')).toBe(mode);
    expect(panel('preview').querySelector('.sb-ratio')?.getAttribute('data-variant')).toBe(variant);
  });
});

describe('On_Screen_Keyboard (Req 8.2)', () => {
  it('sets data-keyboard="open" while a focused textarea shrinks the visual viewport', () => {
    const layout = fakeLayout(COMPACT);
    render(<App layout={layout.deps} />);
    fireEvent.click(tab('Transcript'));
    layout.setVisual({ height: 500, offsetTop: 0, scale: 1 });
    // No text field focused yet: closed.
    expect(frame().getAttribute('data-keyboard')).toBe('closed');

    act(() => textarea().focus());
    expect(frame().getAttribute('data-keyboard')).toBe('open');
    expect(frame().style.getPropertyValue('--sb-kb-inset')).toBe('344px');
    // The Tab_Bar is still mounted; CSS hides it under [data-keyboard='open'].
    expect(screen.getByRole('tablist')).not.toBeNull();

    layout.setVisual({ height: COMPACT.height, offsetTop: 0, scale: 1 });
    expect(frame().getAttribute('data-keyboard')).toBe('closed');
  });
});

describe('Notice_Area height (Req 9.3)', () => {
  it('--sb-notice-h follows the observed Notice_Area size', () => {
    render(<App layout={fakeLayout(COMPACT).deps} />);
    const area = document.querySelector('.sb-notice-area') as HTMLElement;
    const ro = FakeResizeObserver.instances.find((o) => o.observed.includes(area));
    expect(ro).toBeDefined();
    expect(frame().style.getPropertyValue('--sb-notice-h')).toBe('0px');
    act(() => ro!.fire(390, 72));
    expect(frame().style.getPropertyValue('--sb-notice-h')).toBe('72px');
    act(() => ro!.fire(390, 0));
    expect(frame().style.getPropertyValue('--sb-notice-h')).toBe('0px');
  });
});

describe('Download tab render status (Req 5.11, 5.12)', () => {
  let frameCb: ((now: number) => void) | null = null;

  beforeEach(() => {
    frameCb = null;
    const noop = () => undefined;
    const fakeCtx: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(fakeCtx, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (prop === 'canvas') return { width: 0, height: 0 };
        if (prop === 'measureText') return (t: string) => ({ width: [...t].length * 10 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => ({ addColorStop: noop });
        }
        return noop;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => ctx as unknown as CanvasRenderingContext2D,
    );
    (HTMLCanvasElement.prototype as unknown as { captureStream: unknown }).captureStream = () => ({
      getTracks: () => [],
      getAudioTracks: () => [],
    });
    class FakeMediaRecorder {
      static isTypeSupported(type: string) {
        return type === 'video/mp4;codecs=avc1.640028';
      }
      state: 'inactive' | 'recording' = 'inactive';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['frames']) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    let id = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
      frameCb = cb;
      return ++id;
    });
    vi.stubGlobal('cancelAnimationFrame', noop);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:scenebeat-test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(noop);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(noop);
  });

  afterEach(() => {
    delete (HTMLCanvasElement.prototype as unknown as { captureStream?: unknown }).captureStream;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const tick = async (msAfterNow: number) => {
    const cb = frameCb;
    expect(cb).not.toBeNull();
    frameCb = null;
    await act(async () => {
      cb!(performance.now() + msAfterNow);
    });
  };

  it('shows the render percent while hidden, then the "New result" marker until Download is active', async () => {
    render(<App layout={fakeLayout(COMPACT).deps} />);
    fireEvent.click(tab('Download'));
    expect(radio('Video').checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Download video' }));
    await act(async () => {});
    expect(screen.getByRole('progressbar', { name: 'Video export progress' })).not.toBeNull();
    // Download is the Active_Panel: no percent on its tab.
    expect(tab(/^Download/).querySelector('.sb-tabbar__percent')).toBeNull();

    fireEvent.click(tab('Preview'));
    await tick(5000);
    const percentText = (panel('download').querySelector('.sb-render__percent') as HTMLElement).textContent;
    expect(percentText).toMatch(/^\d+%$/);
    expect(percentText).not.toBe('0%');
    expect(tab(/^Download/).querySelector('.sb-tabbar__percent')?.textContent?.trim()).toBe(percentText);
    expect(within(tab(/^Download/)).queryByRole('img', { name: 'New result' })).toBeNull();

    // Finish the render while the Download_Panel is hidden.
    await tick(10_000_000);
    await act(async () => {});
    expect(screen.queryByRole('progressbar', { hidden: true })).toBeNull();
    const downloadTab = tab(/^Download/);
    expect(downloadTab.querySelector('.sb-tabbar__percent')).toBeNull();
    expect(within(downloadTab).getByRole('img', { name: 'New result' })).not.toBeNull();

    fireEvent.click(downloadTab);
    expect(within(tab(/^Download/)).queryByRole('img', { name: 'New result' })).toBeNull();
  });
});
