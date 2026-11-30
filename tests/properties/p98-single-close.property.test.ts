// Feature: scenebeat-presenter-mode, Property 98: Presenter mode closes once
// For any interleaving of `open`, `command exit`, `fullscreen-left`,
// `fullscreen-entered`, `fullscreen-failed`, navigation commands, and `sync`
// events (including `total = 0`), each `open` that opens is followed by at most
// one `closed` effect before the next opening; a `closed` effect is emitted
// exactly when the open state receives `command exit`, `fullscreen-left` on the
// `fullscreen` surface, or a `sync` with `total = 0`; `exit-fullscreen` is
// emitted only together with such a close and only when the surface was
// `fullscreen` or `pending`; `closed.index` equals the index of the state
// before the step; and no effect follows a `closed` effect within its step.
// **Validates: Requirements 8.1, 8.2, 8.3, 8.6, 10.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CLOSED, presenterStep, type PresenterEvent, type PresenterState } from '../../src/core/presenterState';
import { presenterEventsArb, presenterOpenEventArb } from './arbitraries';

function closesOpenState(s: Extract<PresenterState, { phase: 'open' }>, e: PresenterEvent): boolean {
  if (e.type === 'command') return e.command === 'exit';
  if (e.type === 'fullscreen-left') return s.surface === 'fullscreen';
  if (e.type === 'sync') return !(e.total >= 1);
  return false;
}

describe('Property 98: presenter mode closes once', () => {
  it('emits at most one closed per open period, last in its step, and ignores events after close', () => {
    fc.assert(
      fc.property(presenterOpenEventArb({ minTotal: 1 }), presenterEventsArb({ open: true }), (first, rest) => {
        let state: PresenterState = CLOSED;
        let closedThisPeriod = 0;

        for (const e of [first, ...rest]) {
          const prev = state;
          const { state: next, effects } = presenterStep(prev, e);
          const types = effects.map((f) => f.type);

          if (prev.phase === 'closed') {
            // Only an opening `open` does anything while closed (8.3).
            if (e.type === 'open' && e.total >= 1) {
              expect(next.phase).toBe('open');
              expect(types).not.toContain('closed');
              expect(types).not.toContain('exit-fullscreen');
              closedThisPeriod = 0;
            } else {
              expect(next).toBe(prev);
              expect(effects).toHaveLength(0);
            }
          } else {
            const shouldClose = closesOpenState(prev, e);
            const closedCount = types.filter((t) => t === 'closed').length;
            expect(closedCount).toBe(shouldClose ? 1 : 0);

            if (shouldClose) {
              closedThisPeriod += 1;
              expect(next).toEqual(CLOSED);
              // `closed` is last and carries the index before the step (8.1, 8.6, 10.5).
              expect(effects[effects.length - 1]).toEqual({ type: 'closed', index: prev.index });
              // exit-fullscreen only when the app still holds fullscreen (8.2).
              const needsExit =
                e.type !== 'fullscreen-left' && (prev.surface === 'fullscreen' || prev.surface === 'pending');
              expect(types).toEqual(needsExit ? ['exit-fullscreen', 'closed'] : ['closed']);
            } else {
              expect(next.phase).toBe('open');
              expect(types).not.toContain('exit-fullscreen');
            }
          }

          expect(closedThisPeriod).toBeLessThanOrEqual(1);
          state = next;
        }
      }),
      { numRuns: 100 },
    );
  });
});
