/**
 * Registers the Agent_Tools while the App is mounted (scenebeat-webmcp,
 * Requirements 1.3, 1.4, 1.7, 1.10).
 *
 * Without a Model_Context nothing happens (1.7). Otherwise one AbortController
 * per mount is passed to `registerAgentTools` (1.3); the cleanup aborts it,
 * which unregisters every tool (1.4). There is no build-mode check, so the
 * tools also register on the Dev_Server (1.10).
 */
import { useEffect } from 'react';
import type { WebMcpDeps } from './deps';
import { registerAgentTools } from './register';
import type { ToolHost } from './toolHost';

export function useWebMcp(deps: WebMcpDeps, hostRef: { current: ToolHost | null }): void {
  useEffect(() => {
    if (deps.modelContext === null) return undefined;
    const controller = new AbortController();
    void registerAgentTools(deps, () => hostRef.current, controller.signal);
    return () => controller.abort();
    // hostRef is a stable ref object, read through the getter at call time.
  }, [deps]);
}
