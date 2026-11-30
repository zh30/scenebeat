// Unit tests for the Preview_Clock (scenebeat-scene-visuals Requirement 18).
import { describe, expect, it } from 'vitest';
import { elapsedAt, needsFrames, nextClock, settledClock, type ClockInput } from '../src/core/previewClock';

const input = (over: Partial<ClockInput> = {}): ClockInput => ({
  sceneId: 'a',
  durationMs: 3000,
  settleMs: 1200,
  exitStartMs: 2760,
  playing: true,
  remainingMs: 3000,
  ...over,
});

describe('Preview_Clock', () => {
  it('anchors a playing scene on Display_Duration minus the remaining time', () => {
    const c = nextClock(null, input({ remainingMs: 2000 }), 100);
    expect(c.mode).toBe('playing');
    expect(elapsedAt(c, 100)).toBe(1000);
    expect(elapsedAt(c, 600)).toBe(1500);
    expect(elapsedAt(c, 10_000)).toBe(3000);
    expect(needsFrames(c, 600)).toBe(true);
    expect(needsFrames(c, 10_000)).toBe(false);
  });

  it('replays the entrance once for a paused scene change, then stops', () => {
    const c = nextClock(null, input({ playing: false }), 0);
    expect(c.mode).toBe('replay');
    expect(elapsedAt(c, 500)).toBe(500);
    expect(elapsedAt(c, 5000)).toBe(1200);
    expect(needsFrames(c, 1199)).toBe(true);
    expect(needsFrames(c, 1200)).toBe(false);
  });

  it('freezes on pause, at the Exit_Start during the exit', () => {
    const playing = nextClock(null, input(), 0);
    const paused = nextClock(playing, input({ playing: false, remainingMs: 2000 }), 1000);
    expect(paused.mode).toBe('frozen');
    expect(elapsedAt(paused, 9999)).toBe(1000);
    expect(needsFrames(paused, 9999)).toBe(false);
    const late = nextClock(playing, input({ playing: false, remainingMs: 100 }), 2900);
    expect(elapsedAt(late, 2900)).toBe(2760);
  });

  it('resumes from the remaining time and keeps the state on unrelated inputs', () => {
    const paused = nextClock(null, input({ playing: false }), 0);
    const resumed = nextClock(paused, input({ remainingMs: 1500 }), 4000);
    expect(elapsedAt(resumed, 4000)).toBe(1500);
    expect(nextClock(resumed, input({ remainingMs: 1500 }), 4500)).toBe(resumed);
  });

  it('keeps the last scene at its end', () => {
    const c = nextClock(null, input({ exitStartMs: null, remainingMs: 0 }), 0);
    expect(elapsedAt(c, 100)).toBe(3000);
    expect(needsFrames(c, 100)).toBe(false);
  });
});

// scenebeat-presenter-mode criterion 8.3: the Player after Presenter_Mode closes.
describe('settledClock', () => {
  const playingMid = nextClock(null, input({ remainingMs: 2500 }), 0); // elapsed 500, mid-entrance
  const replay = nextClock(null, input({ playing: false }), 0);
  const frozenExit = nextClock(nextClock(null, input(), 0), input({ playing: false, remainingMs: 100 }), 2900);

  it.each([
    ['playing mid-entrance', playingMid, 200],
    ['replay', replay, 300],
    ['frozen in the Exit_Phase', frozenExit, 2900],
  ])('freezes at the Settle_Time from %s and needs no frames', (_name, c, now) => {
    const s = settledClock(c, now);
    expect(s.mode).toBe('frozen');
    expect(s.playing).toBe(false);
    expect(elapsedAt(s, now)).toBe(1200);
    expect(elapsedAt(s, now + 10_000)).toBe(1200);
    expect(needsFrames(s, now)).toBe(false);
    expect(needsFrames(s, now + 10_000)).toBe(false);
  });

  it('keeps the settled clock on a later paused input for the same sceneId', () => {
    const s = settledClock(playingMid, 200);
    const next = nextClock(s, input({ playing: false, remainingMs: 2500 }), 900);
    expect(next).toBe(s);
    expect(elapsedAt(next, 900)).toBe(1200);
    expect(needsFrames(next, 900)).toBe(false);
  });
});
