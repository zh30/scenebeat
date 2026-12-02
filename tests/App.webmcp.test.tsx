// Feature: scenebeat-webmcp — App wiring of the Agent_Tools (task 9.1)
// Requirements 1.3, 1.4, 1.7, 1.9, 5.2 to 5.5, 6.7, 6.8, 7.2 to 7.6, 7.9, 7.11, 8.6, 8.9,
// 9.1, 9.2, 9.4, 9.5, 10.1 to 10.5, 11.1 to 11.6, 12.1 to 12.5, 13.2, 13.3, 13.5,
// 14.1 to 14.5, 16.6.
// The full App with a fake Model_Context (tests/manualModelContext.ts), fake PresenterDeps
// (tests/manualPresenter.ts), fake StageDeps (tests/manualStage.ts), fake PwaDeps, and fake
// LayoutDeps. The video tests install fake browser render APIs (2D context, captureStream,
// MediaRecorder, requestAnimationFrame), from which the Export_Panel builds its default
// RenderDeps: App has no RenderDeps prop.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../src/components/App';
import { AGENT_REPLACE_MESSAGE } from '../src/components/ConfirmReplaceDialog';
import { DEFAULT_ASPECT_RATIO } from '../src/core/aspectRatio';
import { buildStoryboard } from '../src/core/buildStoryboard';
import { totalDuration, videoLengthSeconds } from '../src/core/framePlan';
import { PANELS } from '../src/core/panelState';
import { SAVED_WORK_KEY, serializeWork, type ExportFormat } from '../src/core/savedWork';
import type { ValidationError } from '../src/core/types';
import { TOOL_NAMES, type ToolName } from '../src/core/webmcpTools';
import { SAMPLE_TRANSCRIPT } from '../src/data/sampleTranscript';
import { defaultLayoutDeps, type LayoutDeps } from '../src/layout/deps';
import { defaultPwaDeps, type PwaDeps } from '../src/pwa/deps';
import type { LaunchParamsLike } from '../src/pwa/launch';
import { createMemoryStorage, type StorageLike } from '../src/pwa/storage';
import { createManualModelContext, type ManualModelContext } from './manualModelContext';
import { createManualPresenter, type ManualPresenter, type ManualPresenterOptions } from './manualPresenter';
import { createManualStage } from './manualStage';

// App has no `validate` prop, so the Export_Panel's default validator is replaced here by a
// pass-through that a test can switch to a failing one.
const validateHook = vi.hoisted(() => ({ fail: null as ((v: unknown) => ValidationError[]) | null }));
vi.mock('../src/core/validate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/core/validate')>();
  return {
    ...actual,
    validateStoryboard: (v: unknown) =>
      validateHook.fail !== null ? validateHook.fail(v) : actual.validateStoryboard(v),
  };
});

const TRANSCRIPT = 'Alpha bravo. Charlie delta. Echo foxtrot. Golf hotel.';
const SCENES = buildStoryboard(TRANSCRIPT).scenes;
const DURATIONS = SCENES.map((s) => s.durationMs);
const ORIGIN = 'https://example.test/';
const DIALOG_TITLE = 'Replace your current transcript?';
const LAUNCH_MESSAGE = 'Your current transcript and scene edits will be replaced.';

type Result = { ok: boolean; error?: { code: string; message: string } } & Record<string, unknown>;

// ---------------------------------------------------------------------------
// Harness

function storageWith(transcript: string, exportFormat: ExportFormat = 'subtitles'): StorageLike {
  const storage = createMemoryStorage();
  storage.setItem(
    SAVED_WORK_KEY,
    serializeWork({
      transcript,
      overrides: {},
      aspectRatio: DEFAULT_ASPECT_RATIO,
      exportFormat,
      subtitleFormat: 'srt',
    }),
  );
  return storage;
}

function layoutOf(kind: 'compact' | 'medium'): LayoutDeps {
  const base = defaultLayoutDeps();
  const size = kind === 'compact' ? { width: 390, height: 844 } : { width: 1024, height: 768 };
  return { ...base, viewport: { ...base.viewport, layoutSize: () => ({ ...size }) } };
}

interface MountOptions {
  transcript?: string;
  exportFormat?: ExportFormat;
  layout?: 'compact' | 'medium';
  presenter?: ManualPresenterOptions;
  initialSearch?: string;
  launchQueue?: boolean;
  /** Pass the fake Model_Context as the `webmcp` prop (default true). */
  webmcp?: boolean;
  strict?: boolean;
}

interface Mount {
  mc: ManualModelContext;
  p: ManualPresenter;
  storage: StorageLike;
  /** Delivers launch params to the launch queue consumers, as Chromium does. */
  deliver(targetURL: string): void;
  unmount(): void;
}

function mount(opts: MountOptions = {}): Mount {
  const mc = createManualModelContext();
  const p = createManualPresenter(opts.presenter);
  const stage = createManualStage();
  const storage = storageWith(opts.transcript ?? TRANSCRIPT, opts.exportFormat);
  const consumers: Array<(lp: LaunchParamsLike) => void> = [];
  const pwa: PwaDeps = {
    ...defaultPwaDeps(),
    storage,
    launch: {
      initialSearch: opts.initialSearch ?? '',
      replaceSearch: () => {},
      ...(opts.launchQueue ? { launchQueue: { setConsumer: (f) => void consumers.push(f) } } : {}),
    },
  };
  const app = (
    <App
      pwa={pwa}
      layout={layoutOf(opts.layout ?? 'medium')}
      stage={stage.deps}
      presenter={p.deps}
      webmcp={opts.webmcp === false ? undefined : { modelContext: mc.context }}
    />
  );
  const { unmount } = render(opts.strict ? <StrictMode>{app}</StrictMode> : app);
  return {
    mc,
    p,
    storage,
    deliver: (targetURL) =>
      act(() => {
        for (const c of consumers) c({ targetURL });
      }),
    unmount,
  };
}

const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

/** Calls a tool and waits for its result. */
async function call(m: Mount, name: ToolName, input: unknown = {}, signal?: AbortSignal): Promise<Result> {
  let out: unknown;
  await act(async () => {
    out = await m.mc.call(name, input, signal);
  });
  return out as Result;
}

const PENDING = Symbol('pending');

/** Starts a tool call that is expected to wait (a confirmation or a fullscreen request). */
async function begin(m: Mount, name: ToolName, input: unknown = {}, signal?: AbortSignal) {
  let settled: Result | typeof PENDING = PENDING;
  let promise!: Promise<Result>;
  await act(async () => {
    promise = m.mc.call(name, input, signal).then((r) => (settled = r as Result));
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
  return { promise, result: () => settled };
}

/** A valid input for every tool. */
const VALID_INPUT: Record<ToolName, unknown> = {
  get_storyboard: {},
  get_settings: {},
  get_status: {},
  set_transcript: { text: 'Other words.' },
  load_sample: {},
  clear_transcript: {},
  set_scene_template: { index: 0, template: 'quote' },
  set_scene_text: { index: 0, text: 'New words.' },
  reset_scene: { index: 0 },
  set_aspect_ratio: { ratio: '9:16' },
  select_scene: { index: 1 },
  play: {},
  pause: {},
  start_presentation: {},
  stop_presentation: {},
  export_subtitles: {},
  export_storyboard_json: {},
  start_video_export: {},
  cancel_video_export: {},
};
const READ_TOOLS: readonly ToolName[] = ['get_storyboard', 'get_settings', 'get_status'];

const textarea = () => document.querySelector('[data-panel="transcript"] textarea') as HTMLTextAreaElement;
const panel = (id: string) => document.querySelector(`[data-panel="${id}"]`) as HTMLElement;
/** Which Panels are inert, plus the selected tab: the visible Active_Panel state. */
const panelView = () => ({
  inert: PANELS.map((id) => `${id}:${panel(id).hasAttribute('inert')}`),
  tab: screen.queryByRole('tab', { selected: true })?.textContent ?? null,
});
const dialog = () => screen.queryByRole('dialog', { hidden: true, name: DIALOG_TITLE });
const dialogButton = (name: 'Replace' | 'Keep current') =>
  screen.getByRole('button', { name, hidden: true }) as HTMLButtonElement;
const row = (n: number) => document.querySelectorAll('.sb-list__item')[n - 1] as HTMLLIElement;
const rowSelect = (n: number) => row(n).querySelector('.sb-list__row') as HTMLButtonElement;
const presentButton = () => screen.getByRole('button', { name: 'Present full screen' }) as HTMLButtonElement;
const surface = () => screen.queryByRole('dialog', { name: 'Presentation' }) as HTMLElement | null;
const playToggle = () => document.querySelector('.sb-play-button') as HTMLButtonElement;
const downloadTab = () => screen.getByRole('tab', { name: /^Download/ });
/** useId values count per page, so two mounts differ only in them. */
const withoutIds = (html: string) => html.replace(/:r[0-9a-z]+:/g, ':id:');

// Downloads: URL.createObjectURL and the anchor click, recorded.
interface Download {
  blob: Blob;
  name: string;
}
let downloads: Download[];
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
  downloads = [];
  let lastBlob: Blob | null = null;
  URL.createObjectURL = ((blob: Blob) => {
    lastBlob = blob;
    return 'blob:scenebeat-test';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (lastBlob !== null) downloads.push({ blob: lastBlob, name: this.download });
  });
  validateHook.fail = null;
});

afterEach(() => {
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------

describe('Registration (Req 1.3, 1.4, 1.7)', () => {
  it('registers the 19 tools once, in catalog order, with one signal of the mount', () => {
    const m = mount();
    expect(m.mc.toolNames()).toEqual([...TOOL_NAMES]);
    expect(m.mc.registrations).toHaveLength(19);
    expect(m.mc.registrations.every((r) => r.outcome === 'registered')).toBe(true);
    const signal = m.mc.registrations[0].options?.signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(m.mc.registrations.every((r) => r.options?.signal === signal)).toBe(true);
    expect(signal?.aborted).toBe(false);
    expect(m.mc.waitPromises).toHaveLength(1);
  });

  it('unregisters every tool on unmount', () => {
    const m = mount();
    const signal = m.mc.registrations[0].options?.signal;
    m.unmount();
    expect(signal?.aborted).toBe(true);
    expect(m.mc.toolNames()).toEqual([]);
  });

  it('registers nothing without the prop, even when the page has a modelContext', () => {
    const mc = createManualModelContext();
    const doc = document as Document & { modelContext?: unknown };
    doc.modelContext = mc.context;
    try {
      mount({ webmcp: false });
      expect(mc.registrations).toHaveLength(0);
      expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
    } finally {
      delete doc.modelContext;
    }
  });

  it('leaves 19 working tools after a StrictMode double mount', async () => {
    const m = mount({ strict: true });
    expect(m.mc.toolNames()).toEqual([...TOOL_NAMES]);
    const status = await call(m, 'get_status');
    expect(status).toMatchObject({ ok: true, scene_count: 4, current_index: 0 });
    m.unmount();
    expect(m.mc.toolNames()).toEqual([]);
  });
});

describe('Freshness (Req 1.9, 6.7, 6.8, 7.9)', () => {
  it('set_transcript then get_storyboard in the same tick shows the new scenes', async () => {
    const m = mount({ transcript: '' });
    let set: unknown;
    let read: unknown;
    await act(async () => {
      const a = m.mc.call('set_transcript', { text: 'One here. Two here. Three here.' });
      const b = m.mc.call('get_storyboard', {});
      [set, read] = await Promise.all([a, b]);
    });
    expect(set).toEqual({ ok: true, changed: true, status: 'replaced', scene_count: 3 });
    const page = read as Result;
    expect(page.scene_count).toBe(3);
    expect((page.scenes as Array<{ text: string }>).map((s) => s.text)).toEqual([
      'One here.',
      'Two here.',
      'Three here.',
    ]);
    expect(page.next_start).toBeNull();
  });

  it('a typed change followed at once by get_status shows the rebuilt scene count, with no panel or focus change', async () => {
    const m = mount({ layout: 'compact' });
    fireEvent.change(textarea(), { target: { value: 'Uno dos. Tres cuatro.' } });
    const view = panelView();
    const focused = document.activeElement;
    const status = await call(m, 'get_status');
    expect(status).toMatchObject({ ok: true, scene_count: 2, current_index: 0, playing: false });
    expect(document.querySelectorAll('.sb-list__item')).toHaveLength(2);
    const page = await call(m, 'get_storyboard', { limit: 1 });
    expect(page).toMatchObject({ scene_count: 2, start: 0, next_start: 1 });
    expect(panelView()).toEqual(view);
    expect(document.activeElement).toBe(focused);
  });
});

describe('Scene edits match the UI (Req 8.6, 14.1 to 14.3)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  type Kind = 'template' | 'text' | 'reset';

  async function scenario(kind: Kind, via: 'tool' | 'ui') {
    const m = mount();
    // The same starting point in both runs: scene 2 is current and playing.
    fireEvent.click(rowSelect(2));
    if (kind === 'reset') {
      fireEvent.change(screen.getByLabelText('Template for scene 2'), { target: { value: 'quote' } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(playToggle().getAttribute('aria-label')).toBe('Pause');

    let result: Result | null = null;
    if (via === 'tool') {
      if (kind === 'template') result = await call(m, 'set_scene_template', { index: 1, template: 'quote' });
      if (kind === 'text') result = await call(m, 'set_scene_text', { index: 1, text: 'Brand new line.' });
      if (kind === 'reset') result = await call(m, 'reset_scene', { index: 1, expected_text: SCENES[1].text });
    } else if (kind === 'template') {
      fireEvent.change(screen.getByLabelText('Template for scene 2'), { target: { value: 'quote' } });
    } else if (kind === 'text') {
      fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 2' }));
      fireEvent.change(screen.getByLabelText('Text of scene 2'), { target: { value: 'Brand new line.' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save text of scene 2' }));
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Reset scene 2 to automatic' }));
    }

    const status = await call(m, 'get_status');
    const rowHtml = row(2).outerHTML;
    const edited = row(2).querySelector('.sb-list__edited')?.textContent ?? null;
    const exported = await call(m, 'export_storyboard_json');
    expect(exported.ok).toBe(true);
    const json = JSON.parse(await downloads[downloads.length - 1].blob.text()) as Record<string, unknown>;
    delete json.createdAt;
    act(() => {
      vi.advanceTimersByTime(500);
    });
    const saved = m.storage.getItem(SAVED_WORK_KEY);
    m.unmount();
    return { result, status, rowHtml, edited, json, saved };
  }

  it.each<[Kind, string | null]>([
    ['template', 'Edited'],
    ['text', 'Edited'],
    ['reset', null],
  ])('%s: same row, Edited marker, exported JSON, playback, and Saved_Work as the UI', async (kind, marker) => {
    const ui = await scenario(kind, 'ui');
    const tool = await scenario(kind, 'tool');
    expect(tool.rowHtml).toBe(ui.rowHtml);
    expect(tool.edited).toBe(marker);
    expect(ui.edited).toBe(marker);
    expect(tool.json).toEqual(ui.json);
    // Playback paused and the Current_Scene kept (Req 8.6).
    expect(tool.status).toMatchObject({ playing: false, current_index: 1 });
    expect(tool.status).toEqual(ui.status);
    // Saved_Work is written 500 ms after the change, with the same content (Req 14.2).
    expect(tool.saved).not.toBeNull();
    expect(tool.saved).toBe(ui.saved);

    const scene = (tool.json.scenes as Array<Record<string, unknown>>)[1];
    expect(tool.result).toEqual({
      ok: true,
      changed: true,
      index: 1,
      template: scene.template,
      template_source: scene.templateSource,
      duration_ms: scene.durationMs,
      edited: marker !== null,
    });
    if (kind === 'text') expect(scene.text).toBe('Brand new line.');
  });
});

describe('Tool_Gate in the running app (Req 5.2 to 5.5)', () => {
  it('an open scene editor blocks set_scene_text with editing and allows pause and export_subtitles', async () => {
    const m = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
    const field = screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'My unsaved draft.' } });

    expect(await call(m, 'get_status')).toMatchObject({ editing: true });
    const blocked = await call(m, 'set_scene_text', { index: 0, text: 'Agent text.' });
    expect(blocked.error?.code).toBe('editing');
    expect(await call(m, 'pause')).toEqual({ ok: true, changed: false, current_index: 0, playing: false });
    const exported = await call(m, 'export_subtitles');
    expect(exported).toMatchObject({ ok: true, changed: true, format: 'srt', cue_count: 4 });
    expect(downloads).toHaveLength(1);
    // The draft is kept.
    expect((screen.getByLabelText('Text of scene 1') as HTMLTextAreaElement).value).toBe('My unsaved draft.');
  });

  it('Presenter_Mode blocks every Write_Tool but stop_presentation (and cancel_video_export)', async () => {
    const m = mount({ presenter: { fullscreen: false } });
    fireEvent.click(presentButton());
    expect(surface()).not.toBeNull();
    for (const name of TOOL_NAMES) {
      if (name === 'stop_presentation') continue;
      const r = await call(m, name, VALID_INPUT[name]);
      if (READ_TOOLS.includes(name)) expect(r.ok, name).toBe(true);
      else if (name === 'cancel_video_export') expect(r, name).toEqual({ ok: true, changed: false });
      else expect(r.error?.code, name).toBe('presenting');
    }
    expect(textarea().value).toBe(TRANSCRIPT);
    expect(surface()).not.toBeNull();
    expect(await call(m, 'stop_presentation')).toEqual({ ok: true, changed: true });
    expect(surface()).toBeNull();
  });

  it('a launch Replace_Confirmation blocks writes with confirmation_pending', async () => {
    const m = mount({ initialSearch: '?text=Shared%20line.' });
    expect(dialog()).not.toBeNull();
    for (const name of TOOL_NAMES) {
      const r = await call(m, name, VALID_INPUT[name]);
      if (READ_TOOLS.includes(name)) expect(r.ok, name).toBe(true);
      else if (name === 'stop_presentation' || name === 'cancel_video_export')
        expect(r, name).toEqual({ ok: true, changed: false });
      else expect(r.error?.code, name).toBe('confirmation_pending');
    }
    expect(await call(m, 'get_status')).toMatchObject({ confirmation_open: true });
    expect(textarea().value).toBe(TRANSCRIPT);
    expect(downloads).toHaveLength(0);
    // The launch dialog still shows its own message.
    expect(within(dialog()!).getByText(LAUNCH_MESSAGE)).not.toBeNull();
  });
});

describe('Agent_Confirmation (Req 7.2 to 7.6, 7.11, 13.2, 13.5, 14.4, 14.5)', () => {
  it('shows the agent message, the title, and both buttons; Replace returns replaced', async () => {
    const m = mount({ layout: 'compact' });
    const view = panelView();
    const call1 = await begin(m, 'set_transcript', { text: 'Agent words here. Second agent line.' });
    expect(call1.result()).toBe(PENDING);
    const d = dialog();
    expect(d).not.toBeNull();
    expect(within(d!).getByText(DIALOG_TITLE)).not.toBeNull();
    expect(within(d!).getByText(AGENT_REPLACE_MESSAGE)).not.toBeNull();
    expect(within(d!).queryByText(LAUNCH_MESSAGE)).toBeNull();
    expect(dialogButton('Replace')).not.toBeNull();
    expect(dialogButton('Keep current')).not.toBeNull();
    expect(await call(m, 'get_status')).toMatchObject({ confirmation_open: true });

    fireEvent.click(dialogButton('Replace'));
    await flush();
    expect(call1.result()).toEqual({ ok: true, changed: true, status: 'replaced', scene_count: 2 });
    expect(dialog()).toBeNull();
    expect(textarea().value).toBe('Agent words here. Second agent line.');
    expect(document.querySelectorAll('.sb-list__item')).toHaveLength(2);
    expect(panelView()).toEqual(view);
    expect(document.activeElement).not.toBe(textarea());
  });

  it('"Keep current" returns user_declined and keeps the text', async () => {
    const m = mount();
    const c = await begin(m, 'set_transcript', { text: 'Agent words.' });
    fireEvent.click(dialogButton('Keep current'));
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'user_declined' } });
    expect(dialog()).toBeNull();
    expect(textarea().value).toBe(TRANSCRIPT);
  });

  it('Escape returns user_declined and keeps the text', async () => {
    const m = mount();
    const c = await begin(m, 'load_sample');
    const d = dialog()!;
    if (d.tagName === 'DIALOG') fireEvent(d, new Event('cancel', { cancelable: true }));
    else fireEvent.keyDown(d, { key: 'Escape' });
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'user_declined' } });
    expect(dialog()).toBeNull();
    expect(textarea().value).toBe(TRANSCRIPT);
  });

  it('a Launch_Intent while open returns superseded and shows the launch dialog', async () => {
    const m = mount({ launchQueue: true });
    m.deliver(ORIGIN); // the initial delivery, no params
    const c = await begin(m, 'set_transcript', { text: 'Agent words.' });
    expect(within(dialog()!).getByText(AGENT_REPLACE_MESSAGE)).not.toBeNull();

    m.deliver(`${ORIGIN}?text=Launch%20words.`);
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'superseded' } });
    expect(within(dialog()!).getByText(LAUNCH_MESSAGE)).not.toBeNull();
    expect(textarea().value).toBe(TRANSCRIPT);
    fireEvent.click(dialogButton('Replace'));
    expect(textarea().value).toBe('Launch words.');
  });

  it('an aborted signal closes the dialog and returns aborted', async () => {
    const m = mount();
    const controller = new AbortController();
    const c = await begin(m, 'set_transcript', { text: 'Agent words.' }, controller.signal);
    expect(dialog()).not.toBeNull();
    act(() => controller.abort());
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'aborted' } });
    expect(dialog()).toBeNull();
    expect(textarea().value).toBe(TRANSCRIPT);
    expect(await call(m, 'get_status')).toMatchObject({ confirmation_open: false });
  });

  it('an already aborted signal returns aborted without opening the dialog', async () => {
    const m = mount();
    const controller = new AbortController();
    controller.abort();
    const r = await call(m, 'set_transcript', { text: 'Agent words.' }, controller.signal);
    expect(r).toMatchObject({ ok: false, error: { code: 'aborted' } });
    expect(dialog()).toBeNull();
  });

  it('unmount returns aborted', async () => {
    const m = mount();
    const c = await begin(m, 'clear_transcript');
    expect(dialog()).not.toBeNull();
    m.unmount();
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'aborted' } });
  });

  it('clear_transcript with Replace takes the Clear path without focusing the Transcript_Input', async () => {
    const m = mount({ layout: 'compact' });
    const view = panelView();
    const c = await begin(m, 'clear_transcript');
    fireEvent.click(dialogButton('Replace'));
    await flush();
    expect(c.result()).toEqual({ ok: true, changed: true, status: 'replaced', scene_count: 0 });
    expect(textarea().value).toBe('');
    expect(m.storage.getItem(SAVED_WORK_KEY)).toBeNull();
    expect(panelView()).toEqual(view);
    expect(document.activeElement).not.toBe(textarea());
  });

  it('load_sample over a different transcript asks; Replace loads the sample', async () => {
    const m = mount({ layout: 'compact' });
    const view = panelView();
    const c = await begin(m, 'load_sample');
    fireEvent.click(dialogButton('Replace'));
    await flush();
    expect(c.result()).toMatchObject({ ok: true, changed: true, status: 'replaced' });
    expect(textarea().value).toBe(SAMPLE_TRANSCRIPT);
    expect(panelView()).toEqual(view);
    expect(document.activeElement).not.toBe(textarea());
  });

  it('applies directly into an empty transcript and reports unchanged for the same text', async () => {
    const m = mount({ transcript: '', layout: 'compact' });
    const view = panelView();
    const focused = document.activeElement;
    const r = await call(m, 'set_transcript', { text: 'Fresh words.' });
    expect(r).toEqual({ ok: true, changed: true, status: 'replaced', scene_count: 1 });
    expect(dialog()).toBeNull();
    expect(textarea().value).toBe('Fresh words.');
    expect(await call(m, 'set_transcript', { text: 'Fresh words.' })).toEqual({
      ok: true,
      changed: false,
      status: 'unchanged',
      scene_count: 1,
    });
    expect(panelView()).toEqual(view);
    expect(document.activeElement).toBe(focused);
  });
});

describe('Aspect ratio and playback tools (Req 9.1, 9.2, 9.4, 9.5)', () => {
  it('act as the selector, the row, and Play/Pause, without panel or focus changes', async () => {
    const m = mount({ layout: 'compact' });
    const view = panelView();
    const focused = document.activeElement;
    expect(await call(m, 'set_aspect_ratio', { ratio: '9:16' })).toEqual({
      ok: true,
      changed: true,
      aspect_ratio: '9:16',
    });
    expect(await call(m, 'get_settings')).toMatchObject({ aspect_ratio: '9:16' });
    expect(await call(m, 'select_scene', { index: 2 })).toEqual({
      ok: true,
      changed: true,
      current_index: 2,
      playing: false,
    });
    expect(row(3).getAttribute('data-current')).toBe('true');
    expect(await call(m, 'play')).toEqual({ ok: true, changed: true, current_index: 2, playing: true });
    expect(playToggle().getAttribute('aria-label')).toBe('Pause');
    expect(await call(m, 'pause')).toEqual({ ok: true, changed: true, current_index: 2, playing: false });
    expect(playToggle().getAttribute('aria-label')).toBe('Play');
    expect(panelView()).toEqual(view);
    expect(document.activeElement).toBe(focused);
  });
});

// Feature: scenebeat-compact-layout (task 5.6), Requirements 10.1, 10.4, 19.3.
describe('Medium Side_View and agent tools (compact-layout Req 10.1, 10.4, 19.3)', () => {
  type Side = 'transcript' | 'scenes';
  const sideTab = (side: Side) => document.getElementById(`sb-side-tab-${side}`) as HTMLButtonElement;
  const switchState = () =>
    [...document.querySelectorAll('.sb-side-switch [role="tab"]')].map(
      (t) => `${t.id}:${t.getAttribute('aria-selected')}`,
    );

  async function runTools(m: Mount) {
    const select = await call(m, 'select_scene', { index: 2 });
    const text = await call(m, 'set_scene_text', { index: 1, text: 'Agent new line.' });
    const status = await call(m, 'get_status');
    return { select, text, status };
  }

  async function compactResults() {
    const m = mount({ layout: 'compact' });
    const out = await runTools(m);
    m.unmount();
    return out;
  }

  it.each<Side>(['scenes', 'transcript'])(
    'with the %s Side_View, select_scene and set_scene_text match compact and change neither the Side_View nor focus',
    async (side) => {
      const expected = await compactResults();
      const m = mount({ layout: 'medium' });
      expect(document.querySelector('.sb-side-switch')).not.toBeNull();
      fireEvent.click(sideTab(side));
      expect(sideTab(side).getAttribute('aria-selected')).toBe('true');
      // A real focus target inside the shown Side_View.
      act(() => {
        if (side === 'transcript') textarea().focus();
        else rowSelect(1).focus();
      });
      const focused = document.activeElement;
      expect(focused).not.toBe(document.body);
      const before = switchState();
      const view = panelView();

      const got = await runTools(m);
      expect(got).toEqual(expected);
      expect(got.text).toMatchObject({ ok: true, changed: true, index: 1 });
      expect(row(3).getAttribute('data-current')).toBe('true');
      expect(switchState()).toEqual(before);
      expect(panelView()).toEqual(view);
      expect(document.activeElement).toBe(focused);
    },
  );

  it('an Inline_Editor open in the hidden Scenes_Panel keeps the Tool_Gate at editing', async () => {
    const m = mount({ layout: 'medium' });
    expect(sideTab('scenes').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
    fireEvent.change(screen.getByLabelText('Text of scene 1'), { target: { value: 'My unsaved draft.' } });
    fireEvent.click(sideTab('transcript'));
    expect(sideTab('transcript').getAttribute('aria-selected')).toBe('true');
    expect(panel('scenes').hasAttribute('inert')).toBe(true);

    expect(await call(m, 'get_status')).toMatchObject({ editing: true });
    const blocked = await call(m, 'set_scene_text', { index: 0, text: 'Agent text.' });
    expect(blocked.error?.code).toBe('editing');
    expect((await call(m, 'set_transcript', { text: 'Other words.' })).error?.code).toBe('editing');
    expect(textarea().value).toBe(TRANSCRIPT);
    expect(sideTab('transcript').getAttribute('aria-selected')).toBe('true');
    const field = panel('scenes').querySelector('textarea') as HTMLTextAreaElement;
    expect(field.value).toBe('My unsaved draft.');
  });
});

describe('Exports match the Export_Panel (Req 11.1 to 11.6)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 31, 13, 5, 9));
  });

  const downloadButton = () => document.querySelector('.sb-export-panel__download') as HTMLButtonElement;

  it('export_subtitles gives the same file as Download subtitles and keeps the Download_Choices', async () => {
    const m = mount();
    fireEvent.click(downloadButton());
    expect(downloads).toHaveLength(1);
    const ui = downloads[0];

    const r = await call(m, 'export_subtitles');
    expect(r).toEqual({ ok: true, changed: true, file_name: ui.name, format: 'srt', cue_count: 4 });
    expect(downloads).toHaveLength(2);
    const tool = downloads[1];
    expect(tool.name).toBe(ui.name);
    expect(tool.blob.type).toBe(ui.blob.type);
    expect(await tool.blob.text()).toBe(await ui.blob.text());

    // Another format through the tool leaves the panel's choice alone.
    const vtt = await call(m, 'export_subtitles', { format: 'vtt' });
    expect(vtt).toMatchObject({ ok: true, format: 'vtt', file_name: 'scenebeat-subtitles-20261031-130509.vtt' });
    expect(downloads[2].blob.type).toBe('text/vtt');
    expect(await call(m, 'get_settings')).toMatchObject({ export_format: 'subtitles', subtitle_format: 'srt' });
    expect((screen.getByRole('radio', { name: /SRT/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('export_storyboard_json gives the same file as Download storyboard', async () => {
    const m = mount({ exportFormat: 'storyboard-json' });
    const r = await call(m, 'export_storyboard_json');
    expect(r).toEqual({
      ok: true,
      changed: true,
      file_name: 'scenebeat-storyboard-20261031-130509.json',
      scene_count: 4,
    });
    fireEvent.click(downloadButton());
    expect(downloads).toHaveLength(2);
    const [tool, ui] = downloads;
    expect(tool.name).toBe(ui.name);
    expect(tool.blob.type).toBe('application/json');
    expect(tool.blob.type).toBe(ui.blob.type);
    expect(await tool.blob.text()).toBe(await ui.blob.text());
    expect(await call(m, 'get_settings')).toMatchObject({ export_format: 'storyboard-json' });
  });

  it('a storyboard that fails validation gives validation_failed and no download', async () => {
    const m = mount();
    validateHook.fail = () =>
      Array.from({ length: 7 }, (_, i) => ({ path: `$.scenes[${i}]`, message: `Problem ${i}` }));
    const r = await call(m, 'export_storyboard_json');
    expect(r.ok).toBe(false);
    expect(r.error?.code).toBe('validation_failed');
    expect(r.problems).toEqual(
      Array.from({ length: 5 }, (_, i) => ({ path: `$.scenes[${i}]`, message: `Problem ${i}` })),
    );
    expect((await call(m, 'export_subtitles')).error?.code).toBe('validation_failed');
    expect(downloads).toHaveLength(0);
    // The panel shows no error list for agent exports (Req 14.5).
    expect(screen.queryByRole('alert', { name: 'Export validation errors' })).toBeNull();
  });
});

describe('Video export tools (Req 12.1 to 12.5, 13.4)', () => {
  let frameCb: ((now: number) => void) | null = null;
  let container: 'mp4' | 'webm' = 'mp4';

  beforeEach(() => {
    frameCb = null;
    container = 'mp4';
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
        return container === 'mp4' ? type === 'video/mp4;codecs=avc1.640028' : type === 'video/webm;codecs=vp9';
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
  const exportPanelHtml = () => withoutIds((document.querySelector('.sb-export-panel') as HTMLElement).outerHTML);
  const tabBarHtml = () => withoutIds((document.querySelector('.sb-tabbar') as HTMLElement).outerHTML);

  it('start_video_export returns at once; progress shows in the tab and get_status; the gate blocks writes; cancel stops it', async () => {
    const m = mount({ layout: 'compact' });
    const view = panelView();
    const r = await call(m, 'start_video_export');
    expect(r).toEqual({
      ok: true,
      changed: true,
      status: 'started',
      aspect_ratio: DEFAULT_ASPECT_RATIO,
      expected_seconds: Number(videoLengthSeconds(totalDuration(DURATIONS))),
    });
    expect(panelView()).toEqual(view);
    expect(await call(m, 'get_status')).toMatchObject({ render: { phase: 'rendering' } });

    await tick(5000);
    const percentText = (panel('download').querySelector('.sb-render__percent') as HTMLElement).textContent!;
    expect(percentText).toMatch(/^\d+%$/);
    expect(percentText).not.toBe('0%');
    expect(downloadTab().querySelector('.sb-tabbar__percent')?.textContent?.trim()).toBe(percentText);
    const status = await call(m, 'get_status');
    const render = status.render as Record<string, unknown>;
    expect(render).toEqual({
      phase: 'rendering',
      percent: Number.parseInt(percentText, 10),
      scene_number: expect.any(Number),
      scene_total: 4,
    });

    // The Tool_Gate while rendering (Req 5.2).
    expect((await call(m, 'set_transcript', { text: 'Other words.' })).error?.code).toBe('rendering');
    expect((await call(m, 'start_video_export')).error?.code).toBe('rendering');
    expect(textarea().value).toBe(TRANSCRIPT);

    expect(await call(m, 'cancel_video_export')).toEqual({ ok: true, changed: true });
    await flush();
    expect(await call(m, 'get_status')).toMatchObject({ render: { phase: 'idle', last_notice: null } });
    expect(panel('download').querySelector('.sb-render__cancel')).toBeNull();
    expect(await call(m, 'cancel_video_export')).toEqual({ ok: true, changed: false });
    expect(downloads).toHaveLength(0);
  });

  async function startAndCancel(via: 'tool' | 'ui') {
    const m = mount({ layout: 'compact', exportFormat: 'video' });
    if (via === 'tool') {
      await call(m, 'start_video_export');
    } else {
      fireEvent.click(screen.getByRole('tab', { name: /^Download/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Download video' }));
      fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    }
    await tick(5000);
    if (via === 'tool') {
      await call(m, 'cancel_video_export');
    } else {
      fireEvent.click(panel('download').querySelector('.sb-render__cancel') as HTMLButtonElement);
    }
    await flush();
    const out = { status: await call(m, 'get_status'), panel: exportPanelHtml(), tabs: tabBarHtml() };
    m.unmount();
    return out;
  }

  it('cancel_video_export leaves the same notice state as the Cancel button', async () => {
    const ui = await startAndCancel('ui');
    const tool = await startAndCancel('tool');
    expect(tool.status).toEqual(ui.status);
    expect(tool.panel).toBe(ui.panel);
    expect(tool.tabs).toBe(ui.tabs);
  });

  it('reports the last notice after the render ends, with the download made', async () => {
    container = 'webm';
    const m = mount({ layout: 'compact' });
    expect(await call(m, 'get_settings')).toMatchObject({ video: { supported: true, container: 'webm' } });
    expect((await call(m, 'start_video_export')).ok).toBe(true);
    await tick(5000);
    await tick(10_000_000);
    await flush();
    expect(await call(m, 'get_status')).toMatchObject({ render: { phase: 'idle', last_notice: 'webm' } });
    expect(downloads).toHaveLength(1);
    expect(downloads[0].name).toMatch(/^scenebeat-video-16x9-\d{8}-\d{6}\.webm$/);
    // The same "New result" marker as a render started by the user (Req 12.3).
    expect(within(downloadTab()).getByRole('img', { name: 'New result' })).not.toBeNull();
  });
});

describe('Without video support (Req 12.1)', () => {
  it('start_video_export returns video_unsupported and changes nothing', async () => {
    const m = mount();
    expect(await call(m, 'get_settings')).toMatchObject({ video: { supported: false, container: null } });
    const r = await call(m, 'start_video_export');
    expect(r).toMatchObject({ ok: false, error: { code: 'video_unsupported' } });
    expect(await call(m, 'get_status')).toMatchObject({ render: { phase: 'idle', last_notice: null } });
    expect(downloads).toHaveLength(0);
  });
});

describe('Presentation tools (Req 10.1 to 10.5, 13.3, 13.5)', () => {
  it('opens the Overlay_Surface without a Fullscreen API, at the Current_Scene', async () => {
    const m = mount({ presenter: { fullscreen: false } });
    await call(m, 'select_scene', { index: 1 });
    const r = await call(m, 'start_presentation');
    expect(r).toEqual({ ok: true, changed: true, surface: 'overlay', advance: 'manual', current_index: 1 });
    expect(surface()?.getAttribute('data-surface')).toBe('overlay');
    expect(surface()?.querySelector('.sb-present__position')?.textContent).toBe('2 / 4');
    expect(await call(m, 'get_status')).toMatchObject({
      presentation: { surface: 'overlay', advance: 'manual' },
      playing: false,
    });
  });

  it('waits while the fullscreen request is pending; stop_presentation closes and returns focus to Present', async () => {
    const m = mount();
    const fs = m.p.fullscreen!;
    const wl = m.p.wakeLock!;
    const c = await begin(m, 'start_presentation');
    expect(c.result()).toBe(PENDING);
    expect(fs.requests).toHaveLength(1);
    expect(surface()?.getAttribute('data-surface')).toBe('pending');
    expect(await call(m, 'get_status')).toMatchObject({ presentation: { surface: 'pending', advance: 'manual' } });

    act(() => fs.resolve());
    await flush();
    expect(c.result()).toEqual({ ok: true, changed: true, surface: 'fullscreen', advance: 'manual', current_index: 0 });
    act(() => wl.grant());
    await flush();
    expect(wl.held()).toBe(true);

    expect(await call(m, 'stop_presentation')).toEqual({ ok: true, changed: true });
    await flush();
    expect(surface()).toBeNull();
    expect(fs.exitCalls()).toBe(1);
    expect(wl.held()).toBe(false);
    expect(document.activeElement).toBe(presentButton());
    expect(await call(m, 'stop_presentation')).toEqual({ ok: true, changed: false });
  });

  it("advance 'auto' starts auto advance", async () => {
    const m = mount({ presenter: { fullscreen: false } });
    const r = await call(m, 'start_presentation', { advance: 'auto' });
    expect(r).toEqual({ ok: true, changed: true, surface: 'overlay', advance: 'auto', current_index: 0 });
    const toggle = within(surface()!).getByRole('button', { name: 'Auto-advance' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(await call(m, 'get_status')).toMatchObject({
      presentation: { surface: 'overlay', advance: 'auto' },
      playing: true,
    });
  });

  it('an abort while pending returns aborted and leaves the presentation open', async () => {
    const m = mount();
    const controller = new AbortController();
    const c = await begin(m, 'start_presentation', {}, controller.signal);
    act(() => controller.abort());
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'aborted' } });
    expect(surface()).not.toBeNull();
    expect(await call(m, 'get_status')).toMatchObject({ presentation: { surface: 'pending' } });
  });

  it('a close while pending returns aborted', async () => {
    const m = mount();
    const c = await begin(m, 'start_presentation');
    fireEvent.click(within(surface()!).getByRole('button', { name: 'Exit presentation' }));
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'aborted' } });
    expect(surface()).toBeNull();
  });

  it('unmount while pending returns aborted', async () => {
    const m = mount();
    const c = await begin(m, 'start_presentation');
    m.unmount();
    await flush();
    expect(c.result()).toMatchObject({ ok: false, error: { code: 'aborted' } });
  });
});
