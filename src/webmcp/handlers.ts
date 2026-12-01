/**
 * One handler per Agent_Tool (scenebeat-webmcp design, "Handler rules").
 *
 * The runner (`runTool.ts`) has already checked the signal, the Tool_Input, and
 * the Tool_Gate; a handler applies the tool-specific rules and acts through the
 * ToolHost only. Every result is built with the Result_Shaper, so no transcript
 * or Scene text leaves a Write_Tool. No DOM and no `window`.
 */
import type { AppSnapshot } from '../core/webmcpSnapshot';
import {
  changedResult,
  getSettingsResult,
  getStatusResult,
  getStoryboardResult,
  outOfRange,
  playbackResult,
  presentationResult,
  ratioResult,
  sceneEditResult,
  storyboardFileResult,
  subtitleResult,
  toolError,
  transcriptResult,
  validationFailedResult,
  videoStartedResult,
  type ToolResult,
} from '../core/webmcpResults';
import type { ToolInputs, ToolName } from '../core/webmcpTools';
import { decideTranscript, type TranscriptKind } from '../core/webmcpTranscript';
import { SAMPLE_TRANSCRIPT } from '../data/sampleTranscript';
import type { SceneEditOutcome, ToolHost } from './toolHost';

export interface HandlerContext {
  host: ToolHost;
  /** The App_Snapshot taken after the Regeneration_Delay flush, before the gate. */
  snap: AppSnapshot;
  signal: AbortSignal | undefined;
}

export type Handler<N extends ToolName> = (input: ToolInputs[N], ctx: HandlerContext) => Promise<ToolResult>;

export type Handlers = { [N in ToolName]: Handler<N> };

// ---- Transcript tools -------------------------------------------------------

async function runTranscript(kind: TranscriptKind, text: string, ctx: HandlerContext): Promise<ToolResult> {
  const { host, snap, signal } = ctx;
  const decision = decideTranscript(kind, text, snap.transcript, SAMPLE_TRANSCRIPT);
  if (decision.kind === 'unchanged') return transcriptResult('unchanged', snap.scenes.length);
  if (decision.kind === 'apply') {
    host.applyTranscript(kind, text);
    return transcriptResult('replaced', host.snapshot().scenes.length);
  }
  const outcome = await host.confirmTranscript(kind, text, signal);
  switch (outcome) {
    case 'replace':
      return transcriptResult('replaced', host.snapshot().scenes.length);
    case 'keep':
      return toolError('user_declined');
    case 'superseded':
      return toolError('superseded');
    case 'aborted':
      return toolError('aborted');
  }
}

// ---- Scene tools ------------------------------------------------------------

/** `out_of_range`, then `scene_changed`; null when the edit may go ahead. */
function checkScene(snap: AppSnapshot, index: number, expected: string | undefined): ToolResult | null {
  const scene = snap.scenes[index];
  if (index < 0 || index >= snap.scenes.length || scene === undefined) return outOfRange(snap.scenes.length);
  if (expected !== undefined && expected !== scene.text) return toolError('scene_changed');
  return null;
}

function runSceneEdit(
  ctx: HandlerContext,
  index: number,
  expected: string | undefined,
  edit: () => SceneEditOutcome,
): ToolResult {
  const blocked = checkScene(ctx.snap, index, expected);
  if (blocked !== null) return blocked;
  const outcome = edit();
  if (outcome === 'empty_text') return toolError('empty_text');
  const scene = ctx.host.snapshot().scenes[index];
  if (scene === undefined) throw new Error('Scene missing after edit');
  return sceneEditResult(outcome === 'changed', scene);
}

// ---- Handlers ---------------------------------------------------------------

export const HANDLERS: Handlers = {
  async get_storyboard(input, { snap }) {
    return getStoryboardResult(snap, input.start, input.limit);
  },

  async get_settings(_input, { snap }) {
    return getSettingsResult(snap);
  },

  async get_status(_input, { snap }) {
    return getStatusResult(snap);
  },

  async set_transcript(input, ctx) {
    if (input.text.trim() === '') return toolError('empty_text');
    return runTranscript('set_transcript', input.text, ctx);
  },

  async load_sample(_input, ctx) {
    return runTranscript('load_sample', '', ctx);
  },

  async clear_transcript(_input, ctx) {
    return runTranscript('clear_transcript', '', ctx);
  },

  async set_scene_template(input, ctx) {
    return runSceneEdit(ctx, input.index, input.expected_text, () =>
      ctx.host.editTemplate(input.index, input.template),
    );
  },

  async set_scene_text(input, ctx) {
    return runSceneEdit(ctx, input.index, input.expected_text, () => ctx.host.editText(input.index, input.text));
  },

  async reset_scene(input, ctx) {
    return runSceneEdit(ctx, input.index, input.expected_text, () => ctx.host.resetScene(input.index));
  },

  async set_aspect_ratio(input, { host, snap }) {
    const changed = snap.aspectRatio !== input.ratio;
    if (changed) host.setAspectRatio(input.ratio);
    return ratioResult(changed, input.ratio);
  },

  async select_scene(input, { host, snap }) {
    if (input.index < 0 || input.index >= snap.scenes.length) return outOfRange(snap.scenes.length);
    const changed = input.index !== snap.currentIndex;
    if (changed) host.selectScene(input.index);
    return playbackResult(changed, host.snapshot());
  },

  async play(_input, { host, snap }) {
    const changed = !snap.playing;
    if (changed) host.play();
    return playbackResult(changed, host.snapshot());
  },

  async pause(_input, { host, snap }) {
    const changed = snap.playing;
    if (changed) host.pause();
    return playbackResult(changed, host.snapshot());
  },

  async start_presentation(input, { host, signal }) {
    const outcome = await host.startPresentation(input.advance, signal);
    // `closed` and `aborted` leave the presentation as it is (criterion 13.3).
    if (outcome.kind !== 'opened') return toolError('aborted');
    return presentationResult(outcome.surface, outcome.advance, outcome.index);
  },

  async stop_presentation(_input, { host, snap }) {
    const changed = snap.presentation !== null;
    if (changed) host.stopPresentation();
    return changedResult(changed);
  },

  async export_subtitles(input, { host, snap }) {
    const format = input.format ?? snap.subtitleFormat;
    const outcome = host.exportSubtitles(format);
    if (!outcome.ok) return validationFailedResult(outcome.problems);
    return subtitleResult(outcome.fileName, format, outcome.count);
  },

  async export_storyboard_json(_input, { host }) {
    const outcome = host.exportStoryboardJson();
    if (!outcome.ok) return validationFailedResult(outcome.problems);
    return storyboardFileResult(outcome.fileName, outcome.count);
  },

  async start_video_export(_input, { host, snap }) {
    if (!snap.video.supported) return toolError('video_unsupported');
    const started = host.startVideoExport();
    // The signal is not read from here on (criterion 13.4).
    switch (started.kind) {
      case 'started':
        return videoStartedResult(started.ratio, started.expectedSeconds);
      case 'invalid':
        return validationFailedResult(started.problems);
      case 'unsupported':
        return toolError('video_unsupported');
    }
  },

  async cancel_video_export(_input, { host }) {
    return changedResult(host.cancelVideoExport());
  },
};
