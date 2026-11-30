// Feature: scenebeat-presenter-mode, Property 96: Control visibility model
// For any opening time and sequence of `activity`, `reveal`, `focus` (inside
// or outside, keyboard or pointer), `hover`, and `navigation` events at
// non-decreasing times, and any query time after the last event,
// `controlsShown` is true exactly when keyboard focus is inside the controls,
// or the pointer is over them, or the query time is less than 2000 ms after
// the latest of the opening, the last `activity`, and the last `reveal`;
// `navigation` events and pointer-modality focus never change the result; and
// `hideDueAt` is null exactly when focus or hover keeps the controls shown and
// otherwise equals that latest time plus 2000 ms.
// **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  controlsShown,
  hideDueAt,
  initialVisibility,
  visibilityStep,
  type VisibilityEvent,
} from '../../src/core/controlVisibility';
import { visibilityScenarioArb, type VisibilityScenario } from './arbitraries';

const DELAY = 2000;

interface Model {
  lastActivity: number;
  keyboardInside: boolean;
  hoverInside: boolean;
}

/** Independent reference: replay the events into plain flags. */
function model(sc: VisibilityScenario): Model {
  let lastActivity = sc.openAt;
  let keyboardInside = false;
  let hoverInside = false;
  for (const { atMs, event } of sc.events) {
    if (event.type === 'activity' || event.type === 'reveal') lastActivity = atMs;
    else if (event.type === 'focus') keyboardInside = event.keyboard ? event.inside : false;
    else if (event.type === 'hover') hoverInside = event.inside;
  }
  return { lastActivity, keyboardInside, hoverInside };
}

function run(openAt: number, events: VisibilityEvent[], queryAt: number) {
  let s = initialVisibility(openAt);
  for (const e of events) s = visibilityStep(s, e);
  return { shown: controlsShown(s, queryAt), due: hideDueAt(s) };
}

describe('Property 96: control visibility model', () => {
  it('matches the reference model; navigation and pointer focus change nothing', () => {
    fc.assert(
      fc.property(visibilityScenarioArb, (sc) => {
        const events = sc.events.map((x) => x.event);
        const actual = run(sc.openAt, events, sc.queryAt);
        const m = model(sc);
        const kept = m.keyboardInside || m.hoverInside;

        expect(actual.shown).toBe(kept || sc.queryAt - m.lastActivity < DELAY);
        expect(actual.due).toBe(kept ? null : m.lastActivity + DELAY);

        // Dropping every navigation event gives the same result (7.6).
        const withoutNav = run(
          sc.openAt,
          events.filter((e) => e.type !== 'navigation'),
          sc.queryAt,
        );
        expect(withoutNav).toEqual(actual);

        // Pointer-modality focus inside acts exactly like focus leaving: it
        // neither keeps the controls shown nor restarts the delay (7.5).
        const pointerAsOutside = run(
          sc.openAt,
          events.map((e): VisibilityEvent =>
            e.type === 'focus' && !e.keyboard ? { type: 'focus', inside: false, keyboard: true } : e,
          ),
          sc.queryAt,
        );
        expect(pointerAsOutside).toEqual(actual);
      }),
      { numRuns: 100 },
    );
  });
});
