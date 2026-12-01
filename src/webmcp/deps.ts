/**
 * Every browser value the WebMCP layer uses, gathered into one injected object.
 *
 * `App` receives a `WebMcpDeps` through its optional `webmcp` prop. The real
 * value is built by `src/webmcp/browserDeps.ts`, which only `src/main.tsx`
 * imports. `defaultWebMcpDeps()` is the safe fallback used when no prop is
 * passed (tests, existing component tests): no Model_Context, so no tool is
 * registered and the app behaves as before (Requirements 1.7, 4.9, 16.2).
 */

import type { ModelContextLike } from '../core/webmcpContext';
import type { ToolResult } from '../core/webmcpResults';

export interface WebMcpDeps {
  /** `null`: WebMCP unsupported; nothing is registered. */
  modelContext: ModelContextLike | null;
  /** Turns a Tool_Result into the value `execute` resolves to. Default: identity. */
  encodeResult?(result: ToolResult): unknown;
}

/** No Model_Context and no `encodeResult` (the identity default applies). */
export function defaultWebMcpDeps(): WebMcpDeps {
  return { modelContext: null };
}
