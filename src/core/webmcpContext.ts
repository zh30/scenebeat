// Context_Detector: picks the page's Model_Context (WebMCP) from a description
// of the `document` and `navigator` members. Pure: it only reads the values it
// is given, and every read is guarded so a throwing getter counts as missing.

import type { ToolRegistration } from './webmcpTools';

/** The callback the browser invokes when an agent calls a tool. */
export type ToolExecute = (input: unknown, options?: { signal?: AbortSignal }) => Promise<unknown>;

/** The subset of the WebMCP Model_Context that SceneBeat uses. */
export interface ModelContextLike {
  registerTool(
    tool: ToolRegistration & { execute: ToolExecute },
    options?: { signal?: AbortSignal },
  ): unknown;
  waitForToolsUntil?(settled: Promise<unknown>): unknown;
}

/** The objects the detector looks at (normally the real `document` and `navigator`). */
export interface DetectEnv {
  document: unknown;
  navigator: unknown;
}

export type Detected =
  | { kind: 'supported'; source: 'document' | 'navigator'; context: ModelContextLike }
  | { kind: 'unsupported' };

/** Reads `host.modelContext` and returns it when it qualifies, else null. Never throws. */
function candidate(host: unknown): ModelContextLike | null {
  try {
    if (host === null || host === undefined) return null;
    const value: unknown = (host as { modelContext?: unknown }).modelContext;
    if (value === null || typeof value !== 'object') return null;
    const register: unknown = (value as { registerTool?: unknown }).registerTool;
    return typeof register === 'function' ? (value as ModelContextLike) : null;
  } catch {
    return null;
  }
}

/** document.modelContext first, navigator.modelContext only as a fallback; every read is guarded. */
export function detectModelContext(env: DetectEnv): Detected {
  let documentHost: unknown;
  let navigatorHost: unknown;
  try {
    documentHost = env.document;
  } catch {
    documentHost = undefined;
  }
  const fromDocument = candidate(documentHost);
  if (fromDocument !== null) {
    return { kind: 'supported', source: 'document', context: fromDocument };
  }
  try {
    navigatorHost = env.navigator;
  } catch {
    navigatorHost = undefined;
  }
  const fromNavigator = candidate(navigatorHost);
  if (fromNavigator !== null) {
    return { kind: 'supported', source: 'navigator', context: fromNavigator };
  }
  return { kind: 'unsupported' };
}
