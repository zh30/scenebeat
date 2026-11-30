/**
 * Panel_State: which Panel is active, the current Layout_Mode, and the
 * "New result" marker on the Download tab. In memory only (never saved).
 * Pure: no DOM, no React.
 */

import type { LayoutMode } from './layoutMode.ts';

export type PanelId = 'transcript' | 'preview' | 'scenes' | 'download';

export const PANELS: readonly PanelId[] = ['transcript', 'preview', 'scenes', 'download'];

export const TAB_LABELS: Record<PanelId, string> = {
  transcript: 'Transcript',
  preview: 'Preview',
  scenes: 'Scenes',
  download: 'Download',
};

export interface PanelState {
  mode: LayoutMode;
  /** Meaningful for display only in 'compact'; tracked in every mode. */
  active: PanelId;
  /** "New result" marker on the Download tab. */
  newResult: boolean;
}

export type PanelEvent =
  | { type: 'tab-activated'; panel: PanelId }
  | { type: 'launch-applied'; intent: 'new-transcript' | 'load-sample' | 'share' }
  | { type: 'scene-selected' }
  | { type: 'focus-entered'; panel: PanelId }
  | { type: 'render-progress' }
  | { type: 'render-ended' }
  | { type: 'layout-changed'; mode: LayoutMode; focusedPanel: PanelId | null };

export function initialPanelState(mode: LayoutMode, transcript: string): PanelState {
  return {
    mode,
    active: transcript.trim() === '' ? 'transcript' : 'preview',
    newResult: false,
  };
}

/** The Download_Panel counts as visible when it is active in 'compact', and always otherwise. */
export function downloadVisible(s: PanelState): boolean {
  return s.mode !== 'compact' || s.active === 'download';
}

function transition(s: PanelState, e: PanelEvent): PanelState {
  switch (e.type) {
    case 'tab-activated':
    case 'focus-entered':
      return { ...s, active: e.panel };
    case 'launch-applied':
      return { ...s, active: e.intent === 'new-transcript' ? 'transcript' : 'preview' };
    case 'scene-selected':
    case 'render-progress':
      return s;
    case 'render-ended':
      return { ...s, newResult: !downloadVisible(s) };
    case 'layout-changed':
      return {
        ...s,
        mode: e.mode,
        active: e.mode === 'compact' && e.focusedPanel !== null ? e.focusedPanel : s.active,
      };
  }
}

export function panelReducer(s: PanelState, e: PanelEvent): PanelState {
  const next = transition(s, e);
  const newResult = downloadVisible(next) ? false : next.newResult;
  if (next.mode === s.mode && next.active === s.active && newResult === s.newResult) {
    return s;
  }
  return next.newResult === newResult ? next : { ...next, newResult };
}

export interface DownloadTabBadge {
  percent: number | null;
  newResult: boolean;
}

/** `renderPercent` is the RenderProgress percent while rendering, else null. */
export function downloadTabBadge(s: PanelState, renderPercent: number | null): DownloadTabBadge {
  return {
    percent: renderPercent !== null && !downloadVisible(s) ? renderPercent : null,
    newResult: s.newResult,
  };
}
