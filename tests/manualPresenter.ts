// Fake PresenterDeps for presenter-mode component tests (not a test file): a
// fake Fullscreen API, a fake Wake_Lock, a visibility switch, a screen resizer,
// a key dispatcher, and manual timers sharing one manual `now`.
import type { ScreenSize } from '../src/core/presentationFit';
import type {
  FullscreenEnv,
  KeyEventLike,
  PresenterDeps,
  WakeLockEnv,
  WakeLockHandle,
} from '../src/presenter/deps';
import type { Timers } from '../src/pwa/storage';

export interface ManualFullscreen {
  env: FullscreenEnv;
  /** Elements passed to `request`, in call order. */
  requests: HTMLElement[];
  /** Number of `exit` calls. */
  exitCalls(): number;
  /** Resolves the oldest pending `request`. Does not change the element; use `fireChange`. */
  resolve(): void;
  /** Rejects the oldest pending `request`. */
  reject(error?: unknown): void;
  /** Sets the fullscreen element (`null` leaves fullscreen) and notifies the change listeners. */
  fireChange(element: Element | null): void;
  element(): Element | null;
  pendingRequests(): number;
  listenerCount(): number;
}

export interface ManualWakeLock {
  env: WakeLockEnv;
  /** Number of `request` calls. */
  requests(): number;
  /** Number of `release()` calls made by the app on granted handles. */
  releases(): number;
  /** Resolves the oldest pending `request` with a new handle. */
  grant(): void;
  /** Rejects the oldest pending `request`. */
  reject(error?: unknown): void;
  /** The browser releases the current handle (fires its `release` event, as on a hidden page). */
  browserRelease(): void;
  /** True while a granted handle has not been released. */
  held(): boolean;
  pendingRequests(): number;
}

export interface KeyOptions {
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  target?: EventTarget | null;
}

export interface DispatchedKey extends KeyEventLike {
  defaultPrevented: boolean;
}

export interface ManualPresenter {
  deps: PresenterDeps;
  /** `null` when built with `fullscreen: false`. */
  fullscreen: ManualFullscreen | null;
  /** `null` when built with `wakeLock: false`. */
  wakeLock: ManualWakeLock | null;
  /** Switches page visibility and notifies the listeners when it changes. */
  setVisible(visible: boolean): void;
  /** Sets the screen size and reports it to every observer. */
  resize(size: ScreenSize): void;
  /** Surfaces currently observed. */
  observed(): HTMLElement[];
  /** Dispatches a `keydown` to every subscriber and returns the event. */
  press(key: string, opts?: KeyOptions): DispatchedKey;
  keyListenerCount(): number;
  /** Advances `now` by `ms`, running every timer due on the way in time order. */
  advance(ms: number): void;
  pendingTimers(): number;
  now(): number;
}

export interface ManualPresenterOptions {
  /** Build with a fake Fullscreen API (default true). */
  fullscreen?: boolean;
  /** Build with a fake Wake_Lock (default true). */
  wakeLock?: boolean;
  /** Initial page visibility (default true). */
  visible?: boolean;
  /** Initial screen size (default 1024x768). */
  screen?: ScreenSize;
  /** Initial `now` in ms (default 0). */
  now?: number;
  /** `exit()` clears the element and fires the change listeners, as browsers do (default true). */
  exitFiresChange?: boolean;
}

interface Pending<T> {
  resolve(value: T): void;
  reject(error: unknown): void;
}

function createFullscreen(exitFiresChange: boolean): ManualFullscreen {
  let element: Element | null = null;
  let exits = 0;
  const requests: HTMLElement[] = [];
  const pending: Pending<void>[] = [];
  const listeners = new Set<() => void>();
  const fireChange = (el: Element | null): void => {
    element = el;
    for (const cb of [...listeners]) cb();
  };
  const env: FullscreenEnv = {
    request(el) {
      requests.push(el);
      return new Promise<void>((resolve, reject) => pending.push({ resolve, reject }));
    },
    exit() {
      exits++;
      if (exitFiresChange && element !== null) {
        return Promise.resolve().then(() => fireChange(null));
      }
      return Promise.resolve();
    },
    element: () => element,
    onChange(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
  return {
    env,
    requests,
    exitCalls: () => exits,
    resolve() {
      pending.shift()?.resolve();
    },
    reject(error = new Error('fullscreen refused')) {
      pending.shift()?.reject(error);
    },
    fireChange,
    element: () => element,
    pendingRequests: () => pending.length,
    listenerCount: () => listeners.size,
  };
}

function createWakeLock(): ManualWakeLock {
  let requestCount = 0;
  let releaseCount = 0;
  const pending: Pending<WakeLockHandle>[] = [];
  let current: { released: boolean; fire(): void } | null = null;

  const makeHandle = (): WakeLockHandle => {
    const listeners = new Set<() => void>();
    const state = {
      released: false,
      fire() {
        if (state.released) return;
        state.released = true;
        for (const cb of [...listeners]) cb();
      },
    };
    current = state;
    return {
      release() {
        releaseCount++;
        state.fire();
        return Promise.resolve();
      },
      onRelease(cb) {
        listeners.add(cb);
        return () => {
          listeners.delete(cb);
        };
      },
    };
  };

  return {
    env: {
      request() {
        requestCount++;
        return new Promise<WakeLockHandle>((resolve, reject) => pending.push({ resolve, reject }));
      },
    },
    requests: () => requestCount,
    releases: () => releaseCount,
    grant() {
      const p = pending.shift();
      if (p) p.resolve(makeHandle());
    },
    reject(error = new Error('wake lock refused')) {
      pending.shift()?.reject(error);
    },
    browserRelease() {
      current?.fire();
    },
    held: () => current !== null && !current.released,
    pendingRequests: () => pending.length,
  };
}

export function createManualPresenter(opts: ManualPresenterOptions = {}): ManualPresenter {
  let now = opts.now ?? 0;
  let visible = opts.visible ?? true;
  let size: ScreenSize = { ...(opts.screen ?? { width: 1024, height: 768 }) };

  const visibilityListeners = new Set<(v: boolean) => void>();
  const screenObservers = new Map<number, { surface: HTMLElement; cb: (s: ScreenSize) => void }>();
  let nextObserver = 1;
  const keyListeners = new Set<(e: KeyEventLike) => void>();

  let nextTimer = 1;
  let seq = 0;
  const timerMap = new Map<number, { at: number; seq: number; f: () => void }>();
  const timers: Timers = {
    setTimeout(f, ms) {
      const id = nextTimer++;
      timerMap.set(id, { at: now + Math.max(0, ms), seq: seq++, f });
      return id;
    },
    clearTimeout(id) {
      timerMap.delete(id);
    },
  };

  const fullscreen = (opts.fullscreen ?? true) ? createFullscreen(opts.exitFiresChange ?? true) : null;
  const wakeLock = (opts.wakeLock ?? true) ? createWakeLock() : null;

  const deps: PresenterDeps = {
    fullscreen: fullscreen?.env ?? null,
    wakeLock: wakeLock?.env ?? null,
    visibility: {
      visible: () => visible,
      onChange(cb) {
        visibilityListeners.add(cb);
        return () => {
          visibilityListeners.delete(cb);
        };
      },
    },
    screen: {
      observe(surface, cb) {
        const id = nextObserver++;
        screenObservers.set(id, { surface, cb });
        cb({ ...size });
        return () => {
          screenObservers.delete(id);
        };
      },
    },
    onKeyDown(cb) {
      keyListeners.add(cb);
      return () => {
        keyListeners.delete(cb);
      };
    },
    timers,
    now: () => now,
  };

  return {
    deps,
    fullscreen,
    wakeLock,
    setVisible(v) {
      if (v === visible) return;
      visible = v;
      for (const cb of [...visibilityListeners]) cb(v);
    },
    resize(next) {
      size = { ...next };
      for (const { cb } of [...screenObservers.values()]) cb({ ...size });
    },
    observed: () => [...screenObservers.values()].map((o) => o.surface),
    press(key, o = {}) {
      const event: DispatchedKey = {
        key,
        repeat: o.repeat ?? false,
        ctrlKey: o.ctrlKey ?? false,
        metaKey: o.metaKey ?? false,
        altKey: o.altKey ?? false,
        shiftKey: o.shiftKey ?? false,
        target: o.target ?? null,
        defaultPrevented: false,
        preventDefault() {
          event.defaultPrevented = true;
        },
      };
      for (const cb of [...keyListeners]) cb(event);
      return event;
    },
    keyListenerCount: () => keyListeners.size,
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let dueId: number | null = null;
        let due: { at: number; seq: number; f: () => void } | null = null;
        for (const [id, t] of timerMap) {
          if (t.at > end) continue;
          if (due === null || t.at < due.at || (t.at === due.at && t.seq < due.seq)) {
            due = t;
            dueId = id;
          }
        }
        if (due === null || dueId === null) break;
        timerMap.delete(dueId);
        now = Math.max(now, due.at);
        due.f();
      }
      now = end;
    },
    pendingTimers: () => timerMap.size,
    now: () => now,
  };
}
