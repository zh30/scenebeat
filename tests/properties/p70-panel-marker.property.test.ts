// Feature: scenebeat-app-layout, Property 70: Active Panel and New result marker invariant
// For any initial mode and transcript and any sequence of Panel_State events, after every
// step `active` is one of the four `PANELS`; `newResult` is true exactly when at least one
// `render-ended` has occurred and `downloadVisible` has been false at every step since the
// most recent `render-ended` (checked against a reference that replays the history); and
// for any render percent `p` in 0 to 100 or `null`, `downloadTabBadge(state, p).percent`
// equals `p` when `p !== null` and the Download_Panel is not visible, and `null` otherwise.
// **Validates: Requirements 5.11, 5.12, 5.13**

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  PANELS,
  downloadTabBadge,
  initialPanelState,
  panelReducer,
  type PanelState,
} from '../../src/core/panelState';
import { layoutModeArb, panelEventsArb, transcriptLikeArb } from './arbitraries';

/** Reference visibility rule, written independently of `downloadVisible`. */
function refDownloadVisible(s: PanelState): boolean {
  return s.mode === 'compact' ? s.active === 'download' : true;
}

const percentArb = fc.option(
  fc.oneof(fc.integer({ min: 0, max: 100 }), fc.double({ min: 0, max: 100, noNaN: true })),
  { nil: null },
);

describe('Property 70: Active Panel and New result marker invariant', () => {
  it('matches a history-replaying reference after every step', () => {
    fc.assert(
      fc.property(
        layoutModeArb,
        transcriptLikeArb,
        panelEventsArb,
        fc.array(percentArb, { minLength: 41, maxLength: 41 }),
        (mode, transcript, events, percents) => {
          let state = initialPanelState(mode, transcript);
          // Reference: has a render ended, and has Download been visible at any step
          // since (and including) the most recent render-ended.
          let renderEnded = false;
          let visibleSinceLastEnd = false;

          const check = (s: PanelState, p: number | null): void => {
            expect(PANELS).toContain(s.active);
            expect(s.newResult).toBe(renderEnded && !visibleSinceLastEnd);
            const expectedPercent = p !== null && !refDownloadVisible(s) ? p : null;
            expect(downloadTabBadge(s, p).percent).toBe(expectedPercent);
          };

          check(state, percents[0]!);
          events.forEach((event, i) => {
            state = panelReducer(state, event);
            if (event.type === 'render-ended') {
              renderEnded = true;
              visibleSinceLastEnd = false;
            }
            if (refDownloadVisible(state)) visibleSinceLastEnd = true;
            check(state, percents[i + 1]!);
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});
