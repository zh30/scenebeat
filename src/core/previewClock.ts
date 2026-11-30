/**
 * Preview_Clock (scenebeat-scene-visuals Requirement 18): maps playback events
 * and clock time to the elapsed time the Player paints. Pure.
 */

export type ClockMode = 'playing' | 'replay' | 'frozen';

export interface ClockState {
  sceneId: string;
  mode: ClockMode;
  /** Elapsed time at `anchorAt` (playing, frozen) or 0 (replay). */
  anchorMs: number;
  /** Clock time of the last playback event. */
  anchorAt: number;
  durationMs: number;
  settleMs: number;
  exitStartMs: number | null;
  playing: boolean;
}

export interface ClockInput {
  sceneId: string;
  durationMs: number;
  settleMs: number;
  exitStartMs: number | null;
  playing: boolean;
  /** Remaining time of the Scene at this playback event. */
  remainingMs: number;
}

function startOf(input: ClockInput): number {
  return Math.min(input.durationMs, Math.max(0, input.durationMs - input.remainingMs));
}

/** Next clock state after a playback input at `nowMs`. */
export function nextClock(prev: ClockState | null, input: ClockInput, nowMs: number): ClockState {
  const base = {
    sceneId: input.sceneId,
    durationMs: input.durationMs,
    settleMs: input.settleMs,
    exitStartMs: input.exitStartMs,
    playing: input.playing,
    anchorAt: nowMs,
  };
  if (prev === null || prev.sceneId !== input.sceneId) {
    return input.playing ? { ...base, mode: 'playing', anchorMs: startOf(input) } : { ...base, mode: 'replay', anchorMs: 0 };
  }
  if (input.playing && !prev.playing) return { ...base, mode: 'playing', anchorMs: startOf(input) };
  if (!input.playing && prev.playing) {
    const at = elapsedAt(prev, nowMs);
    return { ...base, mode: 'frozen', anchorMs: Math.min(at, input.exitStartMs ?? input.durationMs) };
  }
  return prev;
}

/** Elapsed time in the Scene at `nowMs`, always in [0, durationMs]. */
export function elapsedAt(c: ClockState, nowMs: number): number {
  const since = Math.max(0, nowMs - c.anchorAt);
  switch (c.mode) {
    case 'playing':
      return Math.min(c.durationMs, Math.max(0, c.anchorMs + since));
    case 'replay':
      return Math.min(c.settleMs, since);
    default:
      return Math.min(c.durationMs, Math.max(0, c.anchorMs));
  }
}

/** True while the painted frame still changes with time. */
export function needsFrames(c: ClockState, nowMs: number): boolean {
  const t = elapsedAt(c, nowMs);
  if (c.mode === 'playing') return t < c.durationMs;
  if (c.mode === 'replay') return t < c.settleMs;
  return false;
}

/** The clock frozen at the Settle_Time, for the Player after Presenter_Mode closes (scenebeat-presenter-mode criterion 8.3). */
export function settledClock(c: ClockState, nowMs: number): ClockState {
  return { ...c, mode: 'frozen', playing: false, anchorMs: c.settleMs, anchorAt: nowMs };
}
