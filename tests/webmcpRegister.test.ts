// Unit tests of the Tool_Registrar (`src/webmcp/register.ts`) against the fake
// Model_Context of `tests/manualModelContext.ts` (scenebeat-webmcp, task 5.11).
// Requirements 1.3, 1.4, 1.5, 1.6, 1.8, 4.9, 13.5, 15.4.
import { describe, expect, it } from 'vitest';
import type { ModelContextLike } from '../src/core/webmcpContext';
import { ERROR_MESSAGES, type ToolResult } from '../src/core/webmcpResults';
import type { AppSnapshot } from '../src/core/webmcpSnapshot';
import { TOOL_NAMES, type ToolName } from '../src/core/webmcpTools';
import { registerAgentTools } from '../src/webmcp/register';
import type { HostGetter } from '../src/webmcp/runTool';
import type { ToolHost } from '../src/webmcp/toolHost';
import { createManualModelContext } from './manualModelContext';

const ABORTED = { ok: false, error: { code: 'aborted', message: ERROR_MESSAGES.aborted } };

const noHost: HostGetter = () => null;

/** Read, untrusted, consequential, per criterion 3.1. */
const ANNOTATIONS: Record<ToolName, [boolean, boolean, boolean]> = {
  get_storyboard: [true, true, false],
  get_settings: [true, false, false],
  get_status: [true, false, false],
  set_transcript: [false, false, true],
  load_sample: [false, false, true],
  clear_transcript: [false, false, true],
  set_scene_template: [false, false, false],
  set_scene_text: [false, false, false],
  reset_scene: [false, false, false],
  set_aspect_ratio: [false, false, false],
  select_scene: [false, false, false],
  play: [false, false, false],
  pause: [false, false, false],
  start_presentation: [false, false, false],
  stop_presentation: [false, false, false],
  export_subtitles: [false, false, true],
  export_storyboard_json: [false, false, true],
  start_video_export: [false, false, true],
  cancel_video_export: [false, false, false],
};

const READ_TOOLS: readonly ToolName[] = ['get_storyboard', 'get_settings', 'get_status'];

const SNAPSHOT: AppSnapshot = {
  transcript: 'Hello world.',
  scenes: [
    {
      index: 0,
      text: 'Hello world.',
      template: 'keyword-highlight',
      templateSource: 'auto',
      durationMs: 2000,
      edited: false,
    },
  ],
  currentIndex: 0,
  playing: false,
  aspectRatio: '9:16',
  exportFormat: 'subtitles',
  subtitleFormat: 'vtt',
  video: { supported: true, container: 'webm' },
  render: { phase: 'idle', notice: null },
  presentation: null,
  confirmationOpen: false,
  editing: false,
};

/** Enough of a ToolHost for the Read_Tools: only `snapshot` and `flushStoryboard` are called. */
function readHost(snapshot: AppSnapshot = SNAPSHOT): ToolHost {
  return { snapshot: () => snapshot, flushStoryboard: () => undefined } as unknown as ToolHost;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('registerAgentTools', () => {
  it('registers the 19 tools once, in catalog order, each with the same signal and no exposedTo', async () => {
    const mc = createManualModelContext();
    const controller = new AbortController();
    await registerAgentTools({ modelContext: mc.context }, noHost, controller.signal);

    expect(mc.registrations).toHaveLength(19);
    expect(mc.registrations.map((r) => r.tool.name)).toEqual([...TOOL_NAMES]);
    expect(mc.toolNames()).toEqual([...TOOL_NAMES]);
    for (const call of mc.registrations) {
      expect(call.outcome).toBe('registered');
      expect(call.options?.signal).toBe(controller.signal);
      expect(Object.keys(call.options ?? {})).toEqual(['signal']);
      expect(call.tool).not.toHaveProperty('exposedTo');
      expect(typeof call.tool.execute).toBe('function');
    }
  });

  it('passes the annotations of criterion 3.1 and an outputSchema only for the Read_Tools', async () => {
    const mc = createManualModelContext();
    await registerAgentTools({ modelContext: mc.context }, noHost, new AbortController().signal);

    for (const tool of mc.tools()) {
      const [readOnlyHint, untrustedContentHint, consequentialHint] = ANNOTATIONS[tool.name as ToolName];
      expect(tool.annotations).toEqual({ readOnlyHint, untrustedContentHint, consequentialHint, debugging: false });
      expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
      if (READ_TOOLS.includes(tool.name as ToolName)) {
        expect(tool.outputSchema).toMatchObject({ type: 'object', additionalProperties: false });
        expect((tool.outputSchema as { properties: Record<string, unknown> }).properties).toHaveProperty('ok');
      } else {
        expect(tool).not.toHaveProperty('outputSchema');
      }
    }
  });

  it('passes waitForToolsUntil one promise, after every registerTool call, that resolves', async () => {
    const mc = createManualModelContext();
    let callsAtWait = -1;
    const context: ModelContextLike = {
      registerTool: mc.context.registerTool,
      waitForToolsUntil: (settled) => {
        callsAtWait = mc.registrations.length;
        return mc.context.waitForToolsUntil?.(settled);
      },
    };
    await registerAgentTools({ modelContext: context }, noHost, new AbortController().signal);

    expect(callsAtWait).toBe(19);
    expect(mc.waitPromises).toHaveLength(1);
    await expect(mc.waitPromises[0]).resolves.toBeDefined();
  });

  it('settles the waitForToolsUntil promise only once a pending registration settles', async () => {
    const mc = createManualModelContext();
    let release: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const context: ModelContextLike = {
      registerTool: (tool, options) => {
        mc.context.registerTool(tool, options);
        return tool.name === 'play' ? pending : undefined;
      },
      waitForToolsUntil: mc.context.waitForToolsUntil,
    };
    let done = false;
    const result = registerAgentTools({ modelContext: context }, noHost, new AbortController().signal);
    let waitSettled = false;
    void mc.waitPromises[0]?.then(() => {
      waitSettled = true;
    });
    void result.then(() => {
      done = true;
    });

    await flush();
    expect(mc.waitPromises).toHaveLength(1);
    expect(waitSettled).toBe(false);
    expect(done).toBe(false);

    release();
    await flush();
    expect(waitSettled).toBe(true);
    expect(done).toBe(true);
  });

  it('keeps registering when one registerTool throws and one rejects, and still settles the promise', async () => {
    const mc = createManualModelContext({ throwFor: ['play'], rejectFor: ['get_status'] });
    await expect(
      registerAgentTools({ modelContext: mc.context }, noHost, new AbortController().signal),
    ).resolves.toBeUndefined();

    expect(mc.registrations.map((r) => r.tool.name)).toEqual([...TOOL_NAMES]);
    expect(mc.registrations.find((r) => r.tool.name === 'play')?.outcome).toBe('thrown');
    expect(mc.registrations.find((r) => r.tool.name === 'get_status')?.outcome).toBe('rejected');
    expect(mc.toolNames()).toEqual(TOOL_NAMES.filter((n) => n !== 'play' && n !== 'get_status'));
    expect(mc.waitPromises).toHaveLength(1);
    const outcomes = (await mc.waitPromises[0]) as PromiseSettledResult<unknown>[];
    expect(outcomes).toHaveLength(19);
  });

  it('skips waitForToolsUntil when the Model_Context has none', async () => {
    const mc = createManualModelContext({ waitForToolsUntil: false });
    expect(mc.context).not.toHaveProperty('waitForToolsUntil');
    await registerAgentTools({ modelContext: mc.context }, noHost, new AbortController().signal);

    expect(mc.waitPromises).toHaveLength(0);
    expect(mc.toolNames()).toEqual([...TOOL_NAMES]);
  });

  it('registers nothing without a Model_Context', async () => {
    await expect(
      registerAgentTools({ modelContext: null }, noHost, new AbortController().signal),
    ).resolves.toBeUndefined();
  });

  it('unregisters every tool when the signal aborts', async () => {
    const mc = createManualModelContext();
    const controller = new AbortController();
    await registerAgentTools({ modelContext: mc.context }, noHost, controller.signal);
    expect(mc.tools()).toHaveLength(19);

    controller.abort();
    expect(mc.tools()).toHaveLength(0);
  });

  it('resolves execute with the plain Tool_Result by default (identity encodeResult)', async () => {
    const mc = createManualModelContext();
    await registerAgentTools({ modelContext: mc.context }, () => readHost(), new AbortController().signal);

    const result = (await mc.call('get_settings', {})) as ToolResult;
    expect(result).toEqual({
      ok: true,
      aspect_ratio: '9:16',
      export_format: 'subtitles',
      subtitle_format: 'vtt',
      video: { supported: true, container: 'webm' },
    });
    await expect(mc.call('get_status', undefined)).resolves.toMatchObject({ ok: true, scene_count: 1 });
  });

  it('applies a custom encodeResult to every result', async () => {
    const mc = createManualModelContext();
    const seen: ToolResult[] = [];
    const deps = {
      modelContext: mc.context,
      encodeResult(result: ToolResult): unknown {
        seen.push(result);
        return JSON.stringify(result);
      },
    };
    await registerAgentTools(deps, () => readHost(), new AbortController().signal);

    const encoded = await mc.call('get_settings', {});
    expect(typeof encoded).toBe('string');
    expect(JSON.parse(encoded as string)).toEqual(seen[0]);
    expect(seen[0]).toMatchObject({ ok: true, aspect_ratio: '9:16' });

    const invalid = await mc.call('get_storyboard', { start: 'x' });
    expect(invalid).toBe(JSON.stringify(seen[1]));
    expect(seen[1]).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
  });

  it('reads the host at each call and returns aborted once the host getter returns null', async () => {
    const mc = createManualModelContext();
    let host: ToolHost | null = readHost();
    await registerAgentTools({ modelContext: mc.context }, () => host, new AbortController().signal);

    await expect(mc.call('get_settings', {})).resolves.toMatchObject({ ok: true, aspect_ratio: '9:16' });
    host = readHost({ ...SNAPSHOT, aspectRatio: '1:1' });
    await expect(mc.call('get_settings', {})).resolves.toMatchObject({ ok: true, aspect_ratio: '1:1' });

    host = null;
    for (const name of TOOL_NAMES) {
      await expect(mc.call(name, {})).resolves.toEqual(ABORTED);
    }
  });

  it('returns aborted for a call whose own signal is already aborted', async () => {
    const mc = createManualModelContext();
    await registerAgentTools({ modelContext: mc.context }, () => readHost(), new AbortController().signal);
    const call = new AbortController();
    call.abort();
    await expect(mc.call('get_settings', {}, call.signal)).resolves.toEqual(ABORTED);
  });
});
