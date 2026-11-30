// Fake StageDeps for scene-visuals stage tests (not a test file): a recording
// 2D context and a manual frame clock.
import type { FrameClock } from '../src/video/frameClock';
import type { StageDeps } from '../src/video/stageDeps';
import { createRecordingContext, type Recording } from './recordingContext';

export interface ManualStage {
  deps: StageDeps;
  rec: Recording;
  /** Advances the clock to `t` and runs the frame callbacks pending then. */
  advanceTo(t: number): void;
  pendingCount(): number;
  cancelled: number[];
  setReduced(matches: boolean): void;
  now(): number;
}

export function createManualStage(opts: { dpr?: number; supports2d?: boolean; reduced?: boolean } = {}): ManualStage {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, (t: number) => void>();
  const cancelled: number[] = [];
  const rec = createRecordingContext();
  let reduced = opts.reduced ?? false;
  const listeners = new Set<(m: boolean) => void>();
  const clock: FrameClock = {
    now: () => now,
    request(cb) {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      cancelled.push(id);
      pending.delete(id);
    },
  };
  const deps: StageDeps = {
    supports2d: () => opts.supports2d ?? true,
    getContext: () => ((opts.supports2d ?? true) ? rec.ctx : null),
    clock,
    devicePixelRatio: () => opts.dpr ?? 1,
    reducedMotion: {
      matches: () => reduced,
      subscribe(cb) {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },
    createTile: () => ({}) as CanvasImageSource,
  };
  return {
    deps,
    rec,
    cancelled,
    now: () => now,
    advanceTo(t) {
      now = t;
      const due = [...pending.entries()];
      pending.clear();
      for (const [, cb] of due) cb(t);
    },
    pendingCount: () => pending.size,
    setReduced(m) {
      reduced = m;
      for (const cb of listeners) cb(m);
    },
  };
}
