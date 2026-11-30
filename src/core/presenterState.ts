// Presenter_State of Presenter_Mode: a pure reducer that returns the next state and
// the effects that usePresenter applies to usePlayback and the Presenter_Deps.
// Pure and deterministic: no DOM, React, timers, or clock.

import type { NavigationCommand, SurfaceKind } from './presenterKeys';

export type AdvanceMode = 'manual' | 'auto';

export type PresenterState =
  | { phase: 'closed' }
  | { phase: 'open'; surface: SurfaceKind; mode: AdvanceMode; index: number; total: number };

export type PresenterEvent =
  | { type: 'open'; index: number; total: number; fullscreenAvailable: boolean }
  | { type: 'fullscreen-entered' }
  | { type: 'fullscreen-failed' }
  | { type: 'fullscreen-left' }
  | { type: 'command'; command: NavigationCommand }
  | { type: 'set-mode'; mode: AdvanceMode }
  | { type: 'hidden' }
  | { type: 'sync'; total: number; storyboardChanged: boolean; playbackIndex: number; playing: boolean };

export type PresenterEffect =
  | { type: 'pause' }
  | { type: 'select'; index: number }
  | { type: 'play-from-elapsed' }
  | { type: 'request-fullscreen' }
  | { type: 'exit-fullscreen' }
  | { type: 'closed'; index: number };

export interface PresenterStep {
  state: PresenterState;
  effects: readonly PresenterEffect[];
}

type OpenState = Extract<PresenterState, { phase: 'open' }>;

export const CLOSED: PresenterState = { phase: 'closed' };

const NONE: readonly PresenterEffect[] = [];

function unchanged(s: PresenterState): PresenterStep {
  return { state: s, effects: NONE };
}

/** Clamps to [0, total - 1]; non-finite or fractional indices are floored first (NaN counts as 0). */
function clampIndex(index: number, total: number): number {
  const i = Number.isFinite(index) ? Math.floor(index) : 0;
  return Math.min(Math.max(i, 0), total - 1);
}

/** Closes the open state: exit-fullscreen when needed, then closed(index) as the last effect (8.1, 8.2, 8.6). */
function close(s: OpenState): PresenterStep {
  const effects: PresenterEffect[] = [];
  if (s.surface === 'fullscreen' || s.surface === 'pending') effects.push({ type: 'exit-fullscreen' });
  effects.push({ type: 'closed', index: s.index });
  return { state: CLOSED, effects };
}

function navigate(s: OpenState, command: Exclude<NavigationCommand, 'exit'>): PresenterStep {
  let index: number;
  switch (command) {
    case 'next':
      index = Math.min(s.index + 1, s.total - 1);
      break;
    case 'previous':
      index = Math.max(s.index - 1, 0);
      break;
    case 'first':
      index = 0;
      break;
    case 'last':
      index = s.total - 1;
      break;
  }
  if (index === s.index) return unchanged(s);
  return { state: { ...s, index }, effects: [{ type: 'select', index }] };
}

function sync(s: OpenState, e: Extract<PresenterEvent, { type: 'sync' }>): PresenterStep {
  // The Storyboard became empty while open (10.5).
  if (!(e.total >= 1)) return close(s);

  // A rebuilt Storyboard: clamp, back to manual (10.4, 10.7).
  if (e.storyboardChanged) {
    const total = Math.floor(e.total);
    const index = Math.min(s.index, total - 1);
    const next: OpenState = { ...s, index, total, mode: 'manual' };
    const effects: PresenterEffect[] = index !== e.playbackIndex ? [{ type: 'select', index }] : [];
    return { state: next, effects };
  }

  if (s.mode === 'auto') {
    // End of Auto_Advance (5.5).
    if (!e.playing) return { state: { ...s, mode: 'manual' }, effects: NONE };
    // Auto_Advance tick (5.3).
    const index = clampIndex(e.playbackIndex, s.total);
    if (index === s.index) return unchanged(s);
    return { state: { ...s, index }, effects: NONE };
  }

  // Manual: ticks never move the index; playback is corrected to the held state (4.2).
  const effects: PresenterEffect[] = [];
  if (e.playing) effects.push({ type: 'pause' });
  if (e.playbackIndex !== s.index) effects.push({ type: 'select', index: s.index });
  return effects.length === 0 ? unchanged(s) : { state: s, effects };
}

/** One step of the transition table in the design; every event while closed except `open` is ignored. */
export function presenterStep(s: PresenterState, e: PresenterEvent): PresenterStep {
  if (s.phase === 'closed') {
    if (e.type !== 'open' || !(e.total >= 1)) return unchanged(s);
    const total = Math.floor(e.total);
    const state: OpenState = {
      phase: 'open',
      surface: e.fullscreenAvailable ? 'pending' : 'overlay',
      mode: 'manual',
      index: clampIndex(e.index, total),
      total,
    };
    const effects: PresenterEffect[] = [{ type: 'pause' }];
    if (e.fullscreenAvailable) effects.push({ type: 'request-fullscreen' });
    return { state, effects };
  }

  switch (e.type) {
    case 'open':
      return unchanged(s);
    case 'fullscreen-entered':
      // Pending entry, or a late entry after the overlay fallback.
      if (s.surface === 'fullscreen') return unchanged(s);
      return { state: { ...s, surface: 'fullscreen' }, effects: NONE };
    case 'fullscreen-failed':
      if (s.surface !== 'pending') return unchanged(s);
      return { state: { ...s, surface: 'overlay' }, effects: NONE };
    case 'fullscreen-left':
      // The browser already left fullscreen: report closed only, no exit-fullscreen (8.2).
      return s.surface === 'fullscreen'
        ? { state: CLOSED, effects: [{ type: 'closed', index: s.index }] }
        : unchanged(s);
    case 'command':
      return e.command === 'exit' ? close(s) : navigate(s, e.command);
    case 'set-mode':
      if (e.mode === s.mode) return unchanged(s);
      return {
        state: { ...s, mode: e.mode },
        effects: [e.mode === 'auto' ? { type: 'play-from-elapsed' } : { type: 'pause' }],
      };
    case 'hidden':
      if (s.mode !== 'auto') return unchanged(s);
      return { state: { ...s, mode: 'manual' }, effects: [{ type: 'pause' }] };
    case 'sync':
      return sync(s, e);
  }
}
