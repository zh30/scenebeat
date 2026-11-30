// Feature: scenebeat-presenter-mode, Property 97: Wake lock policy. For any sequence of open, close,
// visible, hidden, granted, rejected, and released events (granted and rejected only after a request),
// every request occurs while open and visible; at most two requests per visible period; the first open
// or visible while open with no held lock requests; a close with a held lock releases once; a granted
// after close is released; and after any close no lock is held.
// **Validates: Requirements 9.1, 9.3, 9.4, 9.5**

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { initialWakeLock, wakeLockStep } from '../../src/core/wakeLockPolicy.ts';
import { wakeLockScenarioArb } from './arbitraries.ts';

/** Independent model of what the browser and the page have done so far (not the reducer's state). */
interface Model {
  open: boolean;
  visible: boolean;
  held: boolean;
  unanswered: number;
  periodRequests: number;
  rejectedInPeriod: boolean;
}

describe('Property 97: Wake lock policy', () => {
  it('requests and releases the wake lock only as the policy allows', () => {
    fc.assert(
      fc.property(wakeLockScenarioArb, ({ initialVisible, events }) => {
        let state = initialWakeLock(initialVisible);
        const m: Model = {
          open: false,
          visible: initialVisible,
          held: false,
          unanswered: 0,
          periodRequests: 0,
          rejectedInPeriod: false,
        };

        for (const event of events) {
          const before = { ...m };
          const { state: next, effects } = wakeLockStep(state, event);
          state = next;
          const requests = effects.filter((e) => e === 'request').length;
          const releases = effects.filter((e) => e === 'release').length;

          // Update the model with the event itself.
          switch (event.type) {
            case 'open':
              m.open = true;
              m.periodRequests = 0;
              m.rejectedInPeriod = false;
              break;
            case 'visible':
              m.visible = true;
              m.periodRequests = 0;
              m.rejectedInPeriod = false;
              break;
            case 'hidden':
              m.visible = false;
              break;
            case 'granted':
              m.unanswered -= 1;
              m.held = before.open;
              break;
            case 'rejected':
              m.unanswered -= 1;
              m.rejectedInPeriod = true;
              break;
            case 'released':
              m.held = false;
              break;
            case 'close':
              m.open = false;
              m.held = false;
              break;
          }

          // At most one request per step; never while closed, hidden, held, or pending (9.5, 9.4).
          expect(requests).toBeLessThanOrEqual(1);
          if (requests > 0) {
            expect(m.open).toBe(true);
            expect(m.visible).toBe(true);
            expect(m.held).toBe(false);
            expect(m.unanswered).toBe(0);
            // No retry after a rejection within the same period.
            expect(m.rejectedInPeriod).toBe(false);
          }
          m.periodRequests += requests;
          m.unanswered += requests;
          // At most two requests per visible period (9.4).
          expect(m.periodRequests).toBeLessThanOrEqual(2);

          // The first open, or visible while open, with no lock held or pending requests (9.1, 9.3).
          const opening = event.type === 'open' || (event.type === 'visible' && before.open);
          if (opening && m.visible && !before.held && before.unanswered === 0) {
            expect(requests).toBe(1);
          }

          // Releases: exactly one on close with a held lock, one for a grant after close, none otherwise (9.5).
          if (event.type === 'close') {
            expect(releases).toBe(before.held ? 1 : 0);
          } else if (event.type === 'granted') {
            expect(releases).toBe(before.open ? 0 : 1);
          } else {
            expect(releases).toBe(0);
          }

          // After any close no lock is held (9.5), and the reducer agrees with the model.
          if (!m.open) expect(state.held).toBe(false);
          expect(state.held).toBe(m.held);
          expect(state.pending).toBe(m.unanswered > 0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
