// Page helpers for `pnpm render:screenshots`: thin wrappers over CDP commands on one
// attached page session. Interactions go through `Input.dispatchMouseEvent` at element
// centres (user-equivalent, criterion 2.3), never through synthetic `el.click()`.

import type { CdpClient } from './cdp.ts';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CapturePage {
  setViewport(v: { width: number; height: number; dpr: number; mobile: boolean }): Promise<void>;
  clearLocalStorage(origin: string): Promise<void>;
  /** Resolves on `Page.loadEventFired`. */
  navigate(url: string): Promise<void>;
  /** `returnByValue`, `awaitPromise`; throws on `exceptionDetails`. */
  evaluate<T>(expression: string): Promise<T>;
  /** Default 10 000 ms, polled every 100 ms; fails with the label. */
  waitFor(selector: string, label: string, timeoutMs?: number): Promise<void>;
  /** `getBoundingClientRect`, null when missing or zero-sized. */
  rect(selector: string): Promise<Rect | null>;
  /** mouseMoved, mousePressed, mouseReleased at the centre. */
  click(selector: string, label: string): Promise<void>;
  hover(selector: string, label: string): Promise<void>;
  wheel(selector: string, deltaY: number): Promise<void>;
  /** keyDown (with `text` when given, so type-ahead sees a character), then keyUp. */
  press(key: string, label: string, text?: string): Promise<void>;
  capture(clip: Rect, format: 'png' | 'jpeg', quality?: number): Promise<Uint8Array>;
  /** `Page.setDocumentContent` on the main frame. */
  setContent(html: string): Promise<void>;
}

export const ELEMENT_WAIT_MS = 10_000;
export const ELEMENT_POLL_MS = 100;
export const NAVIGATION_TIMEOUT_MS = 30_000;

interface EvaluateResult {
  result?: { value?: unknown };
  exceptionDetails?: { text?: string; exception?: { description?: string } };
}

interface FrameTree {
  frameTree: { frame: { id: string } };
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Rounds a clip outward to half CSS pixels, so dpr 2 gives whole device pixels. */
export function roundClipOutward(clip: Rect): Rect {
  const left = Math.floor(clip.x * 2) / 2;
  const top = Math.floor(clip.y * 2) / 2;
  const right = Math.ceil((clip.x + clip.width) * 2) / 2;
  const bottom = Math.ceil((clip.y + clip.height) * 2) / 2;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Named keys the Render_Script presses: DOM `code` and Windows virtual key code. */
const NAMED_KEYS: Readonly<Record<string, { code: string; keyCode: number }>> = {
  Tab: { code: 'Tab', keyCode: 9 },
  Enter: { code: 'Enter', keyCode: 13 },
  Escape: { code: 'Escape', keyCode: 27 },
  ' ': { code: 'Space', keyCode: 32 },
};

/** `code` and `windowsVirtualKeyCode` of a key, or null when it is not supported. */
export function keyIdentity(key: string): { code: string; keyCode: number } | null {
  const named = NAMED_KEYS[key];
  if (named !== undefined) return named;
  if (/^[a-z]$/i.test(key)) {
    const upper = key.toUpperCase();
    return { code: `Key${upper}`, keyCode: upper.charCodeAt(0) };
  }
  if (/^[0-9]$/.test(key)) return { code: `Digit${key}`, keyCode: key.charCodeAt(0) };
  return null;
}

function rectExpression(selector: string): string {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0) || !(r.height > 0)) return null;
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  })()`;
}

export function createPage(cdp: CdpClient, sessionId: string): CapturePage {
  const send = <T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> =>
    cdp.send<T>(method, params, sessionId);

  const evaluate = async <T>(expression: string): Promise<T> => {
    const response = await send<EvaluateResult>('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails) {
      const details = response.exceptionDetails;
      const reason = details.exception?.description ?? details.text ?? 'unknown error';
      throw new Error(`Page script failed: ${reason}`);
    }
    return response.result?.value as T;
  };

  const rect = (selector: string): Promise<Rect | null> => evaluate<Rect | null>(rectExpression(selector));

  const waitFor = async (selector: string, label: string, timeoutMs = ELEMENT_WAIT_MS): Promise<void> => {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      if (await rect(selector)) return;
      if (Date.now() >= deadline) {
        throw new Error(`${label} did not appear within ${timeoutMs} ms (${selector})`);
      }
      await delay(ELEMENT_POLL_MS);
    }
  };

  const centreOf = async (selector: string, label: string): Promise<{ x: number; y: number }> => {
    await waitFor(selector, label);
    const box = await rect(selector);
    if (!box) throw new Error(`${label} is missing or has no size (${selector})`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  const mouse = (params: Record<string, unknown>): Promise<unknown> =>
    send('Input.dispatchMouseEvent', params);

  return {
    async setViewport({ width, height, dpr, mobile }) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: dpr,
        mobile,
        screenWidth: width,
        screenHeight: height,
      });
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
      });
    },

    async clearLocalStorage(origin) {
      await send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage' });
    },

    async navigate(url) {
      const loaded = cdp.waitForEvent('Page.loadEventFired', {
        sessionId,
        timeoutMs: NAVIGATION_TIMEOUT_MS,
      });
      // Avoid an unhandled rejection if navigation itself fails first.
      loaded.catch(() => undefined);
      const result = await send<{ errorText?: string }>('Page.navigate', { url });
      if (result.errorText) throw new Error(`Navigation to ${url} failed: ${result.errorText}`);
      await loaded;
    },

    evaluate,
    waitFor,
    rect,

    async click(selector, label) {
      const { x, y } = await centreOf(selector, label);
      await mouse({ type: 'mouseMoved', x, y, button: 'none' });
      await mouse({ type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await mouse({ type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    },

    async hover(selector, label) {
      const { x, y } = await centreOf(selector, label);
      await mouse({ type: 'mouseMoved', x, y, button: 'none' });
    },

    async wheel(selector, deltaY) {
      const { x, y } = await centreOf(selector, selector);
      await mouse({ type: 'mouseWheel', x, y, deltaX: 0, deltaY });
    },

    async press(key, label, text) {
      const identity = keyIdentity(key);
      if (identity === null) throw new Error(`${label}: unsupported key ${JSON.stringify(key)}`);
      const base = {
        key,
        code: identity.code,
        windowsVirtualKeyCode: identity.keyCode,
        nativeVirtualKeyCode: identity.keyCode,
      };
      // 'keyDown' with text also emits the character (type-ahead); 'rawKeyDown' does not.
      await send(
        'Input.dispatchKeyEvent',
        text === undefined
          ? { type: 'rawKeyDown', ...base }
          : { type: 'keyDown', ...base, text, unmodifiedText: text },
      );
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    },

    async capture(clip, format, quality) {
      const params: Record<string, unknown> = {
        format,
        clip: { ...roundClipOutward(clip), scale: 1 },
        captureBeyondViewport: false,
        fromSurface: true,
      };
      if (format === 'jpeg' && quality !== undefined) params.quality = quality;
      const { data } = await send<{ data: string }>('Page.captureScreenshot', params);
      return new Uint8Array(Buffer.from(data, 'base64'));
    },

    async setContent(html) {
      const tree = await send<FrameTree>('Page.getFrameTree');
      await send('Page.setDocumentContent', { frameId: tree.frameTree.frame.id, html });
    },
  };
}
