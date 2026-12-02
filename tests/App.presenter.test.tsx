// Feature: scenebeat-presenter-mode — App wiring of Presenter_Mode (task 9.1)
// Requirements 1.1 to 1.6, 2.1, 2.2, 2.8, 4.1, 4.2, 5.1 to 5.7, 6.1, 6.3, 6.5 to 6.8,
// 8.1 to 8.6, 9.1 to 9.5, 10.1 to 10.3, 10.5 to 10.7, 11.1, 11.2, 13.2.
// The full App with fake PresenterDeps (tests/manualPresenter.ts), fake StageDeps
// (tests/manualStage.ts), fake PwaDeps, and fake LayoutDeps.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App, REGENERATE_DEBOUNCE_MS } from '../src/components/App';
import { DEFAULT_ASPECT_RATIO } from '../src/core/aspectRatio';
import { buildStoryboard } from '../src/core/buildStoryboard';
import type { ViewportSize } from '../src/core/layoutMode';
import { SAVED_WORK_KEY, serializeWork } from '../src/core/savedWork';
import { defaultLayoutDeps, type LayoutDeps } from '../src/layout/deps';
import { defaultPwaDeps, type PwaDeps } from '../src/pwa/deps';
import type { LaunchParamsLike } from '../src/pwa/launch';
import type { RegisterSW, SwCallbacks } from '../src/pwa/register';
import { createMemoryStorage, type StorageLike } from '../src/pwa/storage';
import { createManualPresenter, type KeyOptions, type ManualPresenter, type ManualPresenterOptions } from './manualPresenter';
import { createManualStage, type ManualStage } from './manualStage';
import { framesOf, withoutScale } from './recordingContext';

const TRANSCRIPT = 'Alpha bravo. Charlie delta. Echo foxtrot. Golf hotel.';
const SCENES = buildStoryboard(TRANSCRIPT).scenes;
const DURATIONS = SCENES.map((s) => s.durationMs);
const ORIGIN = 'https://example.test/';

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

function layoutOf(size: ViewportSize): LayoutDeps {
  const base = defaultLayoutDeps();
  return { ...base, viewport: { ...base.viewport, layoutSize: () => ({ ...size }) } };
}

interface Setup {
  p: ManualPresenter;
  stage: ManualStage;
  storage: StorageLike;
  container: HTMLElement;
}

function setup(
  opts: { presenter?: ManualPresenterOptions; pwa?: Partial<PwaDeps>; layout?: LayoutDeps; transcript?: string } = {},
): Setup {
  const p = createManualPresenter(opts.presenter);
  const stage = createManualStage();
  const storage = storageWith(opts.transcript ?? TRANSCRIPT);
  const pwa: PwaDeps = { ...defaultPwaDeps(), storage, ...opts.pwa };
  const { container } = render(
    <App pwa={pwa} layout={opts.layout} stage={stage.deps} presenter={p.deps} />,
  );
  return { p, stage, storage, container };
}

const presentButton = () => screen.getByRole('button', { name: 'Present full screen' }) as HTMLButtonElement;
const surface = () => screen.queryByRole('dialog', { name: 'Presentation' }) as HTMLElement | null;
const openSurface = () => {
  const s = surface();
  if (s === null) throw new Error('Presentation_Surface is not open');
  return s;
};
const inSurface = (name: string) => within(openSurface()).getByRole('button', { name }) as HTMLButtonElement;
const autoToggle = () => inSurface('Auto-advance');
const presentedPosition = () => openSurface().querySelector('.sb-present__position')?.textContent;
const presentedText = () => within(openSurface()).getByTestId('scene-text-alt').textContent ?? '';
const playerPosition = () => document.querySelector('.sb-player__position')?.textContent;
const playToggle = () => document.querySelector('.sb-play-button') as HTMLButtonElement;
const appFrame = () => document.querySelector('.sb-app') as HTMLElement;
const noticeArea = () => document.querySelector('.sb-notice-area') as HTMLElement;
const textarea = () => screen.getByLabelText('Transcript') as HTMLTextAreaElement;

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
function press(p: ManualPresenter, key: string, o?: KeyOptions) {
  let e: ReturnType<ManualPresenter['press']> | undefined;
  act(() => {
    e = p.press(key, o);
  });
  return e as ReturnType<ManualPresenter['press']>;
}
const present = () => fireEvent.click(presentButton());
const exitPresentation = () => fireEvent.click(inSurface('Exit presentation'));

/** Runs the shared stage frame clock in 16 ms steps until no frame is pending. */
function settleStage(stage: ManualStage): void {
  let t = stage.now();
  for (let i = 0; i < 2000 && stage.pendingCount() > 0; i++) {
    t += 16;
    act(() => stage.advanceTo(t));
  }
  expect(stage.pendingCount()).toBe(0);
}

/** Runs the stage clock for `ms` in 16 ms steps (frames keep coming while playing). */
function runStage(stage: ManualStage, ms: number): void {
  const end = stage.now() + ms;
  let t = stage.now();
  while (t < end) {
    t = Math.min(end, t + 16);
    act(() => stage.advanceTo(t));
  }
}

/** Gradient and pattern ids count per context; the backing-store scale differs per stage. */
const normalize = (frame: readonly string[]): string =>
  withoutScale(frame)
    .filter((c) => !c.startsWith('createPattern('))
    .map((c) => c.replace(/(Gradient|pattern)#\d+/g, '$1#'))
    .join('\n');
const lastFrame = (stage: ManualStage): string => {
  const frames = framesOf(stage.rec.calls);
  expect(frames.length).toBeGreaterThan(0);
  return normalize(frames[frames.length - 1]);
};

// The Player measures its screen with clientWidth (no ResizeObserver in jsdom); a
// non-zero width lets its canvas stage paint.
let widthDesc: PropertyDescriptor | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  widthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 480 });
});
afterEach(() => {
  if (widthDesc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDesc);
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------

describe('Present_Button (Req 1.1, 1.2, 1.5, 1.6, 11.1)', () => {
  it('shows "Present" with a presentation icon and the name "Present full screen" after the position label', () => {
    setup();
    const btn = presentButton();
    expect(btn.textContent).toBe('Present');
    expect(btn.querySelector('svg')).not.toBeNull();
    expect(btn.disabled).toBe(false);
    const controls = screen.getByRole('group', { name: 'Playback controls' });
    expect(controls.contains(btn)).toBe(true);
    const label = controls.querySelector('.sb-player__position') as HTMLElement;
    expect(label.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // A native button: reachable with Tab and activated by Enter and Space (11.1).
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.tabIndex).toBe(0);
  });

  it('is disabled while the Storyboard has no Scenes', () => {
    const { p } = setup();
    fireEvent.change(textarea(), { target: { value: '' } });
    advance(REGENERATE_DEBOUNCE_MS);
    expect(presentButton().disabled).toBe(true);
    present();
    expect(surface()).toBeNull();
    expect(p.fullscreen?.requests).toHaveLength(0);
  });

  it.each([
    ['wide', { width: 1440, height: 900 }],
    ['medium', { width: 1024, height: 768 }],
    ['compact', { width: 390, height: 844 }],
  ] as const)('is shown and enabled in the %s layout', (mode, size) => {
    setup({ layout: layoutOf(size) });
    expect(appFrame().getAttribute('data-layout')).toBe(mode);
    expect(presentButton().disabled).toBe(false);
    present();
    expect(surface()).not.toBeNull();
  });

  it('typing then clicking Present within 300 ms presents the new text', () => {
    setup();
    fireEvent.change(textarea(), { target: { value: 'Brand new words.' } });
    advance(100);
    present();
    expect(presentedText()).toContain('Brand new words.');
    expect(presentedPosition()).toBe('1 / 1');
  });
});

describe('Present_Button during a Render_Job (Req 1.3)', () => {
  const g = globalThis as { MediaRecorder?: unknown };
  const canvasProto = HTMLCanvasElement.prototype as unknown as { captureStream?: unknown };
  let hadRecorder = false;
  let originalRecorder: unknown;
  beforeEach(() => {
    hadRecorder = 'MediaRecorder' in g;
    originalRecorder = g.MediaRecorder;
    g.MediaRecorder = { isTypeSupported: () => true };
    canvasProto.captureStream = () => ({ getTracks: () => [] });
  });
  afterEach(() => {
    if (hadRecorder) g.MediaRecorder = originalRecorder;
    else delete g.MediaRecorder;
    delete canvasProto.captureStream;
  });

  it('is disabled while a video renders and enabled again after Cancel', async () => {
    const { container } = setup();
    fireEvent.click(screen.getByRole('radio', { name: /video/i }));
    fireEvent.click(container.querySelector('.sb-export-panel__download') as HTMLButtonElement);
    expect(container.querySelector('.sb-render__cancel')).not.toBeNull();
    expect(presentButton().disabled).toBe(true);

    fireEvent.click(container.querySelector('.sb-render__cancel') as HTMLButtonElement);
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(container.querySelector('.sb-render__cancel')).toBeNull();
    expect(presentButton().disabled).toBe(false);
  });
});

describe('Opening the Presentation_Surface (Req 1.4, 2.1, 2.2, 2.8, 4.1, 4.2, 11.2)', () => {
  it('requests fullscreen for the surface before the click handler returns; fireChange enters', () => {
    const { p } = setup();
    const fs = p.fullscreen!;
    let requestsDuringClick = -1;
    const onClick = () => {
      requestsDuringClick = fs.requests.length;
    };
    window.addEventListener('click', onClick);
    try {
      present();
    } finally {
      window.removeEventListener('click', onClick);
    }
    // The window listener runs after React's root listener, still inside the same click.
    expect(requestsDuringClick).toBe(1);
    expect(fs.requests[0]).toBe(openSurface());
    expect(openSurface().getAttribute('data-surface')).toBe('pending');

    act(() => fs.fireChange(openSurface()));
    expect(openSurface().getAttribute('data-surface')).toBe('fullscreen');
  });

  it('opens the Overlay_Surface without a Fullscreen API', () => {
    setup({ presenter: { fullscreen: false } });
    present();
    expect(openSurface().getAttribute('data-surface')).toBe('overlay');
  });

  it('falls back to the Overlay_Surface when the fullscreen request rejects', async () => {
    const { p } = setup();
    present();
    act(() => p.fullscreen!.reject());
    await flush();
    expect(openSurface().getAttribute('data-surface')).toBe('overlay');
  });

  it('is a modal dialog named "Presentation" with focus, over an inert App_Frame and Notice_Area', () => {
    setup();
    expect(appFrame().hasAttribute('inert')).toBe(false);
    expect(noticeArea().hasAttribute('inert')).toBe(false);
    present();
    const s = openSurface();
    expect(s.getAttribute('role')).toBe('dialog');
    expect(s.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(s);
    expect(appFrame().hasAttribute('inert')).toBe(true);
    expect(noticeArea().hasAttribute('inert')).toBe(true);
    expect(appFrame().contains(s)).toBe(false);
  });

  it('starts at the Player current Scene, paused, in manual mode', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(playToggle().getAttribute('aria-label')).toBe('Pause');
    present();
    expect(presentedPosition()).toBe('2 / 4');
    expect(presentedText()).toContain(SCENES[1].text);
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
    expect(autoToggle().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Keyboard and clicker navigation (Req 6.1, 6.3, 6.5, 6.7, 6.8)', () => {
  it('PageDown and PageUp move the Scene and prevent the default; a repeat does nothing; F5 is consumed', () => {
    const { p } = setup();
    present();
    const down = press(p, 'PageDown');
    expect(down.defaultPrevented).toBe(true);
    expect(presentedPosition()).toBe('2 / 4');
    expect(playerPosition()).toBe('2 / 4');

    const repeated = press(p, 'PageDown', { repeat: true });
    expect(presentedPosition()).toBe('2 / 4');
    expect(repeated.defaultPrevented).toBe(true);

    press(p, 'PageDown');
    expect(presentedPosition()).toBe('3 / 4');
    const up = press(p, 'PageUp');
    expect(up.defaultPrevented).toBe(true);
    expect(presentedPosition()).toBe('2 / 4');

    expect(press(p, 'F5').defaultPrevented).toBe(true);
    expect(press(p, 'F5', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(surface()).not.toBeNull();
    expect(presentedPosition()).toBe('2 / 4');
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
  });

  it('after close, ArrowRight is not prevented and does nothing presenter-related', () => {
    const { p } = setup();
    present();
    exitPresentation();
    expect(p.keyListenerCount()).toBe(0);
    expect(press(p, 'ArrowRight').defaultPrevented).toBe(false);
    // A real keydown on the document is not cancelled and leaves the Scene alone.
    expect(fireEvent.keyDown(document, { key: 'ArrowRight' })).toBe(true);
    expect(playerPosition()).toBe('1 / 4');
    expect(surface()).toBeNull();
  });
});

describe('Exiting the presentation (Req 8.1 to 8.6)', () => {
  it('"Exit presentation" leaves fullscreen once and closes once', async () => {
    const { p } = setup();
    const fs = p.fullscreen!;
    present();
    act(() => fs.fireChange(openSurface()));
    exitPresentation();
    expect(surface()).toBeNull();
    expect(fs.exitCalls()).toBe(1);
    expect(document.activeElement).toBe(presentButton());

    // The fake exit fires the fullscreenchange it causes; that second exit event is ignored.
    await flush();
    expect(fs.element()).toBeNull();
    act(() => textarea().focus());
    act(() => fs.fireChange(null));
    expect(press(p, 'Escape').defaultPrevented).toBe(false);
    expect(surface()).toBeNull();
    expect(fs.exitCalls()).toBe(1);
    expect(fs.listenerCount()).toBe(0);
    // A second close would move focus back to the Present_Button.
    expect(document.activeElement).toBe(textarea());
  });

  it('Escape closes the Overlay_Surface', () => {
    const { p } = setup({ presenter: { fullscreen: false } });
    present();
    const e = press(p, 'Escape');
    expect(e.defaultPrevented).toBe(true);
    expect(surface()).toBeNull();
    expect(document.activeElement).toBe(presentButton());
  });

  it('leaving fullscreen (fireChange with no element) closes; Escape is left to the browser', () => {
    const { p } = setup();
    const fs = p.fullscreen!;
    present();
    act(() => fs.fireChange(openSurface()));
    const esc = press(p, 'Escape');
    expect(esc.defaultPrevented).toBe(false);
    expect(surface()).not.toBeNull();

    act(() => fs.fireChange(null));
    expect(surface()).toBeNull();
    expect(fs.exitCalls()).toBe(0);
    act(() => textarea().focus());
    act(() => fs.fireChange(null));
    expect(document.activeElement).toBe(textarea());
  });

  it('returns to the Player paused at the presented Scene, holding its Settled_Frame', () => {
    const { p, stage } = setup();
    present();
    press(p, 'PageDown');
    press(p, 'PageDown');
    expect(presentedPosition()).toBe('3 / 4');
    settleStage(stage);
    const held = lastFrame(stage);

    stage.rec.reset();
    exitPresentation();
    expect(surface()).toBeNull();
    expect(playerPosition()).toBe('3 / 4');
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
    // The Player paints the Settled_Frame once and requests no frames.
    expect(lastFrame(stage)).toBe(held);
    expect(stage.pendingCount()).toBe(0);
    expect(document.activeElement).toBe(presentButton());
    expect(appFrame().hasAttribute('inert')).toBe(false);
    expect(noticeArea().hasAttribute('inert')).toBe(false);
  });
});

describe('Wake_Lock (Req 9.1 to 9.5)', () => {
  it('is requested on open; a rejection shows no notice and is not retried', async () => {
    const { p } = setup();
    const wl = p.wakeLock!;
    const noticesBefore = noticeArea().textContent;
    present();
    expect(wl.requests()).toBe(1);
    act(() => wl.reject());
    await flush();
    expect(noticeArea().textContent).toBe(noticesBefore);
    expect(surface()).not.toBeNull();
    expect(wl.requests()).toBe(1);
  });

  it('is requested again when the page becomes visible after being hidden, and released on close', async () => {
    const { p } = setup();
    const wl = p.wakeLock!;
    present();
    act(() => wl.grant());
    await flush();
    expect(wl.held()).toBe(true);

    act(() => {
      p.setVisible(false);
      wl.browserRelease();
    });
    await flush();
    expect(wl.requests()).toBe(1);
    act(() => p.setVisible(true));
    expect(wl.requests()).toBe(2);
    act(() => wl.grant());
    await flush();
    expect(wl.held()).toBe(true);

    exitPresentation();
    await flush();
    expect(wl.held()).toBe(false);
    expect(wl.releases()).toBe(1);
  });

  it('asks at most once more after a browser release while visible', async () => {
    const { p } = setup();
    const wl = p.wakeLock!;
    present();
    act(() => wl.grant());
    await flush();
    act(() => wl.browserRelease());
    await flush();
    expect(wl.requests()).toBe(2);
    act(() => wl.grant());
    await flush();
    act(() => wl.browserRelease());
    await flush();
    expect(wl.requests()).toBe(2);
    expect(wl.pendingRequests()).toBe(0);
  });
});

describe('Auto-advance (Req 5.1 to 5.7)', () => {
  it('plays the Scenes with their Exit_Phases, and turning it off pauses', () => {
    const { stage } = setup();
    present();
    expect(autoToggle().getAttribute('aria-pressed')).toBe('false');
    settleStage(stage);
    const settled = lastFrame(stage);

    fireEvent.click(autoToggle());
    expect(autoToggle().getAttribute('aria-pressed')).toBe('true');
    expect(playToggle().getAttribute('aria-label')).toBe('Pause');

    // The stage runs on to the end of the Scene: the Exit_Phase changes the picture.
    stage.rec.reset();
    runStage(stage, DURATIONS[0]);
    expect(lastFrame(stage)).not.toBe(settled);

    advance(DURATIONS[0]);
    expect(presentedPosition()).toBe('2 / 4');
    expect(autoToggle().getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(autoToggle());
    expect(autoToggle().getAttribute('aria-pressed')).toBe('false');
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
    advance(20000);
    expect(presentedPosition()).toBe('2 / 4');
  });

  it('a hidden page turns it off', () => {
    const { p } = setup();
    present();
    fireEvent.click(autoToggle());
    expect(autoToggle().getAttribute('aria-pressed')).toBe('true');
    act(() => p.setVisible(false));
    expect(autoToggle().getAttribute('aria-pressed')).toBe('false');
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
    advance(20000);
    expect(presentedPosition()).toBe('1 / 4');
  });

  it('the end of the last Scene returns to manual on the last Scene', () => {
    const { p } = setup();
    present();
    press(p, 'End');
    expect(presentedPosition()).toBe('4 / 4');
    fireEvent.click(autoToggle());
    expect(autoToggle().getAttribute('aria-pressed')).toBe('true');
    advance(DURATIONS[3]);
    expect(autoToggle().getAttribute('aria-pressed')).toBe('false');
    expect(presentedPosition()).toBe('4 / 4');
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
  });

  it('a second presentation starts in manual', () => {
    setup();
    present();
    fireEvent.click(autoToggle());
    expect(autoToggle().getAttribute('aria-pressed')).toBe('true');
    exitPresentation();
    present();
    expect(autoToggle().getAttribute('aria-pressed')).toBe('false');
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
  });
});

describe('Interaction with the rest of the app (Req 10.1 to 10.3, 10.6, 10.7)', () => {
  it('applies a launch queue intent only after the presentation closes', () => {
    const consumers: Array<(p: LaunchParamsLike) => void> = [];
    const deliver = (targetURL: string) =>
      act(() => {
        for (const c of consumers) c({ targetURL });
      });
    setup({
      pwa: { launch: { initialSearch: '', replaceSearch: () => {}, launchQueue: { setConsumer: (f) => void consumers.push(f) } } },
    });
    deliver(ORIGIN); // the initial delivery, no params
    present();
    deliver(`${ORIGIN}?text=Queued%20words.`);
    expect(textarea().value).toBe(TRANSCRIPT);
    expect(screen.queryByText('Replace your current transcript?')).toBeNull();
    expect(surface()).not.toBeNull();

    exitPresentation();
    expect(screen.queryByText('Replace your current transcript?')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Replace', hidden: true }));
    expect(textarea().value).toBe('Queued words.');
  });

  it('disables the update Reload button while presenting', () => {
    let callbacks: SwCallbacks | null = null;
    const registerSW = ((o: SwCallbacks) => {
      callbacks = o;
      return async () => {};
    }) as unknown as RegisterSW;
    setup({ pwa: { sw: { isProduction: true, supported: true, registerSW } } });
    act(() => callbacks!.onNeedRefresh());
    const reload = () => screen.getByRole('button', { name: 'Reload' }) as HTMLButtonElement;
    expect(reload().disabled).toBe(false);
    present();
    expect(reload().disabled).toBe(true);
    exitPresentation();
    expect(reload().disabled).toBe(false);
  });

  it('keeps an open scene editor and its draft; the stage shows the saved text', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
    const field = () => screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement;
    fireEvent.change(field(), { target: { value: 'Unsaved draft text' } });
    present();
    expect(presentedText()).toContain(SCENES[0].text);
    expect(presentedText()).not.toContain('Unsaved draft text');
    exitPresentation();
    expect(field().value).toBe('Unsaved draft text');
  });

  it('leaves the Saved_Work byte-identical', () => {
    const { p, storage } = setup();
    advance(1000);
    const before = storage.getItem(SAVED_WORK_KEY);
    expect(before).not.toBeNull();

    present();
    press(p, 'PageDown');
    fireEvent.click(autoToggle());
    advance(DURATIONS[1]);
    fireEvent.click(autoToggle());
    press(p, 'End');
    exitPresentation();
    advance(1000);
    expect(storage.getItem(SAVED_WORK_KEY)).toBe(before);
  });
});

describe('Medium layout with the Side_Switch (compact-layout Req 10.6, 10.7)', () => {
  const MEDIUM = { width: 1024, height: 768 } as const;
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

  it.each([
    ['Scenes', 'the Escape key on the Overlay_Surface', false],
    ['Transcript', 'the exit button in fullscreen', true],
  ] as const)(
    'with the %s side view, closing with %s keeps the side view and focuses the Present_Button',
    (side, _how, fullscreen) => {
      const { p } = setup({ layout: layoutOf(MEDIUM), presenter: { fullscreen } });
      expect(appFrame().getAttribute('data-layout')).toBe('medium');
      fireEvent.click(sideTab(side));
      expect(sideTab(side).getAttribute('aria-selected')).toBe('true');
      const before = sideView();

      present();
      if (fullscreen) act(() => p.fullscreen!.fireChange(openSurface()));
      expect(appFrame().hasAttribute('inert')).toBe(true);
      expect(appFrame().contains(sideSwitch())).toBe(true);
      expect(sideSwitch().closest('[inert]')).not.toBeNull();
      expect(appFrame().contains(openSurface())).toBe(false);

      if (fullscreen) exitPresentation();
      else press(p, 'Escape');
      expect(surface()).toBeNull();
      expect(document.activeElement).toBe(presentButton());
      expect(sideSwitch().closest('[inert]')).toBeNull();
      expect(sideView()).toEqual(before);
    },
  );
});
