// Feature: scenebeat-presenter-mode, Property 94: Manual advance holds the Settled_Frame and never exits
// **Validates: Requirements 4.2, 4.3, 3.7**
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { elapsedAt, needsFrames, nextClock, type ClockState } from '../../src/core/previewClock';
import { presenterStep, CLOSED, type PresenterEffect, type PresenterState } from '../../src/core/presenterState';
import { EXIT_MS, settleTime } from '../../src/core/sceneMotion';
import { createPlaybackState, playbackReducer, type PlaybackState } from '../../src/playback/playbackReducer';
import { manualHoldScenarioArb } from './arbitraries';

describe('Property 94: Manual advance holds the Settled_Frame and never exits', () => {
  it('keeps the clock at or below the Settle_Time, paused, and before the Exit_Start', () => {
    fc.assert(
      fc.property(manualHoldScenarioArb, ({ durations, startIndex, openAtMs, commands, endMs }) => {
        const total = durations.length;
        const settleOf = (i: number) => settleTime(durations[i]);
        const exitOf = (i: number) => (i === total - 1 ? null : durations[i] - EXIT_MS);

        let playback: PlaybackState = playbackReducer(createPlaybackState(durations), {
          type: 'select',
          index: startIndex,
        });
        let presenter: PresenterState = CLOSED;
        let clock: ClockState | null = null;

        const apply = (effects: readonly PresenterEffect[]) => {
          for (const e of effects) {
            if (e.type === 'pause') playback = playbackReducer(playback, { type: 'pause' });
            else if (e.type === 'select') playback = playbackReducer(playback, { type: 'select', index: e.index });
            else if (e.type === 'play-from-elapsed') playback = playbackReducer(playback, { type: 'play' });
          }
        };

        const feedClock = (now: number) => {
          const i = playback.index;
          clock = nextClock(
            clock,
            {
              sceneId: `scene-${i}`,
              durationMs: durations[i],
              settleMs: settleOf(i),
              exitStartMs: exitOf(i),
              playing: playback.playing,
              remainingMs: playback.remainingMs,
            },
            now,
          );
        };

        // Playback corrections the presenter asks for after each playback change (4.2).
        const syncPresenter = () => {
          const step = presenterStep(presenter, {
            type: 'sync',
            total,
            storyboardChanged: false,
            playbackIndex: playback.index,
            playing: playback.playing,
          });
          presenter = step.state;
          apply(step.effects);
        };

        const check = (now: number) => {
          // usePlayback only ticks while playing; a tick while paused must not move anything.
          playback = playbackReducer(playback, { type: 'tick', elapsedMs: 16 });
          syncPresenter();
          feedClock(now);
          const c = clock as ClockState;
          const i = playback.index;
          const t = elapsedAt(c, now);
          expect(playback.playing).toBe(false);
          expect(presenter.phase === 'open' && presenter.index).toBe(i);
          expect(t).toBeGreaterThanOrEqual(0);
          expect(t).toBeLessThanOrEqual(settleOf(i));
          const exit = exitOf(i);
          if (exit !== null) expect(t).toBeLessThan(exit);
          if (t >= settleOf(i)) expect(needsFrames(c, now)).toBe(false);
        };

        // Opening: pause and hold the current Scene from elapsed 0.
        const opened = presenterStep(presenter, {
          type: 'open',
          index: playback.index,
          total,
          fullscreenAvailable: false,
        });
        presenter = opened.state;
        apply(opened.effects);
        syncPresenter();
        feedClock(openAtMs);
        expect(elapsedAt(clock as unknown as ClockState, openAtMs)).toBe(0);

        let last = openAtMs;
        const samplesBetween = (from: number, to: number) => {
          const i = playback.index;
          for (const at of [from + (to - from) / 2, from + settleOf(i), from + durations[i], to]) {
            if (at > from && at <= to) check(at);
          }
        };

        for (const { atMs, command } of commands) {
          samplesBetween(last, atMs);
          const before = playback.index;
          const step = presenterStep(presenter, { type: 'command', command });
          presenter = step.state;
          apply(step.effects);
          syncPresenter();
          feedClock(atMs);
          if (playback.index !== before) {
            expect(elapsedAt(clock as unknown as ClockState, atMs)).toBe(0);
          }
          check(atMs);
          last = atMs;
        }
        samplesBetween(last, endMs);
        check(endMs);
      }),
      { numRuns: 100 },
    );
  });
});
