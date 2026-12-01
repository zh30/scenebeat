/**
 * The ToolHost: the only view the WebMCP runner and handlers have of the app
 * (design: `src/webmcp/toolHost.ts`; Requirements 6.7, 7.2, 7.9, 7.11, 8.6, 8.9,
 * 9.1 to 9.5, 10.1 to 10.4, 11.1, 11.5, 12.2 to 12.4, 13.3, 13.5, 14.1 to 14.4).
 *
 * `App` writes a `LiveApp` into `live.current` in a layout effect on every commit
 * (and calls `waiters.notify()` right after). Every write below runs its setters in
 * `flushSync`, so when a method returns the commit and that layout effect have run,
 * and the next `snapshot()` sees the change. `execute` is called from an agent task,
 * never during a React render, so `flushSync` is allowed here.
 */
import { flushSync } from 'react-dom';
import type { AspectRatioId } from '../core/aspectRatio';
import { resolveLaunch } from '../core/launchParams';
import { hasOverride } from '../core/overrides';
import type { PresenterEvent, PresenterState } from '../core/presenterState';
import type { RenderStatus } from '../core/renderStatus';
import type { ExportFormat, SubtitleFormat } from '../core/savedWork';
import { editTemplate, editText, resetEdit, type SceneEdit, type SceneEditContext } from '../core/sceneEdit';
import type { SceneOverrides, SceneTemplate, Storyboard } from '../core/types';
import { buildSnapshot, type AppSnapshot } from '../core/webmcpSnapshot';
import { intentFor, type TranscriptKind } from '../core/webmcpTranscript';
import type { ExportHandle, ExportOutcome, VideoStart } from '../components/exportActions';
import { SAMPLE_TRANSCRIPT } from '../data/sampleTranscript';
import type { PlaybackState } from '../playback/playbackReducer';
import type { LaunchIntentResult } from '../pwa/useLaunchIntent';
import type { VideoSupport } from '../video/support';
import { createAgentRequest, type AgentRequest, type TranscriptOutcome } from './agentRequest';
import type { Waiters } from './waiters';

export type { TranscriptOutcome } from './agentRequest';
export type { ExportOutcome, VideoStart } from '../components/exportActions';

/** Result of a scene edit through the host; `no_scene` cannot reach it (the handler checks the index). */
export type SceneEditOutcome = 'changed' | 'unchanged' | 'empty_text';

export type PresentationOutcome =
  | { kind: 'opened'; surface: 'fullscreen' | 'overlay'; advance: 'manual' | 'auto'; index: number }
  /** The presentation closed while the host waited for the surface (Decision 10). */
  | { kind: 'closed' }
  /** The call's signal aborted or the App unmounted. */
  | { kind: 'aborted' };

export interface ToolHost {
  snapshot(): AppSnapshot;
  /** Applies a pending Regeneration_Delay now, so the Storyboard matches the transcript. */
  flushStoryboard(): void;

  applyTranscript(kind: TranscriptKind, text: string): void;
  confirmTranscript(kind: TranscriptKind, text: string, signal: AbortSignal | undefined): Promise<TranscriptOutcome>;

  editTemplate(index: number, template: SceneTemplate): SceneEditOutcome;
  editText(index: number, raw: string): SceneEditOutcome;
  resetScene(index: number): SceneEditOutcome;

  setAspectRatio(ratio: AspectRatioId): void;
  selectScene(index: number): void;
  play(): void;
  pause(): void;

  startPresentation(advance: 'manual' | 'auto', signal: AbortSignal | undefined): Promise<PresentationOutcome>;
  stopPresentation(): void;

  exportSubtitles(format: SubtitleFormat): ExportOutcome;
  exportStoryboardJson(): ExportOutcome;
  startVideoExport(): VideoStart;
  /** True when a Render_Job was running. */
  cancelVideoExport(): boolean;
}

/** Everything App passes to the host, refreshed on every commit. */
export interface LiveApp {
  /** The Transcript_Input value (`text`). */
  transcript: string;
  /** Automatic storyboard (`buildStoryboard` of the debounced text). */
  auto: Storyboard;
  /** occurrenceRanks of the automatic texts. */
  ranks: readonly number[];
  /** Scene_Overrides, already reconciled against `auto`. */
  overrides: SceneOverrides;
  /** The edited storyboard (`buildEditedStoryboard`). */
  storyboard: Storyboard;
  playback: PlaybackState;
  ratio: AspectRatioId;
  exportFormat: ExportFormat;
  subtitleFormat: SubtitleFormat;
  videoSupport: VideoSupport;
  renderStatus: RenderStatus;
  presenterState: PresenterState;
  /** A Replace_Confirmation (launch or agent) is open. */
  confirmationOpen: boolean;
  /** A Scene_Text_Editor is open. */
  editing: boolean;

  setText(t: string): void;
  /** The Clear path (`handleClear`: clears the store, the text, and the overrides). */
  clear(): void;
  /** The Load sample path (`handleLoadSample`). */
  loadSample(): void;
  /** Opens the Agent_Confirmation for `req`; settles an open agent request `superseded`. */
  openAgentConfirmation(req: AgentRequest, result: LaunchIntentResult): void;
  /** Closes the dialog when it still shows `req` (the call's signal aborted); does not settle `req`. */
  closeAgentConfirmation(req: AgentRequest): void;
  setOverrides(o: SceneOverrides): void;
  /** Pauses and retimes playback (every edit). */
  stopForEdit(): void;
  setRatio(r: AspectRatioId): void;
  /** The App wrapper that selects and dispatches `scene-selected`. */
  select(i: number): void;
  play(): void;
  pause(): void;
  /** The Present_Button path (`handlePresent`: flush, pause, open). */
  present(): void;
  presenterSend(e: PresenterEvent): void;
  flushRegeneration(): void;
  exportHandle: ExportHandle | null;
}

export function createToolHost(live: { current: LiveApp | null }, waiters: Waiters): ToolHost {
  const current = (): LiveApp => {
    const app = live.current;
    if (app === null) throw new Error('SceneBeat is not mounted');
    return app;
  };

  const exportHandle = (): ExportHandle => {
    const handle = current().exportHandle;
    if (handle === null) throw new Error('Export panel is not mounted');
    return handle;
  };

  const editContext = (app: LiveApp): SceneEditContext => ({
    autos: app.auto.scenes,
    ranks: app.ranks,
    shown: app.storyboard.scenes,
    overrides: app.overrides,
  });

  /** Applies an edit only when it changes the overrides (the tools' rule; the UI applies every `ok`). */
  const applyEdit = (edit: (c: SceneEditContext) => SceneEdit): SceneEditOutcome => {
    const app = current();
    const result = edit(editContext(app));
    if (result.kind === 'empty_text') return 'empty_text';
    if (result.kind === 'no_scene') throw new Error('No scene at this index');
    if (!result.changed) return 'unchanged';
    flushSync(() => {
      app.setOverrides(result.overrides);
      app.stopForEdit();
    });
    return 'changed';
  };

  const presentationEnded = (): boolean => {
    const app = live.current;
    return app === null || app.presenterState.phase === 'closed' || app.presenterState.surface !== 'pending';
  };

  return {
    snapshot() {
      const app = current();
      const edited = app.auto.scenes.map((s, i) => {
        const rank = app.ranks[i];
        return rank !== undefined && hasOverride(app.overrides, s, rank);
      });
      return buildSnapshot({
        transcript: app.transcript,
        storyboard: app.storyboard,
        edited,
        index: app.playback.index,
        playing: app.playback.playing,
        ratio: app.ratio,
        exportFormat: app.exportFormat,
        subtitleFormat: app.subtitleFormat,
        videoSupport: app.videoSupport,
        renderStatus: app.renderStatus,
        presenter: app.presenterState,
        confirmationOpen: app.confirmationOpen,
        editing: app.editing,
      });
    },

    flushStoryboard() {
      const app = current();
      flushSync(() => app.flushRegeneration());
    },

    applyTranscript(kind, text) {
      const app = current();
      // No panel event and no focus move, unlike applyLaunch (criteria 7.11, 9.5).
      flushSync(() => {
        if (kind === 'set_transcript') app.setText(text);
        else if (kind === 'load_sample') app.loadSample();
        else app.clear();
      });
      // Rebuild the Storyboard now, so the result counts the new scenes (criterion 7.9).
      const next = current();
      flushSync(() => next.flushRegeneration());
    },

    confirmTranscript(kind, text, signal) {
      if (signal?.aborted) return Promise.resolve('aborted');
      const app = current();
      const resolution = resolveLaunch(intentFor(kind, text), app.transcript, SAMPLE_TRANSCRIPT);
      if (resolution.kind === 'noop') throw new Error('Nothing to confirm');
      const result: LaunchIntentResult = { transcript: resolution.transcript, focusInput: resolution.focusInput };
      // The signal is not aborted here, so onAbort runs only after `request` is assigned.
      const { request, promise } = createAgentRequest(signal, () => {
        const latest = live.current;
        if (latest !== null) flushSync(() => latest.closeAgentConfirmation(request));
      });
      flushSync(() => app.openAgentConfirmation(request, result));
      return promise;
    },

    editTemplate(index, template) {
      return applyEdit((c) => editTemplate(c, index, template));
    },

    editText(index, raw) {
      return applyEdit((c) => editText(c, index, raw));
    },

    resetScene(index) {
      return applyEdit((c) => resetEdit(c, index));
    },

    setAspectRatio(ratio) {
      const app = current();
      flushSync(() => app.setRatio(ratio));
    },

    selectScene(index) {
      const app = current();
      flushSync(() => app.select(index));
    },

    play() {
      const app = current();
      flushSync(() => app.play());
    },

    pause() {
      const app = current();
      flushSync(() => app.pause());
    },

    async startPresentation(advance, signal) {
      if (signal?.aborted) return { kind: 'aborted' };
      // `present` flushes and commits the open state itself (handlePresent, usePresenter.open).
      current().present();
      if (advance === 'auto') {
        const app = current();
        if (app.presenterState.phase === 'open') {
          flushSync(() => app.presenterSend({ type: 'set-mode', mode: 'auto' }));
        }
      }
      const waited = await waiters.until(presentationEnded, signal);
      const app = live.current;
      if (waited === 'aborted' || app === null) return { kind: 'aborted' };
      const state = app.presenterState;
      if (state.phase === 'closed' || state.surface === 'pending') return { kind: 'closed' };
      return { kind: 'opened', surface: state.surface, advance: state.mode, index: state.index };
    },

    stopPresentation() {
      const app = current();
      flushSync(() => app.presenterSend({ type: 'command', command: 'exit' }));
    },

    exportSubtitles(format) {
      return exportHandle().exportSubtitles(format);
    },

    exportStoryboardJson() {
      return exportHandle().exportStoryboardJson();
    },

    startVideoExport() {
      const handle = exportHandle();
      let started: VideoStart = { kind: 'unsupported' };
      flushSync(() => {
        started = handle.startVideo();
      });
      return started;
    },

    cancelVideoExport() {
      const handle = exportHandle();
      let cancelled = false;
      flushSync(() => {
        cancelled = handle.cancel();
      });
      return cancelled;
    },
  };
}
