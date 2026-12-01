// CDP client for `pnpm render:screenshots`: one browser-level WebSocket to headless
// Chrome with flat sessions (commands and events carry an optional `sessionId`).
// The socket arrives through a factory so tests can pass a fake; the default uses
// Node's global `WebSocket` (Node 22 and later). No package dependency.

export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(
    type: 'open' | 'message' | 'close' | 'error',
    listener: (event: { data?: unknown }) => void,
  ): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export class CdpError extends Error {
  constructor(
    readonly method: string,
    message: string,
  ) {
    super(message);
    this.name = 'CdpError';
  }
}

export interface CdpClient {
  send<T = unknown>(method: string, params?: Record<string, unknown>, sessionId?: string): Promise<T>;
  /** Subscribe to an event; returns an unsubscribe function. */
  on(method: string, handler: (params: unknown, sessionId: string | undefined) => void): () => void;
  waitForEvent<T = unknown>(
    method: string,
    options: { sessionId?: string; timeoutMs: number },
  ): Promise<T>;
  close(): void;
}

export const DEFAULT_COMMAND_TIMEOUT_MS = 30_000;
export const CONNECTION_CLOSED_MESSAGE = 'Chrome closed the DevTools connection';

const OPEN = 1;

type EventHandler = (params: unknown, sessionId: string | undefined) => void;

interface Pending {
  method: string;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const defaultFactory: WebSocketFactory = (url) => new WebSocket(url) as unknown as WebSocketLike;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function textOf(data: unknown): string | undefined {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  if (ArrayBuffer.isView(data)) return new TextDecoder().decode(data);
  return undefined;
}

/**
 * Opens the DevTools WebSocket at `url` and resolves once it is open. Rejects if the
 * socket closes or errors before opening.
 */
export function connectCdp(
  url: string,
  options: { createSocket?: WebSocketFactory; commandTimeoutMs?: number } = {},
): Promise<CdpClient> {
  const createSocket = options.createSocket ?? defaultFactory;
  const commandTimeoutMs = options.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;

  let socket: WebSocketLike;
  try {
    socket = createSocket(url);
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }

  let nextId = 1;
  let closed = false;
  let opened = false;
  const pending = new Map<number, Pending>();
  const handlers = new Map<string, Set<EventHandler>>();
  const closeListeners = new Set<() => void>();

  const on = (method: string, handler: EventHandler): (() => void) => {
    let set = handlers.get(method);
    if (!set) {
      set = new Set();
      handlers.set(method, set);
    }
    set.add(handler);
    return () => {
      const current = handlers.get(method);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) handlers.delete(method);
    };
  };

  const shutDown = (): void => {
    if (closed) return;
    closed = true;
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.reject(new CdpError(entry.method, CONNECTION_CLOSED_MESSAGE));
    }
    for (const listener of [...closeListeners]) listener();
    closeListeners.clear();
  };

  const onMessage = (event: { data?: unknown }): void => {
    const text = textOf(event.data);
    if (text === undefined) return;
    let message: unknown;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (!isRecord(message)) return;

    if (typeof message.id === 'number') {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (isRecord(message.error)) {
        const reason = typeof message.error.message === 'string' ? message.error.message : 'unknown error';
        entry.reject(new CdpError(entry.method, reason));
      } else if (message.error !== undefined) {
        entry.reject(new CdpError(entry.method, String(message.error)));
      } else {
        entry.resolve(message.result);
      }
      return;
    }

    if (typeof message.method === 'string') {
      const set = handlers.get(message.method);
      if (!set) return;
      const sessionId = typeof message.sessionId === 'string' ? message.sessionId : undefined;
      for (const handler of [...set]) handler(message.params, sessionId);
    }
  };

  const client: CdpClient = {
    send<T = unknown>(method: string, params?: Record<string, unknown>, sessionId?: string): Promise<T> {
      if (closed || socket.readyState !== OPEN) {
        return Promise.reject(new CdpError(method, CONNECTION_CLOSED_MESSAGE));
      }
      const id = nextId++;
      const message: Record<string, unknown> = { id, method, params: params ?? {} };
      if (sessionId !== undefined) message.sessionId = sessionId;
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          if (!pending.delete(id)) return;
          reject(new CdpError(method, `${method} timed out after ${commandTimeoutMs} ms`));
        }, commandTimeoutMs);
        pending.set(id, { method, resolve: resolve as (value: unknown) => void, reject, timer });
        try {
          socket.send(JSON.stringify(message));
        } catch (error) {
          pending.delete(id);
          clearTimeout(timer);
          reject(new CdpError(method, error instanceof Error ? error.message : String(error)));
        }
      });
    },

    on,

    waitForEvent<T = unknown>(
      method: string,
      { sessionId, timeoutMs }: { sessionId?: string; timeoutMs: number },
    ): Promise<T> {
      if (closed) return Promise.reject(new CdpError(method, CONNECTION_CLOSED_MESSAGE));
      return new Promise<T>((resolve, reject) => {
        const finish = (): void => {
          clearTimeout(timer);
          unsubscribe();
          closeListeners.delete(onClose);
        };
        const onClose = (): void => {
          finish();
          reject(new CdpError(method, CONNECTION_CLOSED_MESSAGE));
        };
        const unsubscribe = on(method, (params, eventSession) => {
          if (sessionId !== undefined && eventSession !== sessionId) return;
          finish();
          resolve(params as T);
        });
        const timer = setTimeout(() => {
          finish();
          reject(new CdpError(method, `Timed out after ${timeoutMs} ms waiting for ${method}`));
        }, timeoutMs);
        closeListeners.add(onClose);
      });
    },

    close(): void {
      const wasClosed = closed;
      shutDown();
      if (wasClosed) return;
      try {
        socket.close();
      } catch {
        // Already closing; nothing to do.
      }
    },
  };

  return new Promise<CdpClient>((resolve, reject) => {
    socket.addEventListener('open', () => {
      if (closed) return;
      opened = true;
      resolve(client);
    });
    socket.addEventListener('message', onMessage);
    const onEnd = (): void => {
      shutDown();
      if (!opened) reject(new Error(CONNECTION_CLOSED_MESSAGE));
    };
    socket.addEventListener('close', onEnd);
    socket.addEventListener('error', onEnd);
    if (socket.readyState === OPEN) {
      opened = true;
      resolve(client);
    }
  });
}
