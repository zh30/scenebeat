// Waits for app state conditions on behalf of Agent_Tools (for example,
// `start_presentation` waiting until the surface is no longer `pending`).
// No DOM, no window, no timers: the App calls `notify()` in a layout effect
// after each commit and `abortAll()` on unmount.

export type WaitOutcome = 'met' | 'aborted';

export interface Waiters {
  /** Resolves 'met' when `test()` is true now or after a later notify(); 'aborted' on signal or abortAll(). */
  until(test: () => boolean, signal: AbortSignal | undefined): Promise<WaitOutcome>;
  notify(): void;
  abortAll(): void;
}

interface PendingWait {
  /** Re-runs the test; ends the wait with 'met' when it holds. */
  check(): void;
  /** Ends the wait with 'aborted'. */
  abort(): void;
}

export function createWaiters(): Waiters {
  const pending = new Set<PendingWait>();

  function until(test: () => boolean, signal: AbortSignal | undefined): Promise<WaitOutcome> {
    if (signal?.aborted) return Promise.resolve('aborted');
    let holds: boolean;
    try {
      holds = test();
    } catch (error) {
      return Promise.reject(error);
    }
    if (holds) return Promise.resolve('met');

    return new Promise<WaitOutcome>((resolve, reject) => {
      let done = false;
      const end = (): boolean => {
        if (done) return false;
        done = true;
        pending.delete(wait);
        signal?.removeEventListener('abort', onAbort);
        return true;
      };
      const onAbort = (): void => {
        if (end()) resolve('aborted');
      };
      const wait: PendingWait = {
        check() {
          if (done) return;
          let met: boolean;
          try {
            met = test();
          } catch (error) {
            if (end()) reject(error);
            return;
          }
          if (met && end()) resolve('met');
        },
        abort: onAbort,
      };
      pending.add(wait);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  function notify(): void {
    // Copy first: a check ends its wait and removes it from the set.
    for (const wait of [...pending]) wait.check();
  }

  function abortAll(): void {
    for (const wait of [...pending]) wait.abort();
  }

  return { until, notify, abortAll };
}
