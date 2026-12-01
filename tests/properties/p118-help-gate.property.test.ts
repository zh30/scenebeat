// Feature: scenebeat-help-guide, Property 118: Help gate
// For any sequence of 0 to 40 Help_Gate events (`open-help`, `close-help`,
// `confirm-opened`, `confirm-closed`, `presenter-opened`, `presenter-closed`, and `sync`
// with generated flags) applied with `helpGateStep` from `INITIAL_HELP_GATE`, after every
// event at most one of `help`, `confirm`, and `presenting` is true;
// `helpGateView(s).buttonShown` equals `!s.presenting` and `dialogOpen` implies
// `buttonShown`; an event that opens a Replace_Confirmation or Presenter_Mode while the
// Help_Dialog is open leaves `help` false and `userCloses` unchanged; `userCloses` grows by
// exactly one on each `close-help` applied while `help` is true and never otherwise; and
// `open-help` while `confirm` or `presenting` is true returns the same state.
// **Validates: Requirements 3.1, 3.5, 3.6, 3.9**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  INITIAL_HELP_GATE,
  helpGateStep,
  helpGateView,
  type HelpGateEvent,
} from '../../src/core/helpGate';
import { helpGateEventsArb } from './arbitraries';

/** True for an event that asks to open a Replace_Confirmation or Presenter_Mode. */
function opensModal(e: HelpGateEvent): boolean {
  if (e.type === 'confirm-opened' || e.type === 'presenter-opened') return true;
  return e.type === 'sync' && (e.confirm || e.presenting);
}

describe('Property 118: Help gate', () => {
  it('keeps one modal surface at a time and counts only user closes', () => {
    fc.assert(
      fc.property(helpGateEventsArb, (events) => {
        let s = INITIAL_HELP_GATE;
        for (const e of events) {
          const next = helpGateStep(s, e);

          // At most one modal surface.
          const open = [next.help, next.confirm, next.presenting].filter(Boolean).length;
          expect(open).toBeLessThanOrEqual(1);

          // View rules.
          const view = helpGateView(next);
          expect(view.buttonShown).toBe(!next.presenting);
          if (view.dialogOpen) expect(view.buttonShown).toBe(true);

          // A confirmation or presentation opened over help closes help silently.
          if (s.help && opensModal(e)) {
            expect(next.confirm || next.presenting).toBe(true);
            expect(next.help).toBe(false);
            expect(next.userCloses).toBe(s.userCloses);
          }

          // userCloses grows by one exactly on a close-help while help is open.
          const userClose = e.type === 'close-help' && s.help;
          expect(next.userCloses).toBe(s.userCloses + (userClose ? 1 : 0));

          // open-help is ignored while blocked.
          if (e.type === 'open-help' && (s.confirm || s.presenting)) {
            expect(next).toBe(s);
          }

          s = next;
        }
      }),
      { numRuns: 100 },
    );
  });
});
