// Feature: scenebeat-help-guide — App wiring of the Help_Button and the Help_Dialog (task 11.6)
// Requirements 1.1, 1.2, 1.6, 1.7, 2.1, 2.7, 2.9, 2.10, 2.11, 3.1 to 3.8, 5.3, 9.6, 12.4.
// The full App with fake LayoutDeps, PwaDeps (storage, InstallEnv, service worker, launch
// queue), PresenterDeps (tests/manualPresenter.ts), StageDeps (tests/manualStage.ts), and a
// fake Model_Context (tests/manualModelContext.ts). jsdom has no `showModal`, so both dialogs
// take their `role="dialog"` fallback path.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/components/App';
import { AGENT_REPLACE_MESSAGE } from '../src/components/ConfirmReplaceDialog';
import { CLOSE_LABEL, HELP_TITLE } from '../src/components/HelpDialog';
import { DEFAULT_ASPECT_RATIO } from '../src/core/aspectRatio';
import type { ViewportSize } from '../src/core/layoutMode';
import { SAVED_WORK_KEY, serializeWork } from '../src/core/savedWork';
import type { ToolName } from '../src/core/webmcpTools';
import { defaultLayoutDeps, type LayoutDeps } from '../src/layout/deps';
import { defaultPwaDeps, type PwaDeps } from '../src/pwa/deps';
import type { InstallEnv, MediaQueryLike } from '../src/pwa/install';
import type { LaunchParamsLike } from '../src/pwa/launch';
import type { RegisterSW, SwCallbacks } from '../src/pwa/register';
import { createMemoryStorage, type StorageLike } from '../src/pwa/storage';
import { createManualModelContext, type ManualModelContext } from './manualModelContext';
import { createManualPresenter, type ManualPresenter, type ManualPresenterOptions } from './manualPresenter';
import { createManualStage } from './manualStage';

const TRANSCRIPT = 'Alpha bravo. Charlie delta. Echo foxtrot. Golf hotel.';
const ORIGIN = 'https://example.test/';
const CONFIRM_TITLE = 'Replace your current transcript?';

const SIZES = {
  wide: { width: 1440, height: 900 },
  medium: { width: 1024, height: 768 },
  compact: { width: 390, height: 844 },
} as const satisfies Record<string, ViewportSize>;
type Mode = keyof typeof SIZES;

// ---------------------------------------------------------------------------
// Harness

function storageWith(transcript: string): StorageLike {
  const storage = createMemoryStorage();
  storage.setItem(
    SAVED_WORK_KEY,
    serializeWork({
      transcript,
      overrides: {},
      aspectRatio: DEFAULT_ASPECT_RATIO,
      exportFormat: 'subtitles',
      subtitleFormat: 'srt',
    }),
  );
  return storage;
}

interface FakeLayout {
  deps: LayoutDeps;
  /** Calls of `resetRootScroll` (the Root_Scroll_Offset is never moved by the app otherwise). */
  resets(): number;
  scroll(): { x: number; y: number };
}

function fakeLayout(mode: Mode): FakeLayout {
  const base = defaultLayoutDeps();
  let resets = 0;
  const offset = { x: 0, y: 0 };
  return {
    deps: {
      ...base,
      viewport: {
        ...base.viewport,
        layoutSize: () => ({ ...SIZES[mode] }),
        rootScroll: () => ({ ...offset }),
        resetRootScroll: () => {
          resets++;
        },
      },
    },
    resets: () => resets,
    scroll: () => ({ ...offset }),
  };
}

/** A fake InstallEnv on desktop Chrome that can fire `beforeinstallprompt`. */
function fakeInstallEnv(): InstallEnv & { offer(): void } {
  const listeners = new Set<(e: Event) => void>();
  const mql = (): MediaQueryLike => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
  return {
    matchMedia: mql,
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
    platform: 'MacIntel',
    maxTouchPoints: 0,
    navigatorStandalone: undefined,
    addWindowListener(type, f) {
      if (type !== 'beforeinstallprompt') return () => {};
      listeners.add(f);
      return () => listeners.delete(f);
    },
    offer() {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
      };
      e.prompt = () => Promise.resolve();
      e.userChoice = Promise.resolve({ outcome: 'dismissed' });
      for (const f of [...listeners]) f(e);
    },
  };
}

interface MountOptions {
  mode?: Mode;
  transcript?: string;
  presenter?: ManualPresenterOptions;
  pwa?: Partial<PwaDeps>;
  launchQueue?: boolean;
  webmcp?: boolean;
}

interface Mount {
  p: ManualPresenter;
  mc: ManualModelContext;
  storage: StorageLike;
  layout: FakeLayout;
  deliver(targetURL: string): void;
  unmount(): void;
}

function mount(opts: MountOptions = {}): Mount {
  const p = createManualPresenter(opts.presenter);
  const mc = createManualModelContext();
  const stage = createManualStage();
  const layout = fakeLayout(opts.mode ?? 'medium');
  const storage = storageWith(opts.transcript ?? TRANSCRIPT);
  const consumers: Array<(lp: LaunchParamsLike) => void> = [];
  const pwa: PwaDeps = {
    ...defaultPwaDeps(),
    storage,
    launch: {
      initialSearch: '',
      replaceSearch: () => {},
      ...(opts.launchQueue ? { launchQueue: { setConsumer: (f) => void consumers.push(f) } } : {}),
    },
    ...opts.pwa,
  };
  const { unmount } = render(
    <App
      pwa={pwa}
      layout={layout.deps}
      stage={stage.deps}
      presenter={p.deps}
      webmcp={opts.webmcp ? { modelContext: mc.context } : undefined}
    />,
  );
  return {
    p,
    mc,
    storage,
    layout,
    deliver: (targetURL) =>
      act(() => {
        for (const c of consumers) c({ targetURL });
      }),
    unmount,
  };
}

const appBar = () => document.querySelector('.sb-appbar') as HTMLElement;
const appFrame = () => document.querySelector('.sb-app') as HTMLElement;
const noticeArea = () => document.querySelector('.sb-notice-area') as HTMLElement;
const helpButton = () => document.querySelector('.sb-help-button') as HTMLButtonElement | null;
const helpDialog = () => screen.queryByRole('dialog', { name: HELP_TITLE, hidden: true });
const region = () => document.querySelector('.sb-help__region') as HTMLElement;
const guideImages = () => document.querySelectorAll('img[src^="./guide/"]');
const closeButton = () => screen.getByRole('button', { name: CLOSE_LABEL, hidden: true });
const confirmDialog = () => screen.queryByRole('dialog', { name: CONFIRM_TITLE, hidden: true });
const keepButton = () => screen.getByRole('button', { name: 'Keep current', hidden: true }) as HTMLButtonElement;
const presentButton = () => screen.getByRole('button', { name: 'Present full screen', hidden: true });
const surface = () => screen.queryByRole('dialog', { name: 'Presentation', hidden: true });
const position = () => document.querySelector('.sb-player__position')?.textContent;
const textarea = () => document.querySelector('[data-panel="transcript"] textarea') as HTMLTextAreaElement;
const byName = (name: string | RegExp) => screen.getByRole('button', { name, hidden: true }) as HTMLButtonElement;

const openHelp = () => fireEvent.click(helpButton()!);

const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

type Result = { ok: boolean; error?: { code: string } } & Record<string, unknown>;
const PENDING = Symbol('pending');

/** Starts a tool call that is expected to wait (a confirmation or a fullscreen request). */
async function begin(m: Mount, name: ToolName, input: unknown = {}) {
  let settled: Result | typeof PENDING = PENDING;
  await act(async () => {
    void m.mc.call(name, input).then((r) => (settled = r as Result));
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
  return { result: () => settled };
}

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------

describe('Help_Button (Req 1.1, 1.2, 1.6, 1.7)', () => {
  it.each(['wide', 'medium', 'compact'] as const)('is the last item of the App_Bar in the %s layout', (mode) => {
    mount({ mode });
    expect(appFrame().getAttribute('data-layout')).toBe(mode);
    const btn = helpButton();
    expect(btn).not.toBeNull();
    expect(appBar().lastElementChild).toBe(btn);
  });

  it('comes after the Install_UI button when the browser offers an install', () => {
    const install = fakeInstallEnv();
    mount({ mode: 'compact', pwa: { install } });
    act(() => install.offer());
    const installUi = appBar().querySelector('.sb-install') as HTMLElement;
    expect(installUi).not.toBeNull();
    expect(within(installUi).getByRole('button', { name: /install app/i })).not.toBeNull();
    expect(appBar().lastElementChild).toBe(helpButton());
    expect(installUi.nextElementSibling).toBe(helpButton());
  });

  it('has the name and title "Help" and a question-mark icon', () => {
    mount();
    const btn = screen.getByRole('button', { name: 'Help' });
    expect(btn).toBe(helpButton());
    expect(btn.getAttribute('title')).toBe('Help');
    expect(btn.querySelector('svg')).not.toBeNull();
  });

  it('opens the Help_Dialog with a click, Enter, and Space', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(helpButton()!);
    expect(helpDialog()).not.toBeNull();
    fireEvent.click(closeButton());
    expect(helpDialog()).toBeNull();

    for (const key of ['{Enter}', ' ']) {
      act(() => helpButton()!.focus());
      await user.keyboard(key);
      expect(helpDialog()).not.toBeNull();
      fireEvent.click(closeButton());
      expect(helpDialog()).toBeNull();
      expect(document.activeElement).toBe(helpButton());
    }
  });

  it('stays enabled and opens the guide with a scene text editor open, keeping the draft', () => {
    mount();
    fireEvent.click(byName('Edit text of scene 1'));
    const field = screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'Draft words' } });
    expect(helpButton()!.disabled).toBe(false);
    openHelp();
    expect(helpDialog()).not.toBeNull();
    fireEvent.click(closeButton());
    expect((screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement).value).toBe('Draft words');
  });
});

describe('Help_Dialog wiring (Req 2.1, 2.7, 9.6)', () => {
  it('loads no Guide_Image before the first opening; inert App_Frame and Notice_Area while open', () => {
    mount();
    expect(guideImages()).toHaveLength(0);
    expect(appFrame().hasAttribute('inert')).toBe(false);
    expect(noticeArea().hasAttribute('inert')).toBe(false);

    openHelp();
    const dialog = helpDialog() as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(appFrame().contains(dialog)).toBe(false);
    expect(guideImages().length).toBeGreaterThan(0);
    for (const img of guideImages()) expect(img.getAttribute('loading')).toBe('lazy');
    expect(appFrame().hasAttribute('inert')).toBe(true);
    expect(noticeArea().hasAttribute('inert')).toBe(true);

    fireEvent.click(closeButton());
    expect(appFrame().hasAttribute('inert')).toBe(false);
    expect(noticeArea().hasAttribute('inert')).toBe(false);
  });

  it('Escape closes the dialog and focuses the Help_Button', () => {
    mount({ mode: 'compact' });
    openHelp();
    const title = screen.getByRole('heading', { name: HELP_TITLE, hidden: true });
    expect(document.activeElement).toBe(title);
    fireEvent.keyDown(title, { key: 'Escape' });
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(helpButton());
  });

  it('"Close guide" closes the dialog and focuses the Help_Button', () => {
    mount({ mode: 'wide' });
    openHelp();
    fireEvent.click(closeButton());
    expect(helpDialog()).toBeNull();
    expect(document.activeElement).toBe(helpButton());
  });
});

describe('Application state (Req 2.9, 2.10, 2.11, 5.3)', () => {
  /** The state of criterion 2.9 as the page shows it, plus the Saved_Work in the fake storage. */
  const snapshot = (storage: StorageLike) => ({
    transcript: textarea().value,
    rows: [...document.querySelectorAll('.sb-list__item')].map((li) => li.textContent),
    position: position(),
    playing: (document.querySelector('.sb-play-button') as HTMLElement).getAttribute('aria-label'),
    checked: [...document.querySelectorAll<HTMLInputElement>('input[type=radio]')]
      .filter((r) => r.checked)
      .map((r) => r.value),
    render: document.querySelector('.sb-render__percent')?.textContent ?? null,
    draft: (document.querySelector('.sb-editor__field') as HTMLTextAreaElement | null)?.value ?? null,
    tab: screen.queryByRole('tab', { selected: true, hidden: true })?.textContent ?? null,
    inertPanels: [...document.querySelectorAll('[data-panel]')].map(
      (el) => `${el.getAttribute('data-panel')}:${el.hasAttribute('inert')}`,
    ),
    saved: storage.getItem(SAVED_WORK_KEY),
  });

  it('is the same after the Help_Dialog closes as before it opened', () => {
    vi.useFakeTimers();
    const m = mount({ mode: 'compact' });
    const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    fireEvent.click(screen.getByRole('tab', { name: 'Scenes' }));
    // A Scene_Override, a ratio and export choice, a selected scene, and an open editor with a draft.
    fireEvent.click(byName('Edit text of scene 1'));
    fireEvent.change(screen.getByLabelText('Text of scene 1'), { target: { value: 'Edited first line.' } });
    fireEvent.click(byName('Save text of scene 1'));
    fireEvent.click(document.querySelector('input[type=radio][value="1:1"]') as HTMLInputElement);
    fireEvent.click(screen.getByRole('radio', { name: /^Storyboard/, hidden: true }));
    fireEvent.click(document.querySelectorAll('.sb-list__row')[1] as HTMLButtonElement);
    fireEvent.click(byName('Edit text of scene 2'));
    fireEvent.change(screen.getByLabelText('Text of scene 2'), { target: { value: 'Unsaved draft' } });
    advance(1000);
    const before = snapshot(m.storage);
    expect(before.position).toBe('2 / 4');
    expect(before.draft).toBe('Unsaved draft');
    expect(before.tab).toBe('Scenes');
    expect(before.checked).toContain('1:1');
    expect(JSON.parse(before.saved ?? 'null').transcript).toBe(TRANSCRIPT);

    openHelp();
    expect(helpDialog()).not.toBeNull();
    advance(1000);
    fireEvent.keyDown(screen.getByRole('heading', { name: HELP_TITLE, hidden: true }), { key: 'Escape' });
    advance(1000);
    expect(helpDialog()).toBeNull();
    expect(snapshot(m.storage)).toEqual(before);
  });

  it('restores the Article_Region scroll position on reopening; a fresh mount starts at the top', () => {
    const m = mount();
    openHelp();
    expect(region().scrollTop).toBe(0);
    region().scrollTop = 1234;
    fireEvent.click(closeButton());
    openHelp();
    expect(region().scrollTop).toBe(1234);
    fireEvent.click(closeButton());
    m.unmount();

    mount();
    openHelp();
    expect(region().scrollTop).toBe(0);
  });

  it('leaves the URL, the history length, and the Root_Scroll_Offset unchanged', () => {
    const m = mount();
    const href = location.href;
    const length = history.length;
    const resets = m.layout.resets();
    openHelp();
    const links = within(screen.getByRole('navigation', { name: 'Guide contents', hidden: true })).getAllByRole(
      'link',
      { hidden: true },
    );
    expect(links.length).toBeGreaterThan(1);
    fireEvent.click(links[links.length - 1]);
    fireEvent.click(links[1]);
    expect(location.href).toBe(href);
    expect(history.length).toBe(length);
    fireEvent.click(closeButton());
    expect(location.href).toBe(href);
    expect(history.length).toBe(length);
    expect(m.layout.scroll()).toEqual({ x: 0, y: 0 });
    expect(m.layout.resets()).toBe(resets);
  });
});

describe('Other modes and dialogs (Req 3.1 to 3.8)', () => {
  it('shows no Help_Button and no Help_Dialog while presenting', () => {
    mount({ presenter: { fullscreen: false } });
    fireEvent.click(presentButton());
    expect(surface()).not.toBeNull();
    expect(helpButton()).toBeNull();
    expect(helpDialog()).toBeNull();
    fireEvent.click(within(surface() as HTMLElement).getByRole('button', { name: 'Exit presentation' }));
    expect(surface()).toBeNull();
    expect(helpButton()).not.toBeNull();
  });

  it('ignores the Presenter_Mode keys while the Help_Dialog is open', () => {
    const m = mount();
    expect(position()).toBe('1 / 4');
    openHelp();
    act(() => void m.p.press('ArrowRight'));
    fireEvent.keyDown(screen.getByRole('heading', { name: HELP_TITLE, hidden: true }), { key: 'ArrowRight' });
    fireEvent.keyDown(region(), { key: 'ArrowRight' });
    expect(helpDialog()).not.toBeNull();
    expect(surface()).toBeNull();
    fireEvent.click(closeButton());
    expect(position()).toBe('1 / 4');
  });

  it('a Launch_Intent that needs confirmation closes the guide and focuses "Keep current"', () => {
    const m = mount({ launchQueue: true });
    m.deliver(ORIGIN); // first delivery, no params
    openHelp();
    expect(helpDialog()).not.toBeNull();

    m.deliver(`${ORIGIN}?text=Shared%20line.`);
    expect(helpDialog()).toBeNull();
    expect(confirmDialog()).not.toBeNull();
    expect(confirmDialog()!.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(keepButton());

    // The Help_Button sits in the background behind the modal confirmation: outside the dialog,
    // and activating it opens nothing.
    const btn = helpButton()!;
    expect(appFrame().contains(btn)).toBe(true);
    expect(confirmDialog()!.contains(btn)).toBe(false);
    fireEvent.click(btn);
    expect(helpDialog()).toBeNull();
    expect(confirmDialog()).not.toBeNull();

    fireEvent.click(keepButton());
    expect(confirmDialog()).toBeNull();
    expect(textarea().value).toBe(TRANSCRIPT);
    openHelp();
    expect(helpDialog()).not.toBeNull();
  });

  it('an Agent_Confirmation from set_transcript closes the guide the same way', async () => {
    const m = mount({ webmcp: true });
    openHelp();
    const c = await begin(m, 'set_transcript', { text: 'Agent words here.' });
    expect(c.result()).toBe(PENDING);
    expect(helpDialog()).toBeNull();
    expect(confirmDialog()).not.toBeNull();
    expect(screen.getByText(AGENT_REPLACE_MESSAGE)).not.toBeNull();
    expect(document.activeElement).toBe(keepButton());

    fireEvent.click(keepButton());
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'user_declined' } });
    expect(textarea().value).toBe(TRANSCRIPT);
  });

  it('start_presentation closes the guide and hides the Help_Button', async () => {
    const m = mount({ webmcp: true, presenter: { fullscreen: false } });
    openHelp();
    let r: unknown;
    await act(async () => {
      r = await m.mc.call('start_presentation', {});
    });
    expect(r).toMatchObject({ ok: true, surface: 'overlay' });
    expect(helpDialog()).toBeNull();
    expect(helpButton()).toBeNull();
    expect(surface()).not.toBeNull();
  });

  it('an update prompt raised while the guide is open stays in the Notice_Area and works after closing', () => {
    let captured: SwCallbacks | null = null;
    const updateSW = vi.fn(async () => {});
    const registerSW = ((opts: SwCallbacks) => {
      captured = opts;
      return updateSW;
    }) as unknown as RegisterSW;
    mount({ pwa: { sw: { isProduction: true, supported: true, registerSW } } });
    openHelp();
    act(() => captured!.onNeedRefresh());
    const title = within(noticeArea()).getByText('New version available');
    expect(noticeArea().contains(title)).toBe(true);
    expect(noticeArea().hasAttribute('inert')).toBe(true);
    expect(helpDialog()).not.toBeNull();

    fireEvent.click(closeButton());
    expect(noticeArea().hasAttribute('inert')).toBe(false);
    const reload = within(noticeArea()).getByRole('button', { name: 'Reload' }) as HTMLButtonElement;
    expect(reload.disabled).toBe(false);
    fireEvent.click(reload);
    expect(updateSW).toHaveBeenCalledWith(true);
  });
});

describe('Medium layout with the Side_Switch (compact-layout Req 10.6)', () => {
  const sideSwitch = () => document.querySelector('.sb-side-switch') as HTMLElement;
  const sideTab = (name: 'Transcript' | 'Scenes') =>
    screen.getByRole('tab', { name, hidden: true }) as HTMLButtonElement;
  const sideView = () => ({
    transcript: sideTab('Transcript').getAttribute('aria-selected'),
    scenes: sideTab('Scenes').getAttribute('aria-selected'),
    inert: [...document.querySelectorAll('[data-panel]')].map(
      (el) => `${el.getAttribute('data-panel')}:${el.hasAttribute('inert')}`,
    ),
  });

  it.each(['Scenes', 'Transcript'] as const)(
    'with the %s side view: the Side_Switch is inert with the App_Frame while open, and the side view is the same after close',
    (side) => {
      mount({ mode: 'medium' });
      expect(appFrame().getAttribute('data-layout')).toBe('medium');
      fireEvent.click(sideTab(side));
      expect(sideTab(side).getAttribute('aria-selected')).toBe('true');
      const before = sideView();

      openHelp();
      expect(helpDialog()).not.toBeNull();
      expect(appFrame().hasAttribute('inert')).toBe(true);
      expect(appFrame().contains(sideSwitch())).toBe(true);
      expect(sideSwitch().closest('[inert]')).not.toBeNull();

      fireEvent.click(closeButton());
      expect(helpDialog()).toBeNull();
      expect(document.activeElement).toBe(helpButton());
      expect(sideSwitch().closest('[inert]')).toBeNull();
      expect(sideView()).toEqual(before);
    },
  );
});

describe('During a Render_Job (Req 1.7, 3.7)', () => {
  let frameCb: ((now: number) => void) | null = null;

  beforeEach(() => {
    frameCb = null;
    const noop = () => undefined;
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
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
  });

  afterEach(() => {
    delete (HTMLCanvasElement.prototype as unknown as { captureStream?: unknown }).captureStream;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const tick = async (msAfterNow: number) => {
    await flush();
    const cb = frameCb;
    expect(cb).not.toBeNull();
    frameCb = null;
    await act(async () => {
      cb!(performance.now() + msAfterNow);
    });
  };
  const percent = () => (document.querySelector('.sb-render__percent') as HTMLElement | null)?.textContent ?? null;
  const tabPercent = () => document.querySelector('.sb-tabbar__percent')?.textContent?.trim() ?? null;

  it('the Help_Button stays enabled and the render keeps reporting progress while the guide is open', async () => {
    mount({ mode: 'compact' });
    fireEvent.click(screen.getByRole('tab', { name: /^Download/ }));
    fireEvent.click(screen.getByRole('radio', { name: /video/i, hidden: true }));
    fireEvent.click(byName('Download video'));
    // The Download tab shows the percentage while another Panel is active.
    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    await tick(1000);
    const first = percent();
    expect(first).toMatch(/^\d+%$/);
    expect(helpButton()!.disabled).toBe(false);

    openHelp();
    expect(helpDialog()).not.toBeNull();
    expect(document.visibilityState).not.toBe('hidden');
    await tick(3000);
    const second = percent();
    expect(second).toMatch(/^\d+%$/);
    expect(Number.parseInt(second!, 10)).toBeGreaterThan(Number.parseInt(first!, 10));
    expect(tabPercent()).toBe(second);
    expect(document.querySelector('.sb-render__cancel')).not.toBeNull();

    fireEvent.click(closeButton());
    expect(document.activeElement).toBe(helpButton());
    fireEvent.click(document.querySelector('.sb-render__cancel') as HTMLButtonElement);
    await flush();
    expect(document.querySelector('.sb-render__cancel')).toBeNull();
  });
});
