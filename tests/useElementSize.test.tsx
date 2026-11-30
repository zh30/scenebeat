import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useElementSize, type ElementSize } from '../src/layout/useElementSize';

let latest: ElementSize | null = null;

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  latest = useElementSize(ref);
  return <div ref={ref} />;
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  disconnected = false;
  observed: Element[] = [];
  constructor(private readonly cb: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  fire(width: number, height: number) {
    const entry = { contentRect: { width, height } } as unknown as ResizeObserverEntry;
    this.cb([entry], this as unknown as ResizeObserver);
  }
}

const original = globalThis.ResizeObserver;

afterEach(() => {
  globalThis.ResizeObserver = original;
  FakeResizeObserver.instances = [];
  latest = null;
});

describe('useElementSize', () => {
  it('returns 0x0 when ResizeObserver is missing', () => {
    // @ts-expect-error simulate an environment without ResizeObserver
    delete globalThis.ResizeObserver;
    render(<Probe />);
    expect(latest).toEqual({ width: 0, height: 0 });
  });

  it('reports the observed content-box size and disconnects on unmount', () => {
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    const { unmount } = render(<Probe />);
    expect(latest).toEqual({ width: 0, height: 0 });
    const ro = FakeResizeObserver.instances[0];
    expect(ro.observed).toHaveLength(1);
    act(() => ro.fire(320, 180));
    expect(latest).toEqual({ width: 320, height: 180 });
    unmount();
    expect(ro.disconnected).toBe(true);
  });
});
