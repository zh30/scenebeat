// Unit tests for the CDP client of `pnpm render:screenshots` (scripts/screenshots/cdp.ts),
// driven through a fake WebSocket. Requirements 5.15, 8.8.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CONNECTION_CLOSED_MESSAGE,
  CdpError,
  connectCdp,
  type CdpClient,
  type WebSocketLike,
} from '../scripts/screenshots/cdp.ts';

type Listener = (event: { data?: unknown }) => void;

class FakeSocket implements WebSocketLike {
  readyState = 0;
  readonly sent: Record<string, unknown>[] = [];
  closeCalls = 0;
  private readonly listeners = new Map<string, Listener[]>();

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  close(): void {
    this.closeCalls += 1;
  }

  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  private emit(type: string, event: { data?: unknown } = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  open(): void {
    this.readyState = 1;
    this.emit('open');
  }

  receive(message: unknown): void {
    this.emit('message', { data: JSON.stringify(message) });
  }

  serverClose(): void {
    this.readyState = 3;
    this.emit('close');
  }
}

async function connected(): Promise<{ socket: FakeSocket; client: CdpClient }> {
  const socket = new FakeSocket();
  const promise = connectCdp('ws://fake/devtools/browser/1', { createSocket: () => socket });
  socket.open();
  return { socket, client: await promise };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('connectCdp', () => {
  it('sends increasing ids and resolves responses by id, out of order', async () => {
    const { socket, client } = await connected();
    const first = client.send('Browser.getVersion');
    const second = client.send('Target.getTargets', { filter: [] });

    expect(socket.sent).toEqual([
      { id: 1, method: 'Browser.getVersion', params: {} },
      { id: 2, method: 'Target.getTargets', params: { filter: [] } },
    ]);

    socket.receive({ id: 2, result: { targetInfos: [] } });
    socket.receive({ id: 1, result: { product: 'HeadlessChrome' } });

    await expect(second).resolves.toEqual({ targetInfos: [] });
    await expect(first).resolves.toEqual({ product: 'HeadlessChrome' });
  });

  it('sends the sessionId and routes it to event subscribers', async () => {
    const { socket, client } = await connected();
    const reply = client.send('Page.enable', undefined, 'S1');
    expect(socket.sent[0]).toEqual({ id: 1, method: 'Page.enable', params: {}, sessionId: 'S1' });
    socket.receive({ id: 1, sessionId: 'S1', result: {} });
    await expect(reply).resolves.toEqual({});

    const seen: [unknown, string | undefined][] = [];
    client.on('Page.loadEventFired', (params, sessionId) => seen.push([params, sessionId]));
    socket.receive({ method: 'Page.loadEventFired', params: { timestamp: 1 }, sessionId: 'S1' });
    socket.receive({ method: 'Page.loadEventFired', params: { timestamp: 2 } });
    expect(seen).toEqual([
      [{ timestamp: 1 }, 'S1'],
      [{ timestamp: 2 }, undefined],
    ]);
  });

  it('waitForEvent ignores events from other sessions', async () => {
    const { socket, client } = await connected();
    const waiting = client.waitForEvent('Page.loadEventFired', { sessionId: 'S2', timeoutMs: 1000 });
    socket.receive({ method: 'Page.loadEventFired', params: { from: 'S1' }, sessionId: 'S1' });
    socket.receive({ method: 'Page.loadEventFired', params: { from: 'S2' }, sessionId: 'S2' });
    await expect(waiting).resolves.toEqual({ from: 'S2' });
  });

  it('rejects an error response with a CdpError naming the method', async () => {
    const { socket, client } = await connected();
    const reply = client.send('Page.navigate', { url: 'about:blank' });
    socket.receive({ id: 1, error: { code: -32000, message: 'Cannot navigate' } });
    const error = await reply.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CdpError);
    expect((error as CdpError).method).toBe('Page.navigate');
    expect((error as CdpError).message).toBe('Cannot navigate');
  });

  it('delivers events to subscribers and stops after unsubscribe', async () => {
    const { socket, client } = await connected();
    const a = vi.fn();
    const b = vi.fn();
    const offA = client.on('Runtime.consoleAPICalled', a);
    client.on('Runtime.consoleAPICalled', b);

    socket.receive({ method: 'Runtime.consoleAPICalled', params: { n: 1 } });
    offA();
    socket.receive({ method: 'Runtime.consoleAPICalled', params: { n: 2 } });
    socket.receive({ method: 'Other.event', params: {} });

    expect(a).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith({ n: 1 }, undefined);
    expect(b).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenLastCalledWith({ n: 2 }, undefined);
  });

  it('waitForEvent times out with a CdpError', async () => {
    vi.useFakeTimers();
    const { socket, client } = await connected();
    const waiting = client.waitForEvent('Page.loadEventFired', { timeoutMs: 500 });
    const settled = waiting.catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(499);
    let done = false;
    void settled.then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const error = await settled;
    expect(error).toBeInstanceOf(CdpError);
    expect((error as CdpError).method).toBe('Page.loadEventFired');
    expect((error as CdpError).message).toContain('500 ms');

    // The handler is gone: a late event does not throw or resolve anything.
    socket.receive({ method: 'Page.loadEventFired', params: {} });
  });

  it('rejects every pending command and waiter when the socket closes', async () => {
    const { socket, client } = await connected();
    const one = client.send('Page.captureScreenshot').catch((e: unknown) => e);
    const two = client.send('Emulation.setDeviceMetricsOverride', {}, 'S1').catch((e: unknown) => e);
    const waiter = client
      .waitForEvent('Page.loadEventFired', { timeoutMs: 10_000 })
      .catch((e: unknown) => e);

    socket.serverClose();

    for (const [result, method] of [
      [await one, 'Page.captureScreenshot'],
      [await two, 'Emulation.setDeviceMetricsOverride'],
      [await waiter, 'Page.loadEventFired'],
    ] as const) {
      expect(result).toBeInstanceOf(CdpError);
      expect((result as CdpError).method).toBe(method);
      expect((result as CdpError).message).toBe(CONNECTION_CLOSED_MESSAGE);
    }

    await expect(client.send('Browser.close')).rejects.toBeInstanceOf(CdpError);
  });

  it('rejects the connection when the socket closes before opening', async () => {
    const socket = new FakeSocket();
    const promise = connectCdp('ws://fake', { createSocket: () => socket });
    socket.serverClose();
    await expect(promise).rejects.toThrow(CONNECTION_CLOSED_MESSAGE);
  });
});
