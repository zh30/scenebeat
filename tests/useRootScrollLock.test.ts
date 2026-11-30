import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRootScrollLock } from '../src/layout/useRootScrollLock';
import type { FrameScheduler, ViewportEnv } from '../src/layout/deps';

/** Fake viewport: the test sets the root scroll offset and fires events by hand. */
function fakeViewport() {
  const scrollListeners = new Set<() => void>();
  const viewportListeners = new Set<() => void>();
  const state = { scroll: { x: 0, y: 0 }, resets: 0 };
  const env: ViewportEnv = {
    layoutSize: () => ({ width: 1024, height: 768 }),
    visualViewport: () => null,
    onViewportChange: (f) => {
      viewportListeners.add(f);
      return () => viewportListeners.delete(f);
    },
    rootScroll: () => ({ ...state.scroll }),
    resetRootScroll: () => {
      state.resets += 1;
      state.scroll = { x: 0, y: 0 };
    },
    onRootScroll: (f) => {
      scrollListeners.add(f);
      return () => scrollListeners.delete(f);
    },
  };
  return {
    env,
    state,
    scrollListeners,
    viewportListeners,
    fireScroll: () => [...scrollListeners].forEach((f) => f()),
    fireViewportChange: () => [...viewportListeners].forEach((f) => f()),
  };
}

/** Fake frames: requested callbacks run only when the test calls `runAll`. */
function fakeFrames() {
  const pending = new Map<number, () => void>();
  const cancelled: number[] = [];
  let nextId = 1;
  let requests = 0;
  const frames: FrameScheduler = {
    request: (f) => {
      requests += 1;
      const id = nextId++;
      pending.set(id, f);
      return id;
    },
    cancel: (id) => {
      cancelled.push(id);
      pending.delete(id);
    },
  };
  return {
    frames,
    pending,
    cancelled,
    requests: () => requests,
    runAll: () => {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((f) => f());
    },
  };
}

describe('useRootScrollLock', () => {
  it('requests one frame on a root scroll with y = 40, and the frame resets the root scroll', () => {
    const vp = fakeViewport();
    const fr = fakeFrames();
    renderHook(() => useRootScrollLock(vp.env, fr.frames));

    vp.state.scroll = { x: 0, y: 40 };
    vp.fireScroll();

    expect(fr.requests()).toBe(1);
    expect(vp.state.resets).toBe(0);

    fr.runAll();

    expect(vp.state.resets).toBe(1);
    expect(vp.env.rootScroll()).toEqual({ x: 0, y: 0 });
  });

  it('requests no second frame for repeated events before the frame runs', () => {
    const vp = fakeViewport();
    const fr = fakeFrames();
    renderHook(() => useRootScrollLock(vp.env, fr.frames));

    vp.state.scroll = { x: 0, y: 40 };
    vp.fireScroll();
    vp.fireScroll();
    vp.fireViewportChange();

    expect(fr.requests()).toBe(1);

    fr.runAll();
    expect(vp.state.resets).toBe(1);

    // After the frame ran, a new non-zero offset requests a new frame.
    vp.state.scroll = { x: 0, y: 12 };
    vp.fireScroll();
    expect(fr.requests()).toBe(2);
  });

  it('resets on a viewport change with a non-zero offset', () => {
    const vp = fakeViewport();
    const fr = fakeFrames();
    renderHook(() => useRootScrollLock(vp.env, fr.frames));

    vp.state.scroll = { x: 5, y: 0 };
    vp.fireViewportChange();

    expect(fr.requests()).toBe(1);
    fr.runAll();
    expect(vp.state.resets).toBe(1);
  });

  it('requests nothing when the root scroll is at y = 0', () => {
    const vp = fakeViewport();
    const fr = fakeFrames();
    renderHook(() => useRootScrollLock(vp.env, fr.frames));

    vp.fireScroll();
    vp.fireViewportChange();

    expect(fr.requests()).toBe(0);
    expect(vp.state.resets).toBe(0);
  });

  it('cancels the pending frame and unsubscribes on unmount', () => {
    const vp = fakeViewport();
    const fr = fakeFrames();
    const { unmount } = renderHook(() => useRootScrollLock(vp.env, fr.frames));

    expect(vp.scrollListeners.size).toBe(1);
    expect(vp.viewportListeners.size).toBe(1);

    vp.state.scroll = { x: 0, y: 40 };
    vp.fireScroll();
    const [pendingId] = [...fr.pending.keys()];

    unmount();

    expect(fr.cancelled).toEqual([pendingId]);
    expect(fr.pending.size).toBe(0);
    expect(vp.scrollListeners.size).toBe(0);
    expect(vp.viewportListeners.size).toBe(0);

    vp.fireScroll();
    expect(fr.requests()).toBe(1);
    expect(vp.state.resets).toBe(0);
  });
});
