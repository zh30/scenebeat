import { describe, expect, it, vi } from 'vitest';
import { createWaiters } from '../src/webmcp/waiters';

/** An AbortSignal whose add/removeEventListener calls are counted. */
function trackedSignal() {
  const controller = new AbortController();
  const signal = controller.signal;
  const added = vi.spyOn(signal, 'addEventListener');
  const removed = vi.spyOn(signal, 'removeEventListener');
  return { controller, signal, added, removed };
}

/** Resolves to the outcome if the promise has settled, else 'pending'. */
async function peek<T>(promise: Promise<T>): Promise<T | 'pending'> {
  return Promise.race([promise, Promise.resolve('pending' as const)]);
}

describe('createWaiters', () => {
  it('resolves met at once when the test already holds, without registering a listener', async () => {
    const waiters = createWaiters();
    const { signal, added } = trackedSignal();
    await expect(waiters.until(() => true, signal)).resolves.toBe('met');
    await expect(waiters.until(() => true, undefined)).resolves.toBe('met');
    expect(added).not.toHaveBeenCalled();
  });

  it('resolves met after a notify that makes the test hold, and stops re-testing', async () => {
    const waiters = createWaiters();
    let ready = false;
    const test = vi.fn(() => ready);
    const wait = waiters.until(test, undefined);

    waiters.notify();
    expect(await peek(wait)).toBe('pending');

    ready = true;
    waiters.notify();
    await expect(wait).resolves.toBe('met');

    const calls = test.mock.calls.length;
    waiters.notify();
    expect(test.mock.calls.length).toBe(calls);
  });

  it('resolves aborted when the signal aborts and removes its listener', async () => {
    const waiters = createWaiters();
    const { controller, signal, added, removed } = trackedSignal();
    const test = vi.fn(() => false);
    const wait = waiters.until(test, signal);
    expect(added).toHaveBeenCalledTimes(1);

    controller.abort();
    await expect(wait).resolves.toBe('aborted');
    expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0][1]);

    const calls = test.mock.calls.length;
    waiters.notify();
    expect(test.mock.calls.length).toBe(calls);
  });

  it('resolves aborted for an already-aborted signal without running the test', async () => {
    const waiters = createWaiters();
    const { controller, signal, added } = trackedSignal();
    controller.abort();
    const test = vi.fn(() => true);
    await expect(waiters.until(test, signal)).resolves.toBe('aborted');
    expect(test).not.toHaveBeenCalled();
    expect(added).not.toHaveBeenCalled();
  });

  it('abortAll resolves every pending wait aborted and removes the listeners', async () => {
    const waiters = createWaiters();
    const a = trackedSignal();
    const b = trackedSignal();
    const first = waiters.until(() => false, a.signal);
    const second = waiters.until(() => false, b.signal);
    const third = waiters.until(() => false, undefined);

    waiters.abortAll();
    await expect(Promise.all([first, second, third])).resolves.toEqual([
      'aborted',
      'aborted',
      'aborted',
    ]);
    expect(a.removed).toHaveBeenCalledWith('abort', a.added.mock.calls[0][1]);
    expect(b.removed).toHaveBeenCalledWith('abort', b.added.mock.calls[0][1]);

    // A later abort of the signal changes nothing.
    a.controller.abort();
    await expect(first).resolves.toBe('aborted');
  });

  it('removes the abort listener when the wait is met', async () => {
    const waiters = createWaiters();
    const { controller, signal, added, removed } = trackedSignal();
    let ready = false;
    const wait = waiters.until(() => ready, signal);
    ready = true;
    waiters.notify();
    await expect(wait).resolves.toBe('met');
    expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0][1]);

    controller.abort();
    await expect(wait).resolves.toBe('met');
  });

  it('rejects at once when the test throws on the first call', async () => {
    const waiters = createWaiters();
    const error = new Error('boom');
    await expect(
      waiters.until(() => {
        throw error;
      }, undefined),
    ).rejects.toBe(error);
  });

  it('a test that throws during notify rejects only that wait', async () => {
    const waiters = createWaiters();
    const error = new Error('broken');
    let phase = 0;
    let ready = false;
    const { signal, added, removed } = trackedSignal();
    const throwing = waiters.until(() => {
      if (phase > 0) throw error;
      return false;
    }, signal);
    const other = waiters.until(() => ready, undefined);
    const otherLater = waiters.until(() => ready, undefined);

    phase = 1;
    waiters.notify();
    await expect(throwing).rejects.toBe(error);
    expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0][1]);
    expect(await peek(other)).toBe('pending');
    expect(await peek(otherLater)).toBe('pending');

    ready = true;
    waiters.notify();
    await expect(Promise.all([other, otherLater])).resolves.toEqual(['met', 'met']);
  });
});
