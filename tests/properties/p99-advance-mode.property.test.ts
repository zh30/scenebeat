// Feature: scenebeat-presenter-mode, Property 99: Advance mode transitions
// For any opening (any index and total) and sequence of `set-mode`, `hidden`,
// `command`, and `sync` events, the state opens in `manual`; it is `auto`
// exactly when the last of the mode-changing events was `set-mode auto`, where
// the mode-changing events are `set-mode`, `hidden`, a `sync` with `playing`
// false while `auto`, and a `sync` with `storyboardChanged`; each change from
// `manual` to `auto` emits exactly one `play-from-elapsed`; each change from
// `auto` to `manual` by `set-mode` or `hidden` emits exactly one `pause`; and
// `set-mode` to the current mode emits nothing.
// **Validates: Requirements 4.1, 5.2, 5.5, 5.6, 5.7, 10.7**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CLOSED,
  presenterStep,
  type AdvanceMode,
  type PresenterEffect,
  type PresenterEvent,
  type PresenterState,
} from '../../src/core/presenterState';
import { presenterScenarioArb } from './arbitraries';

type OpenState = Extract<PresenterState, { phase: 'open' }>;

function expectOpen(s: PresenterState): asserts s is OpenState {
  expect(s.phase).toBe('open');
}

function count(effects: readonly PresenterEffect[], type: PresenterEffect['type']): number {
  return effects.filter((f) => f.type === type).length;
}

/** The mode a mode-changing event sets from `mode`, or null when the event does not change the mode. */
function modelMode(mode: AdvanceMode, e: PresenterEvent): AdvanceMode | null {
  switch (e.type) {
    case 'set-mode':
      return e.mode;
    case 'hidden':
      return 'manual';
    case 'sync':
      if (e.storyboardChanged) return 'manual';
      if (mode === 'auto' && !e.playing) return 'manual';
      return null;
    default:
      return null;
  }
}

describe('Property 99: advance mode transitions', () => {
  it('follows the last mode-changing event and emits one effect per mode change', () => {
    fc.assert(
      fc.property(presenterScenarioArb({ exit: false, fullscreen: false, minSyncTotal: 1 }), (sc) => {
        const opened = presenterStep(CLOSED, sc.open);
        let state = opened.state;
        expectOpen(state);
        expect(state.mode).toBe('manual');
        expect(count(opened.effects, 'play-from-elapsed')).toBe(0);

        let expected: AdvanceMode = 'manual';
        for (const e of sc.events) {
          const before: OpenState = state;
          const { state: next, effects } = presenterStep(before, e);
          expectOpen(next);

          expected = modelMode(expected, e) ?? expected;
          expect(next.mode).toBe(expected);

          const toAuto = before.mode === 'manual' && next.mode === 'auto';
          expect(count(effects, 'play-from-elapsed')).toBe(toAuto ? 1 : 0);

          if (e.type === 'set-mode' || e.type === 'hidden') {
            // Mode events never move the index.
            expect(next.index).toBe(before.index);
            const toManual = before.mode === 'auto' && next.mode === 'manual';
            expect(count(effects, 'pause')).toBe(toManual ? 1 : 0);
            if (e.type === 'set-mode' && e.mode === before.mode) expect(effects).toEqual([]);
            if (!toAuto && !toManual) expect(effects).toEqual([]);
          }

          if (e.type === 'sync' && !e.storyboardChanged && before.mode === 'auto' && !e.playing) {
            // The end of Auto_Advance returns to manual without moving the index.
            expect(next.index).toBe(before.index);
          }

          state = next;
        }
      }),
      { numRuns: 100 },
    );
  });
});
