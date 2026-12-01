/**
 * Real browser `WebMcpDeps`. This is the only module that reads `document` and
 * `navigator` for WebMCP. Only `src/main.tsx` imports it; tests use
 * `defaultWebMcpDeps()` or fakes (Requirements 1.1, 1.7, 16.3).
 *
 * The Context_Detector runs once, here. When neither `document.modelContext`
 * nor `navigator.modelContext` qualifies, or the globals are missing (Node,
 * workers), `modelContext` is `null` and no tool is registered.
 */

import { detectModelContext, type DetectEnv } from '../core/webmcpContext';
import type { WebMcpDeps } from './deps';

/** The real globals, or `undefined` where they do not exist. Never throws. */
function browserEnv(): DetectEnv {
  return {
    document: typeof document === 'undefined' ? undefined : document,
    navigator: typeof navigator === 'undefined' ? undefined : navigator,
  };
}

export function createBrowserWebMcpDeps(env: DetectEnv = browserEnv()): WebMcpDeps {
  const detected = detectModelContext(env);
  return { modelContext: detected.kind === 'supported' ? detected.context : null };
}
