// Unit tests of the WebMCP runner (`src/webmcp/runTool.ts`) and the tool
// handlers (`src/webmcp/handlers.ts`), run against a fake ToolHost that records
// every call (scenebeat-webmcp, task 5.10).
import { describe, expect, it } from 'vitest';
import { ERROR_MESSAGES, type ToolResult } from '../src/core/webmcpResults';
import type { ErrorCode, ToolName } from '../src/core/webmcpTools';
import type { AppSnapshot, SnapshotScene } from '../src/core/webmcpSnapshot';
import type { SceneTemplate } from '../src/core/types';
import { SAMPLE_TRANSCRIPT } from '../src/data/sampleTranscript';
import { runTool } from '../src/webmcp/runTool';
import type {
  ExportOutcome,
  PresentationOutcome,
  SceneEditOutcome,
  ToolHost,
  TranscriptOutcome,
  VideoStart,
} from '../src/webmcp/toolHost';

// ---- Fake ToolHost ----------------------------------------------------------

function scene(index: number, text: string, template: SceneTemplate = 'keyword-highlight', edited = false): SnapshotScene {
  return {
    index,
    text,
    template,
    templateSource: edited ? 'manual' : 'auto',
    durationMs: 2000 + index * 500,
    edited,
  };
}

const SCENES: readonly SnapshotScene[] = [
  scene(0, 'Hello world.'),
  scene(1, 'Growth was 40%.', 'big-number', true),
  scene(2, '"Keep going."', 'quote'),
];

function baseSnapshot(overrides: Partial<AppSnapshot> = {}): AppSnapshot {
  return {
    transcript: 'Hello world. Growth was 40%. "Keep going."',
    scenes: SCENES,
    currentIndex: 0,
    playing: false,
    aspectRatio: '16:9',
    exportFormat: 'video',
    subtitleFormat: 'srt',
    video: { supported: true, container: 'mp4' },
    render: { phase: 'idle', notice: null },
    presentation: null,
    confirmationOpen: false,
    editing: false,
    ...overrides,
  };
}

interface FakeHost extends ToolHost {
  calls: string[];
  state: AppSnapshot;
}

/** A ToolHost over a mutable snapshot; `impl` replaces single methods. */
function fakeHost(state: AppSnapshot = baseSnapshot(), impl: Partial<ToolHost> = {}): FakeHost {
  const calls: string[] = [];
  const host: FakeHost = {
    calls,
    state,
    snapshot() {
      calls.push('snapshot');
      return host.state;
    },
    flushStoryboard() {
      calls.push('flushStoryboard');
    },
    applyTranscript(kind, text) {
      calls.push(`applyTranscript:${kind}`);
      const next = kind === 'load_sample' ? SAMPLE_TRANSCRIPT : kind === 'clear_transcript' ? '' : text;
      host.state = { ...host.state, transcript: next, scenes: next === '' ? [] : [scene(0, next)] };
    },
    async confirmTranscript(kind) {
      calls.push(`confirmTranscript:${kind}`);
      return 'keep';
    },
    editTemplate(index, template): SceneEditOutcome {
      calls.push(`editTemplate:${index}:${template}`);
      const s = host.state.scenes[index]!;
      if (s.template === template) return 'unchanged';
      replaceScene(index, { ...s, template, templateSource: 'manual', edited: true });
      return 'changed';
    },
    editText(index, raw): SceneEditOutcome {
      calls.push(`editText:${index}`);
      if (raw.trim() === '') return 'empty_text';
      const s = host.state.scenes[index]!;
      if (s.text === raw) return 'unchanged';
      replaceScene(index, { ...s, text: raw, edited: true });
      return 'changed';
    },
    resetScene(index): SceneEditOutcome {
      calls.push(`resetScene:${index}`);
      const s = host.state.scenes[index]!;
      if (!s.edited) return 'unchanged';
      replaceScene(index, { ...s, templateSource: 'auto', edited: false });
      return 'changed';
    },
    setAspectRatio(ratio) {
      calls.push(`setAspectRatio:${ratio}`);
      host.state = { ...host.state, aspectRatio: ratio };
    },
    selectScene(index) {
      calls.push(`selectScene:${index}`);
      host.state = { ...host.state, currentIndex: index };
    },
    play() {
      calls.push('play');
      host.state = { ...host.state, playing: true };
    },
    pause() {
      calls.push('pause');
      host.state = { ...host.state, playing: false };
    },
    async startPresentation(advance): Promise<PresentationOutcome> {
      calls.push(`startPresentation:${advance}`);
      return { kind: 'opened', surface: 'fullscreen', advance, index: host.state.currentIndex };
    },
    stopPresentation() {
      calls.push('stopPresentation');
      host.state = { ...host.state, presentation: null };
    },
    exportSubtitles(format): ExportOutcome {
      calls.push(`exportSubtitles:${format}`);
      return { ok: true, fileName: `scenebeat-subtitles-20260101-120000.${format}`, count: host.state.scenes.length };
    },
    exportStoryboardJson(): ExportOutcome {
      calls.push('exportStoryboardJson');
      return { ok: true, fileName: 'scenebeat-storyboard-20260101-120000.json', count: host.state.scenes.length };
    },
    startVideoExport(): VideoStart {
      calls.push('startVideoExport');
      return { kind: 'started', ratio: host.state.aspectRatio, expectedSeconds: 7.5 };
    },
    cancelVideoExport() {
      calls.push('cancelVideoExport');
      return false;
    },
  };

  function replaceScene(index: number, next: SnapshotScene) {
    host.state = { ...host.state, scenes: host.state.scenes.map((s, i) => (i === index ? next : s)) };
  }

  for (const key of Object.keys(impl) as (keyof ToolHost)[]) {
    const fn = impl[key] as (...args: unknown[]) => unknown;
    (host as unknown as Record<string, unknown>)[key] = (...args: unknown[]) => {
      calls.push(`${key}*`);
      return fn(...args);
    };
  }
  return host;
}

function call(host: ToolHost | null, name: ToolName, input: unknown = {}, signal?: AbortSignal): Promise<ToolResult> {
  return runTool(name, input, signal, () => host);
}

function err(code: ErrorCode, extra: Record<string, unknown> = {}) {
  return { ok: false, error: { code, message: ERROR_MESSAGES[code] }, ...extra };
}

/** Calls other than the runner's own flush and snapshot reads. */
function actions(host: FakeHost): string[] {
  return host.calls.filter((c) => c !== 'snapshot' && c !== 'flushStoryboard');
}

// ---- Runner order -----------------------------------------------------------

describe('runTool order: abort, input, flush, gate, rules', () => {
  it('returns aborted for an aborted signal before reading the host or the input', async () => {
    const host = fakeHost();
    let reads = 0;
    const controller = new AbortController();
    controller.abort();
    const result = await runTool('set_transcript', 42, controller.signal, () => {
      reads += 1;
      return host;
    });
    expect(result).toStrictEqual(err('aborted'));
    expect(reads).toBe(0);
    expect(host.calls).toEqual([]);
  });

  it('returns aborted when the App is not mounted', async () => {
    expect(await call(null, 'get_status')).toStrictEqual(err('aborted'));
  });

  it('checks the input before the flush and the gate', async () => {
    const host = fakeHost(baseSnapshot({ render: { phase: 'rendering', percent: 5, sceneNumber: 1, sceneTotal: 3 } }));
    const result = await call(host, 'set_scene_text', { index: 0 });
    expect(result.ok).toBe(false);
    expect((result as { error: { code: string } }).error.code).toBe('invalid_input');
    expect(host.calls).toEqual([]);
  });

  it('flushes, then snapshots, then gates with no host action', async () => {
    const host = fakeHost(baseSnapshot({ render: { phase: 'rendering', percent: 5, sceneNumber: 1, sceneTotal: 3 } }));
    // index 99 would be out_of_range; the gate wins.
    expect(await call(host, 'set_scene_text', { index: 99, text: 'x' })).toStrictEqual(err('rendering'));
    expect(host.calls).toEqual(['flushStoryboard', 'snapshot']);
  });

  it('applies the tool rules only after the gate passes', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_scene_text', { index: 99, text: 'x' })).toStrictEqual(
      err('out_of_range', { scene_count: 3 }),
    );
    expect(host.calls).toEqual(['flushStoryboard', 'snapshot']);
  });
});

// ---- Gate codes -------------------------------------------------------------

describe('gate codes', () => {
  const rendering = { render: { phase: 'rendering', percent: 10, sceneNumber: 1, sceneTotal: 3 } } as const;
  const presenting = { presentation: { surface: 'overlay', advance: 'manual' } } as const;

  it.each<[string, Partial<AppSnapshot>, ToolName, ErrorCode]>([
    ['rendering', rendering, 'play', 'rendering'],
    ['presenting', presenting, 'set_aspect_ratio', 'presenting'],
    ['confirmation open', { confirmationOpen: true }, 'load_sample', 'confirmation_pending'],
    ['editing', { editing: true }, 'select_scene', 'editing'],
    ['no scenes', { scenes: [], transcript: '' }, 'export_storyboard_json', 'no_scenes'],
    ['rendering before presenting', { ...rendering, ...presenting }, 'pause', 'rendering'],
  ])('%s gives %s', async (_label, state, name, code) => {
    const host = fakeHost(baseSnapshot(state));
    const input = name === 'set_aspect_ratio' ? { ratio: '1:1' } : name === 'select_scene' ? { index: 1 } : {};
    expect(await call(host, name, input)).toStrictEqual(err(code));
    expect(actions(host)).toEqual([]);
  });

  it('lets stop_presentation, cancel_video_export, and pause through where allowed', async () => {
    const presentingHost = fakeHost(baseSnapshot(presenting));
    expect(await call(presentingHost, 'stop_presentation')).toStrictEqual({ ok: true, changed: true });
    expect(actions(presentingHost)).toEqual(['stopPresentation']);

    const renderingHost = fakeHost(baseSnapshot(rendering));
    expect(await call(renderingHost, 'cancel_video_export')).toStrictEqual({ ok: true, changed: false });

    const editingHost = fakeHost(baseSnapshot({ editing: true, playing: true }));
    expect(await call(editingHost, 'pause')).toStrictEqual({
      ok: true,
      changed: true,
      current_index: 0,
      playing: false,
    });
  });
});

// ---- One success per tool ---------------------------------------------------

describe('one success per tool, with exact fields', () => {
  it('get_storyboard', async () => {
    const host = fakeHost();
    expect(await call(host, 'get_storyboard', { start: 1, limit: 1 })).toStrictEqual({
      ok: true,
      scene_count: 3,
      start: 1,
      scenes: [
        {
          index: 1,
          text: 'Growth was 40%.',
          template: 'big-number',
          template_source: 'manual',
          duration_ms: 2500,
          edited: true,
        },
      ],
      next_start: 2,
    });
    expect(actions(host)).toEqual([]);
  });

  it('get_settings', async () => {
    expect(await call(fakeHost(), 'get_settings')).toStrictEqual({
      ok: true,
      aspect_ratio: '16:9',
      export_format: 'video',
      subtitle_format: 'srt',
      video: { supported: true, container: 'mp4' },
    });
  });

  it('get_status', async () => {
    expect(await call(fakeHost(baseSnapshot({ currentIndex: 2, playing: true })), 'get_status')).toStrictEqual({
      ok: true,
      scene_count: 3,
      current_index: 2,
      playing: true,
      presentation: null,
      render: { phase: 'idle', last_notice: null },
      confirmation_open: false,
      editing: false,
    });
  });

  it('set_transcript on an empty transcript applies without confirmation', async () => {
    const host = fakeHost(baseSnapshot({ transcript: '', scenes: [] }));
    expect(await call(host, 'set_transcript', { text: 'New text.' })).toStrictEqual({
      ok: true,
      changed: true,
      status: 'replaced',
      scene_count: 1,
    });
    expect(actions(host)).toEqual(['applyTranscript:set_transcript']);
  });

  it('load_sample on an empty transcript', async () => {
    const host = fakeHost(baseSnapshot({ transcript: '', scenes: [] }));
    expect(await call(host, 'load_sample')).toStrictEqual({
      ok: true,
      changed: true,
      status: 'replaced',
      scene_count: 1,
    });
    expect(actions(host)).toEqual(['applyTranscript:load_sample']);
  });

  it('clear_transcript on a blank transcript is unchanged', async () => {
    const host = fakeHost(baseSnapshot({ transcript: '', scenes: [] }));
    expect(await call(host, 'clear_transcript')).toStrictEqual({
      ok: true,
      changed: false,
      status: 'unchanged',
      scene_count: 0,
    });
    expect(actions(host)).toEqual([]);
  });

  it('set_scene_template', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_scene_template', { index: 0, template: 'quote', expected_text: 'Hello world.' })).toStrictEqual({
      ok: true,
      changed: true,
      index: 0,
      template: 'quote',
      template_source: 'manual',
      duration_ms: 2000,
      edited: true,
    });
    expect(actions(host)).toEqual(['editTemplate:0:quote']);
  });

  it('set_scene_text carries no scene text in the result', async () => {
    const host = fakeHost();
    const result = await call(host, 'set_scene_text', { index: 2, text: 'Secret words.' });
    expect(result).toStrictEqual({
      ok: true,
      changed: true,
      index: 2,
      template: 'quote',
      template_source: 'auto',
      duration_ms: 3000,
      edited: true,
    });
    expect(JSON.stringify(result)).not.toContain('Secret');
  });

  it('reset_scene', async () => {
    const host = fakeHost();
    expect(await call(host, 'reset_scene', { index: 1 })).toStrictEqual({
      ok: true,
      changed: true,
      index: 1,
      template: 'big-number',
      template_source: 'auto',
      duration_ms: 2500,
      edited: false,
    });
    expect(actions(host)).toEqual(['resetScene:1']);
  });

  it('set_aspect_ratio', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_aspect_ratio', { ratio: '9:16' })).toStrictEqual({
      ok: true,
      changed: true,
      aspect_ratio: '9:16',
    });
    expect(actions(host)).toEqual(['setAspectRatio:9:16']);
  });

  it('select_scene', async () => {
    const host = fakeHost();
    expect(await call(host, 'select_scene', { index: 2 })).toStrictEqual({
      ok: true,
      changed: true,
      current_index: 2,
      playing: false,
    });
    expect(actions(host)).toEqual(['selectScene:2']);
  });

  it('play', async () => {
    const host = fakeHost();
    expect(await call(host, 'play')).toStrictEqual({ ok: true, changed: true, current_index: 0, playing: true });
    expect(actions(host)).toEqual(['play']);
  });

  it('pause', async () => {
    const host = fakeHost(baseSnapshot({ playing: true }));
    expect(await call(host, 'pause')).toStrictEqual({ ok: true, changed: true, current_index: 0, playing: false });
    expect(actions(host)).toEqual(['pause']);
  });

  it('start_presentation defaults to manual', async () => {
    const host = fakeHost(baseSnapshot({ currentIndex: 1 }));
    expect(await call(host, 'start_presentation')).toStrictEqual({
      ok: true,
      changed: true,
      surface: 'fullscreen',
      advance: 'manual',
      current_index: 1,
    });
    expect(actions(host)).toEqual(['startPresentation:manual']);
  });

  it('stop_presentation', async () => {
    const host = fakeHost(baseSnapshot({ presentation: { surface: 'fullscreen', advance: 'auto' } }));
    expect(await call(host, 'stop_presentation')).toStrictEqual({ ok: true, changed: true });
  });

  it('export_subtitles uses the panel format by default and the given one otherwise', async () => {
    const host = fakeHost(baseSnapshot({ subtitleFormat: 'vtt' }));
    expect(await call(host, 'export_subtitles')).toStrictEqual({
      ok: true,
      changed: true,
      file_name: 'scenebeat-subtitles-20260101-120000.vtt',
      format: 'vtt',
      cue_count: 3,
    });
    expect((await call(host, 'export_subtitles', { format: 'srt' })).format).toBe('srt');
    expect(actions(host)).toEqual(['exportSubtitles:vtt', 'exportSubtitles:srt']);
  });

  it('export_storyboard_json', async () => {
    expect(await call(fakeHost(), 'export_storyboard_json')).toStrictEqual({
      ok: true,
      changed: true,
      file_name: 'scenebeat-storyboard-20260101-120000.json',
      scene_count: 3,
    });
  });

  it('start_video_export', async () => {
    const host = fakeHost(baseSnapshot({ aspectRatio: '4:5' }));
    expect(await call(host, 'start_video_export')).toStrictEqual({
      ok: true,
      changed: true,
      status: 'started',
      aspect_ratio: '4:5',
      expected_seconds: 7.5,
    });
    expect(actions(host)).toEqual(['startVideoExport']);
  });

  it('cancel_video_export', async () => {
    const host = fakeHost(baseSnapshot(), { cancelVideoExport: () => true });
    expect(await call(host, 'cancel_video_export')).toStrictEqual({ ok: true, changed: true });
  });
});

// ---- Tool rules -------------------------------------------------------------

describe('scene rules', () => {
  it.each<[ToolName, Record<string, unknown>]>([
    ['set_scene_template', { index: 3, template: 'quote' }],
    ['set_scene_text', { index: 3, text: 'x' }],
    ['reset_scene', { index: 3 }],
    ['select_scene', { index: 3 }],
  ])('%s past the last scene gives out_of_range with scene_count', async (name, input) => {
    const host = fakeHost();
    expect(await call(host, name, input)).toStrictEqual(err('out_of_range', { scene_count: 3 }));
    expect(actions(host)).toEqual([]);
  });

  it.each<[ToolName, Record<string, unknown>]>([
    ['set_scene_template', { index: 0, template: 'quote', expected_text: 'Hello' }],
    ['set_scene_text', { index: 0, text: 'x', expected_text: 'hello world.' }],
    ['reset_scene', { index: 1, expected_text: '' }],
  ])('%s with a stale expected_text gives scene_changed', async (name, input) => {
    const host = fakeHost();
    expect(await call(host, name, input)).toStrictEqual(err('scene_changed'));
    expect(actions(host)).toEqual([]);
  });

  it('gives empty_text for a blank set_transcript without touching the host', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_transcript', { text: ' \n\t ' })).toStrictEqual(err('empty_text'));
    expect(actions(host)).toEqual([]);
  });

  it('gives empty_text for a blank scene text', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_scene_text', { index: 0, text: '   ' })).toStrictEqual(err('empty_text'));
    expect(host.state.scenes).toBe(SCENES);
  });
});

describe('changed: false', () => {
  it('for the same template', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_scene_template', { index: 2, template: 'quote' })).toStrictEqual({
      ok: true,
      changed: false,
      index: 2,
      template: 'quote',
      template_source: 'auto',
      duration_ms: 3000,
      edited: false,
    });
  });

  it('for a reset of an unedited scene', async () => {
    const result = await call(fakeHost(), 'reset_scene', { index: 0 });
    expect(result).toMatchObject({ ok: true, changed: false, index: 0, edited: false });
  });

  it('for pause while paused', async () => {
    const host = fakeHost();
    expect(await call(host, 'pause')).toStrictEqual({ ok: true, changed: false, current_index: 0, playing: false });
    expect(actions(host)).toEqual([]);
  });

  it('for stop while closed', async () => {
    const host = fakeHost();
    expect(await call(host, 'stop_presentation')).toStrictEqual({ ok: true, changed: false });
    expect(actions(host)).toEqual([]);
  });

  it('for the same ratio', async () => {
    const host = fakeHost();
    expect(await call(host, 'set_aspect_ratio', { ratio: '16:9' })).toStrictEqual({
      ok: true,
      changed: false,
      aspect_ratio: '16:9',
    });
    expect(actions(host)).toEqual([]);
  });

  it('for the same scene', async () => {
    const host = fakeHost(baseSnapshot({ currentIndex: 1 }));
    expect(await call(host, 'select_scene', { index: 1 })).toStrictEqual({
      ok: true,
      changed: false,
      current_index: 1,
      playing: false,
    });
    expect(actions(host)).toEqual([]);
  });
});

describe('exports', () => {
  it('gives video_unsupported before calling the host', async () => {
    const host = fakeHost(baseSnapshot({ video: { supported: false } }));
    expect(await call(host, 'start_video_export')).toStrictEqual(err('video_unsupported'));
    expect(actions(host)).toEqual([]);
  });

  it('maps a host that reports unsupported to video_unsupported', async () => {
    const host = fakeHost(baseSnapshot(), { startVideoExport: () => ({ kind: 'unsupported' }) });
    expect(await call(host, 'start_video_export')).toStrictEqual(err('video_unsupported'));
  });

  it('gives validation_failed with at most 5 problems', async () => {
    const problems = Array.from({ length: 8 }, (_, i) => ({ path: `scenes[${i}].text`, message: `Problem ${i}` }));
    const expected = err('validation_failed', { problems: problems.slice(0, 5) });
    const host = fakeHost(baseSnapshot(), {
      exportSubtitles: () => ({ ok: false, problems }),
      exportStoryboardJson: () => ({ ok: false, problems }),
      startVideoExport: () => ({ kind: 'invalid', problems }),
    });
    expect(await call(host, 'export_subtitles')).toStrictEqual(expected);
    expect(await call(host, 'export_storyboard_json')).toStrictEqual(expected);
    expect(await call(host, 'start_video_export')).toStrictEqual(expected);
  });
});

describe('internal_error', () => {
  it('turns a throwing host into internal_error with the fixed message', async () => {
    const secret = 'Leaked transcript text';
    const throwing = () => {
      throw new Error(secret);
    };
    for (const [name, input, impl] of [
      ['play', {}, { play: throwing }],
      ['get_status', {}, { flushStoryboard: throwing }],
      ['export_storyboard_json', {}, { exportStoryboardJson: throwing }],
      ['start_presentation', {}, { startPresentation: () => Promise.reject(new Error(secret)) }],
    ] as [ToolName, object, Partial<ToolHost>][]) {
      const result = await call(fakeHost(baseSnapshot(), impl), name, input);
      expect(result).toStrictEqual({
        ok: false,
        error: { code: 'internal_error', message: 'An unexpected error occurred inside the tool.' },
      });
      expect(JSON.stringify(result)).not.toContain(secret);
    }
  });
});

describe('transcript outcomes', () => {
  it.each<[TranscriptOutcome, ToolResult]>([
    ['replace', { ok: true, changed: true, status: 'replaced', scene_count: 1 }],
    ['keep', err('user_declined') as ToolResult],
    ['superseded', err('superseded') as ToolResult],
    ['aborted', err('aborted') as ToolResult],
  ])('a confirmation answered %s', async (outcome, expected) => {
    const host = fakeHost(baseSnapshot(), {
      confirmTranscript: async () => {
        if (outcome === 'replace') host.state = { ...host.state, transcript: 'Other.', scenes: [scene(0, 'Other.')] };
        return outcome;
      },
    });
    expect(await call(host, 'set_transcript', { text: 'Other.' })).toStrictEqual(expected);
    expect(actions(host)).toEqual(['confirmTranscript*']);
  });

  it('asks for confirmation for load_sample and clear_transcript over a non-empty transcript', async () => {
    const host = fakeHost();
    await call(host, 'load_sample');
    await call(host, 'clear_transcript');
    expect(actions(host)).toEqual(['confirmTranscript:load_sample', 'confirmTranscript:clear_transcript']);
  });

  it('is unchanged for the same transcript', async () => {
    const state = baseSnapshot();
    const host = fakeHost(state);
    expect(await call(host, 'set_transcript', { text: state.transcript })).toStrictEqual({
      ok: true,
      changed: false,
      status: 'unchanged',
      scene_count: 3,
    });
    expect(actions(host)).toEqual([]);
  });

  it('passes the call signal to the confirmation', async () => {
    const controller = new AbortController();
    let seen: AbortSignal | undefined;
    const host = fakeHost(baseSnapshot(), {
      confirmTranscript: async (_kind, _text, signal) => {
        seen = signal;
        return 'keep';
      },
    });
    await call(host, 'set_transcript', { text: 'Other.' }, controller.signal);
    expect(seen).toBe(controller.signal);
  });
});

describe('abort', () => {
  it('returns aborted during start_presentation without stopPresentation', async () => {
    const controller = new AbortController();
    const host = fakeHost(baseSnapshot(), {
      startPresentation: (_advance, signal) =>
        new Promise<PresentationOutcome>((resolve) => {
          signal?.addEventListener('abort', () => resolve({ kind: 'aborted' }), { once: true });
        }),
    });
    const pending = call(host, 'start_presentation', { advance: 'auto' }, controller.signal);
    await Promise.resolve();
    controller.abort();
    expect(await pending).toStrictEqual(err('aborted'));
    expect(host.calls).not.toContain('stopPresentation');
    expect(actions(host)).toEqual(['startPresentation*']);
  });

  it('maps a presentation that closed while waiting to aborted', async () => {
    const host = fakeHost(baseSnapshot(), { startPresentation: async () => ({ kind: 'closed' }) });
    expect(await call(host, 'start_presentation')).toStrictEqual(err('aborted'));
    expect(host.calls).not.toContain('stopPresentation');
  });

  it('calls nothing after start_video_export when the signal aborts', async () => {
    const controller = new AbortController();
    const host = fakeHost(baseSnapshot(), {
      startVideoExport: () => {
        controller.abort();
        return { kind: 'started', ratio: '1:1', expectedSeconds: 4 };
      },
    });
    const result = await call(host, 'start_video_export', {}, controller.signal);
    expect(result).toMatchObject({ ok: true, status: 'started', aspect_ratio: '1:1' });
    const after = [...host.calls];
    controller.abort();
    await Promise.resolve();
    expect(host.calls).toEqual(after);
    expect(actions(host)).toEqual(['startVideoExport*']);
  });
});
