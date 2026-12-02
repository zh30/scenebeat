// Feature: scenebeat-app-layout, Property 69: Panel transitions.
// For any Panel_State and any single Panel_State event, `panelReducer`
// produces: `active = panel` for `tab-activated` and `focus-entered`;
// `active = 'transcript'` for `launch-applied new-transcript`;
// `active = 'preview'` for `launch-applied load-sample` and `share`; an
// unchanged state (same `active`, `mode`, `newResult`) for `scene-selected` and
// `render-progress`; for `layout-changed`, `mode` equal to the event's mode and
// `active` equal to `focusedPanel` when the mode is `compact` and
// `focusedPanel` is not null, otherwise unchanged. For any transcript string,
// `initialPanelState(mode, transcript).active` is `'transcript'` exactly when
// `transcript.trim() === ''`, and `'preview'` otherwise.
// **Validates: Requirements 3.6, 5.4, 5.7, 5.8, 5.9, 5.10, 10.2**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { initialPanelState, panelReducer } from '../../src/core/panelState';
import { layoutModeArb, panelEventArb, panelStateArb, transcriptLikeArb } from './arbitraries';

describe('Property 69: Panel transitions', () => {
  it('each event moves the active Panel as specified', () => {
    fc.assert(
      fc.property(panelStateArb, panelEventArb, (state, event) => {
        const next = panelReducer(state, event);
        switch (event.type) {
          case 'side-chosen':
          case 'tab-activated':
          case 'focus-entered':
            expect(next.active).toBe(event.panel);
            break;
          case 'launch-applied':
            expect(next.active).toBe(event.intent === 'new-transcript' ? 'transcript' : 'preview');
            break;
          case 'scene-selected':
          case 'render-progress':
            expect(next.active).toBe(state.active);
            expect(next.mode).toBe(state.mode);
            expect(next.newResult).toBe(state.newResult);
            break;
          case 'layout-changed':
            expect(next.mode).toBe(event.mode);
            expect(next.active).toBe(
              event.mode === 'compact' && event.focusedPanel !== null ? event.focusedPanel : state.active,
            );
            break;
          case 'render-ended':
            break;
        }
      }),
      { numRuns: 100 },
    );
  });

  it('the initial active Panel depends only on whether the transcript is blank', () => {
    fc.assert(
      fc.property(layoutModeArb, transcriptLikeArb, (mode, transcript) => {
        const state = initialPanelState(mode, transcript);
        expect(state.active).toBe(transcript.trim() === '' ? 'transcript' : 'preview');
      }),
      { numRuns: 100 },
    );
  });
});
