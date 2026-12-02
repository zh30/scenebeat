// Feature: scenebeat-compact-layout, Property 119: Side_View model
// **Validates: Requirements 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  initialPanelState,
  panelReducer,
  type PanelEvent,
  type PanelId,
  type SidePanelId,
} from '../../src/core/panelState.ts';
import type { LayoutMode } from '../../src/core/layoutMode.ts';
import { layoutModeArb, panelEventArb, transcriptLikeArb } from './arbitraries.ts';

const isSide = (p: PanelId | null): p is SidePanelId => p === 'transcript' || p === 'scenes';

/** Reference model of the Side_View. */
function referenceSide(side: SidePanelId, e: PanelEvent): SidePanelId {
  switch (e.type) {
    case 'side-chosen':
      return e.panel;
    case 'tab-activated':
    case 'focus-entered':
      return isSide(e.panel) ? e.panel : side;
    case 'launch-applied':
      return e.intent === 'new-transcript' ? 'transcript' : 'scenes';
    case 'layout-changed':
      return e.mode === 'medium' && isSide(e.focusedPanel) ? e.focusedPanel : side;
    default:
      return side;
  }
}

/** Small copy of the pre-change app-layout reducer (P69, P70), without `side`. */
interface OldState {
  mode: LayoutMode;
  active: PanelId;
  newResult: boolean;
}

const oldDownloadVisible = (s: OldState): boolean => s.mode !== 'compact' || s.active === 'download';

type OldEvent = Exclude<PanelEvent, { type: 'side-chosen' }>;

function oldReducer(s: OldState, e: OldEvent): OldState {
  let next: OldState;
  switch (e.type) {
    case 'tab-activated':
    case 'focus-entered':
      next = { ...s, active: e.panel };
      break;
    case 'launch-applied':
      next = { ...s, active: e.intent === 'new-transcript' ? 'transcript' : 'preview' };
      break;
    case 'scene-selected':
    case 'render-progress':
      next = s;
      break;
    case 'render-ended':
      next = { ...s, newResult: !oldDownloadVisible(s) };
      break;
    case 'layout-changed':
      next = {
        ...s,
        mode: e.mode,
        active: e.mode === 'compact' && e.focusedPanel !== null ? e.focusedPanel : s.active,
      };
      break;
  }
  return oldDownloadVisible(next) ? { ...next, newResult: false } : next;
}

const asOld = (e: PanelEvent): OldEvent =>
  e.type === 'side-chosen' ? { type: 'tab-activated', panel: e.panel } : e;

describe('Property 119: Side_View model', () => {
  it('tracks the Side_View and keeps the app-layout results', () => {
    fc.assert(
      fc.property(
        layoutModeArb,
        transcriptLikeArb,
        fc.array(panelEventArb, { maxLength: 40 }),
        (mode, transcript, events) => {
          const blank = transcript.trim() === '';
          let state = initialPanelState(mode, transcript);
          let side: SidePanelId = blank ? 'transcript' : 'scenes';
          let old: OldState = { mode, active: blank ? 'transcript' : 'preview', newResult: false };

          expect(state.side).toBe(side);
          expect({ mode: state.mode, active: state.active, newResult: state.newResult }).toEqual(old);

          for (const e of events) {
            state = panelReducer(state, e);
            side = referenceSide(side, e);
            old = oldReducer(old, asOld(e));

            expect(['transcript', 'scenes']).toContain(state.side);
            expect(state.side).toBe(side);
            expect({ mode: state.mode, active: state.active, newResult: state.newResult }).toEqual(old);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
