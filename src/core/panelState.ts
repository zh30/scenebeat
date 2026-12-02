/**
 * Panel_State: which Panel is active, the current Layout_Mode, the Side_View
 * (the side Panel shown in the Side_Column of 'medium'), and the "New result"
 * marker on the Download tab. In memory only (never saved).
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

/** The Panels the Side_Switch chooses between in 'medium'. */
export type SidePanelId = 'transcript' | 'scenes';

export const SIDE_PANELS: readonly SidePanelId[] = ['transcript', 'scenes'];

export function isSidePanel(panel: PanelId): panel is SidePanelId {
  return panel === 'transcript' || panel === 'scenes';
}

export interface PanelState {
  mode: LayoutMode;
  /** Meaningful for display only in 'compact'; tracked in every mode. */
  active: PanelId;
  /** The Side_View: shown in the Side_Column in 'medium'; tracked in every mode. */
  side: SidePanelId;
  /** "New result" marker on the Download tab. */
  newResult: boolean;
}

export type PanelEvent =
  | { type: 'side-chosen'; panel: SidePanelId }
  | { type: 'tab-activated'; panel: PanelId }
  | { type: 'launch-applied'; intent: 'new-transcript' | 'load-sample' | 'share' }
  | { type: 'scene-selected' }
  | { type: 'focus-entered'; panel: PanelId }
  | { type: 'render-progress' }
  | { type: 'render-ended' }
  | { type: 'layout-changed'; mode: LayoutMode; focusedPanel: PanelId | null };

export function initialPanelState(mode: LayoutMode, transcript: string): PanelState {
  const blank = transcript.trim() === '';
  return {
    mode,
    active: blank ? 'transcript' : 'preview',
    side: blank ? 'transcript' : 'scenes',
    newResult: false,
  };
}

/** Panels shown, in PANELS order: all four in 'wide'; side, preview, download in 'medium'; [active] in 'compact'. */
export function visiblePanels(s: PanelState): readonly PanelId[] {
  switch (s.mode) {
    case 'wide':
      return PANELS;
    case 'medium':
      return PANELS.filter((p) => p === s.side || p === 'preview' || p === 'download');
    case 'compact':
      return [s.active];
  }
}

export interface PanelView {
  /** Not visible: inert, aria-hidden, visibility hidden. */
  hidden: boolean;
  /** role="tabpanel" with id `sb-panel-<panel>`. */
  tabpanel: boolean;
  /** 'tab': labelled by `sb-tab-<panel>`; 'side-tab': by `sb-side-tab-<panel>`; 'heading': by the step heading. */
  labelledBy: 'tab' | 'side-tab' | 'heading';
}

/** compact: tabpanel labelled by its tab; medium side panels: tabpanel labelled by the switch option; else heading. */
export function panelView(s: PanelState, panel: PanelId): PanelView {
  const hidden = !visiblePanels(s).includes(panel);
  if (s.mode === 'compact') return { hidden, tabpanel: true, labelledBy: 'tab' };
  if (s.mode === 'medium' && isSidePanel(panel)) {
    return { hidden, tabpanel: true, labelledBy: 'side-tab' };
  }
  return { hidden, tabpanel: false, labelledBy: 'heading' };
}

/** The Panel whose step heading takes focus when focus is lost: s.side in 'medium', s.active otherwise. */
export function focusReturnPanel(s: PanelState): PanelId {
  return s.mode === 'medium' ? s.side : s.active;
}

/** The Download_Panel counts as visible when it is active in 'compact', and always otherwise. */
export function downloadVisible(s: PanelState): boolean {
  return visiblePanels(s).includes('download');
}

function sideFor(panel: PanelId, side: SidePanelId): SidePanelId {
  return isSidePanel(panel) ? panel : side;
}

function transition(s: PanelState, e: PanelEvent): PanelState {
  switch (e.type) {
    case 'side-chosen':
      return { ...s, active: e.panel, side: e.panel };
    case 'tab-activated':
    case 'focus-entered':
      return { ...s, active: e.panel, side: sideFor(e.panel, s.side) };
    case 'launch-applied':
      return e.intent === 'new-transcript'
        ? { ...s, active: 'transcript', side: 'transcript' }
        : { ...s, active: 'preview', side: 'scenes' };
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
        side:
          e.mode === 'medium' && e.focusedPanel !== null
            ? sideFor(e.focusedPanel, s.side)
            : s.side,
      };
  }
}

export function panelReducer(s: PanelState, e: PanelEvent): PanelState {
  const next = transition(s, e);
  const newResult = downloadVisible(next) ? false : next.newResult;
  if (
    next.mode === s.mode &&
    next.active === s.active &&
    next.side === s.side &&
    newResult === s.newResult
  ) {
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
