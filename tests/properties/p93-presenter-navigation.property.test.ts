// Feature: scenebeat-presenter-mode, Property 93: Navigation stays in range and moves only on commands in manual mode
// For any total of at least 1, start index, and sequence of `command`,
// `set-mode`, `hidden`, and `sync` events (random `playbackIndex`, `playing`,
// `total` from 1 to 20, and `storyboardChanged`), after every step of an open
// Presenter_State the index lies in `[0, total - 1]`; `next` and `previous`
// change the index by exactly one except at the ends, where the index and
// effects are unchanged; `first` and `last` reach index 0 and `total - 1`; a
// `select` effect is emitted exactly when a command changes the index, with
// that index; a `sync` in `manual` never changes the index; and a `sync` with
// `storyboardChanged` yields `min(previous index, total - 1)`.
// **Validates: Requirements 4.4, 4.5, 4.6, 4.7, 4.8, 5.4, 10.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CLOSED, presenterStep, type PresenterState } from '../../src/core/presenterState';
import { presenterScenarioArb } from './arbitraries';

type OpenState = Extract<PresenterState, { phase: 'open' }>;

function expectOpen(s: PresenterState): asserts s is OpenState {
  expect(s.phase).toBe('open');
}

describe('Property 93: presenter navigation', () => {
  it('stays in range and moves only on commands in manual mode', () => {
    fc.assert(
      fc.property(presenterScenarioArb({ exit: false, fullscreen: false, minSyncTotal: 1 }), (sc) => {
        let state = presenterStep(CLOSED, sc.open).state;
        expectOpen(state);
        expect(state.index).toBeGreaterThanOrEqual(0);
        expect(state.index).toBeLessThanOrEqual(state.total - 1);

        for (const ev of sc.events) {
          const before: OpenState = state;
          const { state: after, effects } = presenterStep(before, ev);
          expectOpen(after);
          expect(Number.isInteger(after.index)).toBe(true);
          expect(after.index).toBeGreaterThanOrEqual(0);
          expect(after.index).toBeLessThanOrEqual(after.total - 1);

          if (ev.type === 'command') {
            const last = before.total - 1;
            let expected: number;
            switch (ev.command) {
              case 'next':
                expected = before.index === last ? before.index : before.index + 1;
                break;
              case 'previous':
                expected = before.index === 0 ? 0 : before.index - 1;
                break;
              case 'first':
                expected = 0;
                break;
              default:
                expected = last;
            }
            expect(after.index).toBe(expected);
            expect(after.total).toBe(before.total);
            expect(after.mode).toBe(before.mode);
            const selects = effects.filter((f) => f.type === 'select');
            if (expected !== before.index) {
              expect(selects).toEqual([{ type: 'select', index: expected }]);
            } else {
              expect(after).toEqual(before);
              expect(effects).toEqual([]);
            }
          } else if (ev.type === 'sync') {
            if (ev.storyboardChanged) {
              expect(after.total).toBe(ev.total);
              expect(after.index).toBe(Math.min(before.index, ev.total - 1));
              expect(after.mode).toBe('manual');
            } else {
              expect(after.total).toBe(before.total);
              if (before.mode === 'manual') expect(after.index).toBe(before.index);
            }
          } else {
            // set-mode and hidden never move the index.
            expect(after.index).toBe(before.index);
            expect(after.total).toBe(before.total);
            expect(effects.some((f) => f.type === 'select')).toBe(false);
          }
          state = after;
        }
      }),
      { numRuns: 100 },
    );
  });
});
