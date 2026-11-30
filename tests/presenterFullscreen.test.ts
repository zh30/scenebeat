import { describe, expect, it, vi } from 'vitest';
import { createFullscreenEnv, FULLSCREEN_TIMEOUT_MS, type FullscreenHost } from '../src/presenter/fullscreen';
import { createWakeLockEnv, type WakeLockSentinelLike } from '../src/presenter/wakeLock';
import type { Timers } from '../src/pwa/storage';

/** A host that records listeners and lets the test fire events. */
function fakeHost(init: Partial<FullscreenHost> = {}) {
  const listeners = new Map<string, Set<() => void>>();
  const host: FullscreenHost & { fire(type: string): void; count(type: string): number } = {
    fullscreenElement: null,
    addEventListener(type, cb) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener(type, cb) {
      listeners.get(type)?.delete(cb);
    },
    fire(type) {
      for (const cb of [...(listeners.get(type) ?? [])]) cb();
    },
    count(type) {
      return listeners.get(type)?.size ?? 0;
    },
    ...init,
  };
  return host;
}

/** Manual timers: `advance(ms)` runs due callbacks. */
function manualTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; f: () => void }>();
  const timers: Timers & { advance(ms: number): void; size(): number } = {
    setTimeout(f, ms) {
      const id = nextId++;
      pending.set(id, { at: now + ms, f });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...pending]) {
        if (t.at <= now) {
          pending.delete(id);
          t.f();
        }
      }
    },
    size() {
      return pending.size;
    },
  };
  return timers;
}

const EVENTS = ['fullscreenchange', 'webkitfullscreenchange', 'fullscreenerror', 'webkitfullscreenerror'];

function noListeners(host: ReturnType<typeof fakeHost>): boolean {
  return EVENTS.every((t) => host.count(t) === 0);
}

describe('createFullscreenEnv', () => {
  it('returns null when fullscreen is not enabled', () => {
    expect(createFullscreenEnv(fakeHost({ fullscreenEnabled: false }), manualTimers())).toBeNull();
    expect(createFullscreenEnv(fakeHost({ webkitFullscreenEnabled: false }), manualTimers())).toBeNull();
    expect(createFullscreenEnv(fakeHost(), manualTimers())).toBeNull();
  });

  it('uses the standard API and resolves with its promise', async () => {
    const host = fakeHost({ fullscreenEnabled: true });
    const timers = manualTimers();
    const env = createFullscreenEnv(host, timers)!;
    const el = document.createElement('div');
    const requestFullscreen = vi.fn(() => {
      host.fullscreenElement = el;
      return Promise.resolve();
    });
    Object.assign(el, { requestFullscreen });

    await expect(env.request(el)).resolves.toBeUndefined();
    expect(requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(env.element()).toBe(el);
    expect(timers.size()).toBe(0);
    expect(noListeners(host)).toBe(true);
  });

  it('rejects when the standard promise rejects', async () => {
    const host = fakeHost({ fullscreenEnabled: true });
    const env = createFullscreenEnv(host, manualTimers())!;
    const el = document.createElement('div');
    Object.assign(el, { requestFullscreen: () => Promise.reject(new Error('denied')) });
    await expect(env.request(el)).rejects.toThrow('denied');
  });

  it('uses a webkit-only API that returns a promise', async () => {
    const host = fakeHost({ webkitFullscreenEnabled: true });
    const timers = manualTimers();
    const env = createFullscreenEnv(host, timers)!;
    const el = document.createElement('div');
    const webkitRequestFullscreen = vi.fn(() => {
      host.webkitFullscreenElement = el;
      return Promise.resolve();
    });
    Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen });

    await expect(env.request(el)).resolves.toBeUndefined();
    expect(webkitRequestFullscreen).toHaveBeenCalledTimes(1);
    expect(env.element()).toBe(el);
    expect(timers.size()).toBe(0);
    expect(noListeners(host)).toBe(true);
  });

  describe('webkit-only API without a promise', () => {
    function setup() {
      const host = fakeHost({ webkitFullscreenEnabled: true, webkitFullscreenElement: null });
      const timers = manualTimers();
      const env = createFullscreenEnv(host, timers)!;
      const el = document.createElement('div');
      const webkitRequestFullscreen = vi.fn(() => undefined);
      Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen });
      return { host, timers, env, el };
    }

    it('resolves on the change event that makes the element fullscreen', async () => {
      const { host, timers, env, el } = setup();
      let settled = false;
      const p = env.request(el).then(() => (settled = true));
      // A change event for some other element does not resolve.
      host.fire('webkitfullscreenchange');
      await Promise.resolve();
      expect(settled).toBe(false);
      host.webkitFullscreenElement = el;
      host.fire('webkitfullscreenchange');
      await p;
      expect(settled).toBe(true);
      expect(timers.size()).toBe(0);
      expect(noListeners(host)).toBe(true);
    });

    it('rejects on an error event', async () => {
      const { host, timers, env, el } = setup();
      const p = env.request(el);
      host.fire('webkitfullscreenerror');
      await expect(p).rejects.toThrow();
      expect(timers.size()).toBe(0);
      expect(noListeners(host)).toBe(true);
    });

    it('rejects after the timeout when no event arrives', async () => {
      const { host, timers, env, el } = setup();
      const p = env.request(el);
      timers.advance(FULLSCREEN_TIMEOUT_MS - 1);
      let rejected = false;
      p.catch(() => (rejected = true));
      await Promise.resolve();
      expect(rejected).toBe(false);
      timers.advance(1);
      await expect(p).rejects.toThrow();
      expect(noListeners(host)).toBe(true);
    });
  });

  it('subscribes onChange to both change events and unsubscribes', () => {
    const host = fakeHost({ fullscreenEnabled: true });
    const env = createFullscreenEnv(host, manualTimers())!;
    const cb = vi.fn();
    const off = env.onChange(cb);
    expect(host.count('fullscreenchange')).toBe(1);
    expect(host.count('webkitfullscreenchange')).toBe(1);
    host.fire('fullscreenchange');
    host.fire('webkitfullscreenchange');
    expect(cb).toHaveBeenCalledTimes(2);
    off();
    expect(host.count('fullscreenchange')).toBe(0);
    expect(host.count('webkitfullscreenchange')).toBe(0);
    host.fire('fullscreenchange');
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('turns a throwing request into a rejection and cleans up', async () => {
    const host = fakeHost({ fullscreenEnabled: true });
    const timers = manualTimers();
    const env = createFullscreenEnv(host, timers)!;
    const el = document.createElement('div');
    Object.assign(el, {
      requestFullscreen: () => {
        throw new TypeError('not allowed');
      },
    });
    let p: Promise<void> | undefined;
    expect(() => (p = env.request(el))).not.toThrow();
    await expect(p).rejects.toThrow('not allowed');
    expect(timers.size()).toBe(0);
    expect(noListeners(host)).toBe(true);
  });

  it('rejects when the element has no request method', async () => {
    const env = createFullscreenEnv(fakeHost({ fullscreenEnabled: true }), manualTimers())!;
    const el = document.createElement('div');
    Object.assign(el, { requestFullscreen: undefined, webkitRequestFullscreen: undefined });
    await expect(env.request(el)).rejects.toThrow();
  });

  it('exits with the standard or webkit API, and resolves when not fullscreen', async () => {
    const el = document.createElement('div');
    const exitFullscreen = vi.fn(() => Promise.resolve());
    const std = createFullscreenEnv(fakeHost({ fullscreenEnabled: true, fullscreenElement: el, exitFullscreen }), manualTimers())!;
    await expect(std.exit()).resolves.toBeUndefined();
    expect(exitFullscreen).toHaveBeenCalledTimes(1);

    const webkitExitFullscreen = vi.fn();
    const wk = createFullscreenEnv(
      fakeHost({ webkitFullscreenEnabled: true, webkitFullscreenElement: el, webkitExitFullscreen }),
      manualTimers(),
    )!;
    await expect(wk.exit()).resolves.toBeUndefined();
    expect(webkitExitFullscreen).toHaveBeenCalledTimes(1);

    const idleExit = vi.fn(() => Promise.resolve());
    const idle = createFullscreenEnv(fakeHost({ fullscreenEnabled: true, exitFullscreen: idleExit }), manualTimers())!;
    await expect(idle.exit()).resolves.toBeUndefined();
    expect(idleExit).not.toHaveBeenCalled();
  });

  it('turns a throwing exit into a rejection', async () => {
    const el = document.createElement('div');
    const env = createFullscreenEnv(
      fakeHost({
        fullscreenEnabled: true,
        fullscreenElement: el,
        exitFullscreen: () => {
          throw new Error('exit failed');
        },
      }),
      manualTimers(),
    )!;
    await expect(env.exit()).rejects.toThrow('exit failed');
  });
});

function fakeSentinel() {
  const listeners = new Set<() => void>();
  const sentinel: WakeLockSentinelLike & { fire(): void; count(): number } = {
    release: vi.fn(() => Promise.resolve()),
    addEventListener: (_t, cb) => void listeners.add(cb),
    removeEventListener: (_t, cb) => void listeners.delete(cb),
    fire: () => listeners.forEach((cb) => cb()),
    count: () => listeners.size,
  };
  return sentinel;
}

describe('createWakeLockEnv', () => {
  it('returns null without navigator.wakeLock', () => {
    expect(createWakeLockEnv({})).toBeNull();
  });

  it('requests a screen lock and wraps the sentinel', async () => {
    const sentinel = fakeSentinel();
    const request = vi.fn(() => Promise.resolve(sentinel));
    const env = createWakeLockEnv({ wakeLock: { request } })!;
    const handle = await env.request();
    expect(request).toHaveBeenCalledWith('screen');

    const cb = vi.fn();
    const off = handle.onRelease(cb);
    sentinel.fire();
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    expect(sentinel.count()).toBe(0);

    await expect(handle.release()).resolves.toBeUndefined();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it('rejects when the request rejects or throws', async () => {
    const rejecting = createWakeLockEnv({ wakeLock: { request: () => Promise.reject(new Error('NotAllowed')) } })!;
    await expect(rejecting.request()).rejects.toThrow('NotAllowed');

    const throwing = createWakeLockEnv({
      wakeLock: {
        request: () => {
          throw new Error('sync');
        },
      },
    })!;
    let p: Promise<unknown> | undefined;
    expect(() => (p = throwing.request())).not.toThrow();
    await expect(p).rejects.toThrow('sync');
  });

  it('turns a throwing release into a rejection', async () => {
    const sentinel = fakeSentinel();
    sentinel.release = () => {
      throw new Error('release failed');
    };
    const env = createWakeLockEnv({ wakeLock: { request: () => Promise.resolve(sentinel) } })!;
    const handle = await env.request();
    await expect(handle.release()).rejects.toThrow('release failed');
  });
});
