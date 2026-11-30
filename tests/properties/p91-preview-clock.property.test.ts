// Feature: scenebeat-scene-visuals, Property 91: Preview clock
// For any sequence of playback events (play, pause, scene change, retime,
// ratio change) at increasing times, the elapsed time stays within
// `[0, Display_Duration]`, a paused scene never shows the Exit_Phase, a scene
// change while paused restarts at 0 and stops at the Settle_Time, an
// aspect-ratio change keeps the elapsed time, and `needsFrames` is false
// whenever the clock is frozen or has reached the Settle_Time in `replay`.
// **Validates: Requirements 18.1, 18.2, 18.3, 18.4, 18.6**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { elapsedAt, needsFrames, nextClock, type ClockInput, type ClockState } from '../../src/core/previewClock';
import { settleTime } from '../../src/core/sceneMotion';
import { playbackScenarioArb } from './arbitraries';

describe('Property 91: preview clock', () => {
  it('stays in range and follows the event rules', () => {
    fc.assert(
      fc.property(playbackScenarioArb, fc.integer({ min: 0, max: 5000 }), (sc, probe) => {
        let sceneN = 0;
        let revision = 0;
        let durationMs = sc.initial.durationMs;
        let playing = sc.initial.playing;
        let lastAt = sc.startMs;
        let clock: ClockState | null = null;
        const make = (remainingMs: number): ClockInput => ({
          sceneId: `s${sceneN}-r${revision}`,
          durationMs,
          settleMs: settleTime(durationMs),
          exitStartMs: durationMs - 240,
          playing,
          remainingMs,
        });
        const remaining = (now: number) => (clock ? durationMs - elapsedAt(clock, now) : durationMs);
        clock = nextClock(null, make(durationMs), sc.startMs);
        const check = (c: ClockState, now: number) => {
          const t = elapsedAt(c, now);
          expect(t).toBeGreaterThanOrEqual(0);
          expect(t).toBeLessThanOrEqual(c.durationMs);
          if (!c.playing) {
            expect(t).toBeLessThanOrEqual(c.exitStartMs ?? c.durationMs);
            if (c.mode === 'frozen') expect(needsFrames(c, now)).toBe(false);
            if (c.mode === 'replay' && t >= c.settleMs) expect(needsFrames(c, now)).toBe(false);
          }
        };
        check(clock, sc.startMs);
        for (const ev of sc.events) {
          const before: ClockState = clock!;
          const rem = remaining(ev.atMs);
          if (ev.type === 'play') playing = true;
          else if (ev.type === 'pause') playing = false;
          else if (ev.type === 'scene-change') {
            sceneN += 1;
            durationMs = ev.durationMs;
          } else if (ev.type === 'retime') durationMs = ev.durationMs;
          if (ev.type === 'scene-change' || ev.type === 'retime') revision += 1;
          const changed = ev.type === 'scene-change' || ev.type === 'retime';
          clock = nextClock(before, make(changed ? durationMs : Math.max(0, rem)), ev.atMs);
          if (ev.type === 'ratio-change') expect(clock).toBe(before);
          if (changed && !playing) {
            expect(clock.mode).toBe('replay');
            expect(elapsedAt(clock, ev.atMs)).toBe(0);
            expect(elapsedAt(clock, ev.atMs + 100_000)).toBe(settleTime(durationMs));
          }
          check(clock, ev.atMs);
          check(clock, ev.atMs + probe);
          lastAt = ev.atMs;
        }
        check(clock!, lastAt + probe);
      }),
      { numRuns: 100 },
    );
  });
});
