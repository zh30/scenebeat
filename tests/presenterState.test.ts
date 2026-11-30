// Unit tests for the Presenter_State reducer (src/core/presenterState.ts): every row of the
// design's transition table plus the stale-button open, the close-once rule, and the
// Auto-advance-at-end case.
// Requirements 2.1, 2.2, 4.1, 4.5–4.7, 5.2, 5.5–5.7, 8.1, 8.2, 8.6, 10.4, 10.5.
import { describe, expect, it } from 'vitest';
import {
  CLOSED,
  presenterStep,
  type AdvanceMode,
  type PresenterEvent,
  type PresenterState,
} from '../src/core/presenterState';
import type { SurfaceKind } from '../src/core/presenterKeys';

function open(
  overrides: Partial<{ surface: SurfaceKind; mode: AdvanceMode; index: number; total: number }> = {},
): PresenterState {
  return { phase: 'open', surface: 'fullscreen', mode: 'manual', index: 2, total: 5, ...overrides };
}

function sync(
  overrides: Partial<Extract<PresenterEvent, { type: 'sync' }>> = {},
): PresenterEvent {
  return { type: 'sync', total: 5, storyboardChanged: false, playbackIndex: 2, playing: false, ...overrides };
}

describe('presenterStep: opening', () => {
  it('opens on the pending surface in manual, pauses, then requests fullscreen (2.1, 4.1)', () => {
    const step = presenterStep(CLOSED, { type: 'open', index: 3, total: 5, fullscreenAvailable: true });
    expect(step.state).toEqual({ phase: 'open', surface: 'pending', mode: 'manual', index: 3, total: 5 });
    expect(step.effects).toEqual([{ type: 'pause' }, { type: 'request-fullscreen' }]);
  });

  it('opens on the overlay without a fullscreen request when fullscreen is unavailable (2.2)', () => {
    const step = presenterStep(CLOSED, { type: 'open', index: 0, total: 3, fullscreenAvailable: false });
    expect(step.state).toEqual({ phase: 'open', surface: 'overlay', mode: 'manual', index: 0, total: 3 });
    expect(step.effects).toEqual([{ type: 'pause' }]);
  });

  it('clamps the opening index into [0, total - 1]', () => {
    const high = presenterStep(CLOSED, { type: 'open', index: 9, total: 4, fullscreenAvailable: false });
    expect(high.state).toMatchObject({ index: 3 });
    const low = presenterStep(CLOSED, { type: 'open', index: -2, total: 4, fullscreenAvailable: false });
    expect(low.state).toMatchObject({ index: 0 });
  });

  it('ignores open with total = 0 (stale enabled Present button)', () => {
    const step = presenterStep(CLOSED, { type: 'open', index: 0, total: 0, fullscreenAvailable: true });
    expect(step.state).toEqual(CLOSED);
    expect(step.effects).toEqual([]);
  });

  it('ignores open while already open', () => {
    const s = open();
    const step = presenterStep(s, { type: 'open', index: 0, total: 5, fullscreenAvailable: true });
    expect(step.state).toEqual(s);
    expect(step.effects).toEqual([]);
  });

  it('ignores every event other than open while closed', () => {
    const events: PresenterEvent[] = [
      { type: 'fullscreen-entered' },
      { type: 'fullscreen-failed' },
      { type: 'fullscreen-left' },
      { type: 'command', command: 'next' },
      { type: 'command', command: 'exit' },
      { type: 'set-mode', mode: 'auto' },
      { type: 'hidden' },
      sync({ total: 0 }),
      sync({ playing: true }),
    ];
    for (const e of events) {
      const step = presenterStep(CLOSED, e);
      expect(step.state).toEqual(CLOSED);
      expect(step.effects).toEqual([]);
    }
  });
});

describe('presenterStep: fullscreen surface', () => {
  it('moves pending to fullscreen on fullscreen-entered', () => {
    const step = presenterStep(open({ surface: 'pending' }), { type: 'fullscreen-entered' });
    expect(step.state).toEqual(open({ surface: 'fullscreen' }));
    expect(step.effects).toEqual([]);
  });

  it('moves pending to overlay on fullscreen-failed (2.2)', () => {
    const step = presenterStep(open({ surface: 'pending' }), { type: 'fullscreen-failed' });
    expect(step.state).toEqual(open({ surface: 'overlay' }));
    expect(step.effects).toEqual([]);
  });

  it('moves overlay to fullscreen on a late fullscreen-entered', () => {
    const step = presenterStep(open({ surface: 'overlay' }), { type: 'fullscreen-entered' });
    expect(step.state).toEqual(open({ surface: 'fullscreen' }));
    expect(step.effects).toEqual([]);
  });

  it('treats duplicate fullscreen events as no-ops', () => {
    const fs = open({ surface: 'fullscreen' });
    expect(presenterStep(fs, { type: 'fullscreen-entered' })).toEqual({ state: fs, effects: [] });
    expect(presenterStep(fs, { type: 'fullscreen-failed' })).toEqual({ state: fs, effects: [] });
    const overlay = open({ surface: 'overlay' });
    expect(presenterStep(overlay, { type: 'fullscreen-failed' })).toEqual({ state: overlay, effects: [] });
  });

  it('closes on fullscreen-left from the fullscreen surface with closed(index) only (8.2)', () => {
    const step = presenterStep(open({ surface: 'fullscreen', index: 4 }), { type: 'fullscreen-left' });
    expect(step.state).toEqual(CLOSED);
    expect(step.effects).toEqual([{ type: 'closed', index: 4 }]);
  });

  it('ignores fullscreen-left on the pending and overlay surfaces', () => {
    for (const surface of ['pending', 'overlay'] as const) {
      const s = open({ surface });
      expect(presenterStep(s, { type: 'fullscreen-left' })).toEqual({ state: s, effects: [] });
    }
  });
});

describe('presenterStep: navigation commands', () => {
  it('next, previous, first, last move the index and select it (4.5, 4.6, 4.7)', () => {
    const s = open({ index: 2, total: 5 });
    expect(presenterStep(s, { type: 'command', command: 'next' })).toEqual({
      state: open({ index: 3 }),
      effects: [{ type: 'select', index: 3 }],
    });
    expect(presenterStep(s, { type: 'command', command: 'previous' })).toEqual({
      state: open({ index: 1 }),
      effects: [{ type: 'select', index: 1 }],
    });
    expect(presenterStep(s, { type: 'command', command: 'first' })).toEqual({
      state: open({ index: 0 }),
      effects: [{ type: 'select', index: 0 }],
    });
    expect(presenterStep(s, { type: 'command', command: 'last' })).toEqual({
      state: open({ index: 4 }),
      effects: [{ type: 'select', index: 4 }],
    });
  });

  it('emits nothing when a command leaves the index unchanged at the ends', () => {
    const first = open({ index: 0 });
    expect(presenterStep(first, { type: 'command', command: 'previous' })).toEqual({ state: first, effects: [] });
    expect(presenterStep(first, { type: 'command', command: 'first' })).toEqual({ state: first, effects: [] });
    const last = open({ index: 4 });
    expect(presenterStep(last, { type: 'command', command: 'next' })).toEqual({ state: last, effects: [] });
    expect(presenterStep(last, { type: 'command', command: 'last' })).toEqual({ state: last, effects: [] });
  });

  it('keeps the auto mode on a navigation command', () => {
    const step = presenterStep(open({ mode: 'auto', index: 1 }), { type: 'command', command: 'next' });
    expect(step.state).toEqual(open({ mode: 'auto', index: 2 }));
    expect(step.effects).toEqual([{ type: 'select', index: 2 }]);
  });
});

describe('presenterStep: exit', () => {
  it('exits fullscreen then reports closed(index) from fullscreen and pending (8.1, 8.6)', () => {
    for (const surface of ['fullscreen', 'pending'] as const) {
      const step = presenterStep(open({ surface, index: 3 }), { type: 'command', command: 'exit' });
      expect(step.state).toEqual(CLOSED);
      expect(step.effects).toEqual([{ type: 'exit-fullscreen' }, { type: 'closed', index: 3 }]);
    }
  });

  it('reports only closed(index) from the overlay', () => {
    const step = presenterStep(open({ surface: 'overlay', index: 1 }), { type: 'command', command: 'exit' });
    expect(step.state).toEqual(CLOSED);
    expect(step.effects).toEqual([{ type: 'closed', index: 1 }]);
  });

  it('ignores a second close event after close (8.6)', () => {
    const first = presenterStep(open({ surface: 'fullscreen' }), { type: 'command', command: 'exit' });
    expect(first.effects.filter((e) => e.type === 'closed')).toHaveLength(1);
    const second = presenterStep(first.state, { type: 'fullscreen-left' });
    expect(second).toEqual({ state: CLOSED, effects: [] });
    const third = presenterStep(second.state, { type: 'command', command: 'exit' });
    expect(third).toEqual({ state: CLOSED, effects: [] });
  });
});

describe('presenterStep: advance mode', () => {
  it('set-mode auto from manual plays from the elapsed time (5.2)', () => {
    const step = presenterStep(open(), { type: 'set-mode', mode: 'auto' });
    expect(step.state).toEqual(open({ mode: 'auto' }));
    expect(step.effects).toEqual([{ type: 'play-from-elapsed' }]);
  });

  it('set-mode manual from auto pauses (5.6)', () => {
    const step = presenterStep(open({ mode: 'auto' }), { type: 'set-mode', mode: 'manual' });
    expect(step.state).toEqual(open({ mode: 'manual' }));
    expect(step.effects).toEqual([{ type: 'pause' }]);
  });

  it('hidden in auto returns to manual and pauses (5.7)', () => {
    const step = presenterStep(open({ mode: 'auto' }), { type: 'hidden' });
    expect(step.state).toEqual(open({ mode: 'manual' }));
    expect(step.effects).toEqual([{ type: 'pause' }]);
  });

  it('set-mode to the current mode and hidden in manual emit nothing', () => {
    const manual = open();
    expect(presenterStep(manual, { type: 'set-mode', mode: 'manual' })).toEqual({ state: manual, effects: [] });
    expect(presenterStep(manual, { type: 'hidden' })).toEqual({ state: manual, effects: [] });
    const auto = open({ mode: 'auto' });
    expect(presenterStep(auto, { type: 'set-mode', mode: 'auto' })).toEqual({ state: auto, effects: [] });
  });
});

describe('presenterStep: sync', () => {
  it('closes on total = 0 like command exit (10.5)', () => {
    const fs = presenterStep(open({ surface: 'fullscreen', index: 2 }), sync({ total: 0 }));
    expect(fs.state).toEqual(CLOSED);
    expect(fs.effects).toEqual([{ type: 'exit-fullscreen' }, { type: 'closed', index: 2 }]);
    const overlay = presenterStep(open({ surface: 'overlay', index: 2 }), sync({ total: 0 }));
    expect(overlay.state).toEqual(CLOSED);
    expect(overlay.effects).toEqual([{ type: 'closed', index: 2 }]);
  });

  it('clamps the index on a changed storyboard, updates total, returns to manual (10.4)', () => {
    const step = presenterStep(
      open({ mode: 'auto', index: 4, total: 5 }),
      sync({ total: 3, storyboardChanged: true, playbackIndex: 0, playing: true }),
    );
    expect(step.state).toEqual(open({ mode: 'manual', index: 2, total: 3 }));
    expect(step.effects).toEqual([{ type: 'select', index: 2 }]);
  });

  it('emits no select on a changed storyboard when playback already shows the index', () => {
    const step = presenterStep(
      open({ index: 1, total: 5 }),
      sync({ total: 8, storyboardChanged: true, playbackIndex: 1 }),
    );
    expect(step.state).toEqual(open({ index: 1, total: 8 }));
    expect(step.effects).toEqual([]);
  });

  it('auto with playing false returns to manual without effects (5.5)', () => {
    const step = presenterStep(open({ mode: 'auto', index: 2 }), sync({ playbackIndex: 2, playing: false }));
    expect(step.state).toEqual(open({ mode: 'manual', index: 2 }));
    expect(step.effects).toEqual([]);
  });

  it('auto while playing adopts the playback index (Auto_Advance tick)', () => {
    const step = presenterStep(open({ mode: 'auto', index: 2 }), sync({ playbackIndex: 3, playing: true }));
    expect(step.state).toEqual(open({ mode: 'auto', index: 3 }));
    expect(step.effects).toEqual([]);
  });

  it('auto while playing on the same index is a no-op', () => {
    const s = open({ mode: 'auto', index: 2 });
    expect(presenterStep(s, sync({ playbackIndex: 2, playing: true }))).toEqual({ state: s, effects: [] });
  });

  it('manual never moves the index and selects the held Scene back', () => {
    const s = open({ index: 2 });
    expect(presenterStep(s, sync({ playbackIndex: 3, playing: false }))).toEqual({
      state: s,
      effects: [{ type: 'select', index: 2 }],
    });
  });

  it('manual pauses playing playback', () => {
    const s = open({ index: 2 });
    expect(presenterStep(s, sync({ playbackIndex: 2, playing: true }))).toEqual({
      state: s,
      effects: [{ type: 'pause' }],
    });
    expect(presenterStep(s, sync({ playbackIndex: 4, playing: true }))).toEqual({
      state: s,
      effects: [{ type: 'pause' }, { type: 'select', index: 2 }],
    });
  });

  it('manual with matching paused playback is a no-op', () => {
    const s = open({ index: 2 });
    expect(presenterStep(s, sync())).toEqual({ state: s, effects: [] });
  });
});

describe('presenterStep: Auto-advance turned on at the end of the last Scene', () => {
  it('plays from elapsed, then the next sync with playing false returns to manual', () => {
    const atEnd = open({ index: 4, total: 5 });
    const on = presenterStep(atEnd, { type: 'set-mode', mode: 'auto' });
    expect(on.state).toEqual(open({ mode: 'auto', index: 4, total: 5 }));
    expect(on.effects).toEqual([{ type: 'play-from-elapsed' }]);

    const ended = presenterStep(on.state, sync({ total: 5, playbackIndex: 4, playing: false }));
    expect(ended.state).toEqual(open({ mode: 'manual', index: 4, total: 5 }));
    expect(ended.effects).toEqual([]);
  });
});
