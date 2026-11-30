import { describe, expect, it } from 'vitest';
import {
  initialWakeLock,
  MAX_REQUESTS_PER_VISIBLE_PERIOD,
  wakeLockStep,
  type WakeLockEffect,
  type WakeLockEvent,
  type WakeLockState,
} from '../src/core/wakeLockPolicy.ts';

// Requirements 9.1 to 9.5: when Presenter_Mode requests and releases a screen wake lock.

/** Runs events from `start` and returns the final state and the effects of each step. */
function run(
  start: WakeLockState,
  events: readonly WakeLockEvent['type'][],
): { state: WakeLockState; effects: (readonly WakeLockEffect[])[] } {
  let state = start;
  const effects: (readonly WakeLockEffect[])[] = [];
  for (const type of events) {
    const out = wakeLockStep(state, { type } as WakeLockEvent);
    state = out.state;
    effects.push(out.effects);
  }
  return { state, effects };
}

describe('Wake_Lock_Policy', () => {
  it('allows 2 requests per visible period', () => {
    expect(MAX_REQUESTS_PER_VISIBLE_PERIOD).toBe(2);
  });

  it('starts closed with nothing held', () => {
    expect(initialWakeLock(true)).toEqual({
      open: false,
      visible: true,
      held: false,
      pending: false,
      requests: 0,
    });
  });

  it('requests on open and holds the grant (9.1)', () => {
    const { state, effects } = run(initialWakeLock(true), ['open', 'granted']);
    expect(effects).toEqual([['request'], []]);
    expect(state).toMatchObject({ open: true, held: true, pending: false, requests: 1 });
  });

  it('does not request on open while the page is hidden', () => {
    const { effects } = run(initialWakeLock(false), ['open']);
    expect(effects).toEqual([[]]);
  });

  it('does not retry after a rejection until the page is visible again (9.2)', () => {
    const rejected = run(initialWakeLock(true), ['open', 'rejected']);
    expect(rejected.effects).toEqual([['request'], []]);
    expect(rejected.state).toMatchObject({ open: true, held: false, pending: false, requests: 1 });

    const later = run(rejected.state, ['hidden', 'visible']);
    expect(later.effects).toEqual([[], ['request']]);
  });

  it('ignores a stray release with no lock held after a rejection (9.2)', () => {
    const { state, effects } = run(initialWakeLock(true), ['open', 'rejected', 'released']);
    expect(effects).toEqual([['request'], [], []]);
    expect(state).toMatchObject({ open: true, held: false, pending: false, requests: 1 });
  });

  it('re-requests when the page becomes visible again (9.3)', () => {
    const { state, effects } = run(initialWakeLock(true), [
      'open',
      'granted',
      'hidden',
      'released',
      'visible',
    ]);
    expect(effects).toEqual([['request'], [], [], [], ['request']]);
    expect(state).toMatchObject({ visible: true, pending: true, requests: 1 });
  });

  it('re-requests once after a browser release, then stops (9.4)', () => {
    const { state, effects } = run(initialWakeLock(true), [
      'open',
      'granted',
      'released',
      'granted',
      'released',
    ]);
    expect(effects).toEqual([['request'], [], ['request'], [], []]);
    expect(state).toMatchObject({ held: false, pending: false, requests: 2 });

    // A new visible period allows requests again.
    const again = run(state, ['hidden', 'visible']);
    expect(again.effects).toEqual([[], ['request']]);
  });

  it('releases a held lock on close (9.5)', () => {
    const { state, effects } = run(initialWakeLock(true), ['open', 'granted', 'close']);
    expect(effects[2]).toEqual(['release']);
    expect(state).toMatchObject({ open: false, held: false });
  });

  it('closing without a held lock emits nothing', () => {
    const { effects } = run(initialWakeLock(true), ['open', 'rejected', 'close']);
    expect(effects[2]).toEqual([]);
  });

  it('releases a grant that arrives after close (9.5)', () => {
    const { state, effects } = run(initialWakeLock(true), ['open', 'close', 'granted']);
    expect(effects).toEqual([['request'], [], ['release']]);
    expect(state).toMatchObject({ open: false, held: false, pending: false });
  });

  it('does not request on visible while closed', () => {
    const { effects } = run(initialWakeLock(false), ['visible']);
    expect(effects).toEqual([[]]);
  });
});
