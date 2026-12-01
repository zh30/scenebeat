// App_Snapshot of the WebMCP tools: a plain-data copy of the app state that the
// tool handlers read at call time (Requirements 1.9, 6.2, 6.5, 6.6, 12.5, 16.1).
// Pure and deterministic: no DOM, React, timers, or I/O; type imports only.

import type { AspectRatioId } from './aspectRatio';
import type { VideoContainer } from './mimeType';
import type { AdvanceMode, PresenterState } from './presenterState';
import type { SurfaceKind } from './presenterKeys';
import type { RenderNotice, RenderStatus } from './renderStatus';
import type { ExportFormat, SubtitleFormat } from './savedWork';
import type { SceneTemplate, Storyboard, TemplateSource } from './types';

export interface SnapshotScene {
  index: number;
  /** Effective_Text of the edited Storyboard scene. */
  text: string;
  template: SceneTemplate;
  templateSource: TemplateSource;
  durationMs: number;
  edited: boolean;
}

export type RenderView =
  | { phase: 'idle'; notice: RenderNotice }
  | { phase: 'rendering'; percent: number; sceneNumber: number; sceneTotal: number };

export type PresentationView = null | { surface: SurfaceKind; advance: AdvanceMode };

export type SnapshotVideo = { supported: true; container: VideoContainer } | { supported: false };

export interface AppSnapshot {
  transcript: string;
  scenes: readonly SnapshotScene[];
  /** Meaningful only when `scenes.length > 0`. */
  currentIndex: number;
  playing: boolean;
  aspectRatio: AspectRatioId;
  exportFormat: ExportFormat;
  subtitleFormat: SubtitleFormat;
  video: SnapshotVideo;
  render: RenderView;
  presentation: PresentationView;
  confirmationOpen: boolean;
  editing: boolean;
}

/**
 * Video support as detected by `src/video/support.ts` (structurally the same as its
 * `VideoSupport`; declared here so the core does not depend on `src/video/`).
 */
export type SnapshotVideoSupport =
  | { supported: true; container: VideoContainer; mimeType?: string }
  | { supported: false };

export interface SnapshotInput {
  transcript: string;
  /** The edited storyboard (`buildEditedStoryboard` output). */
  storyboard: Storyboard;
  /** Per scene, from `hasOverride`; a missing entry counts as not edited. */
  edited: readonly boolean[];
  index: number;
  playing: boolean;
  ratio: AspectRatioId;
  exportFormat: ExportFormat;
  subtitleFormat: SubtitleFormat;
  videoSupport: SnapshotVideoSupport;
  renderStatus: RenderStatus;
  presenter: PresenterState;
  confirmationOpen: boolean;
  editing: boolean;
}

function videoView(v: SnapshotVideoSupport): SnapshotVideo {
  return v.supported ? { supported: true, container: v.container } : { supported: false };
}

function renderView(r: RenderStatus): RenderView {
  if (r.phase === 'idle') return { phase: 'idle', notice: r.notice };
  const { percent, sceneNumber, sceneTotal } = r.progress;
  return { phase: 'rendering', percent, sceneNumber, sceneTotal };
}

function presentationView(p: PresenterState): PresentationView {
  return p.phase === 'open' ? { surface: p.surface, advance: p.mode } : null;
}

/** Copies the app state into fresh plain data; never shares objects with the input. */
export function buildSnapshot(i: SnapshotInput): AppSnapshot {
  const scenes: SnapshotScene[] = i.storyboard.scenes.map((s, k) => ({
    index: s.index,
    text: s.text,
    template: s.template,
    templateSource: s.templateSource ?? 'auto',
    durationMs: s.durationMs,
    edited: i.edited[k] === true,
  }));
  return {
    transcript: i.transcript,
    scenes,
    currentIndex: i.index,
    playing: i.playing,
    aspectRatio: i.ratio,
    exportFormat: i.exportFormat,
    subtitleFormat: i.subtitleFormat,
    video: videoView(i.videoSupport),
    render: renderView(i.renderStatus),
    presentation: presentationView(i.presenter),
    confirmationOpen: i.confirmationOpen,
    editing: i.editing,
  };
}
