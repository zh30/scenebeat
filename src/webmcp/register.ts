/**
 * The Tool_Registrar (scenebeat-webmcp, Requirement 1).
 *
 * Registers every Agent_Tool of the catalog with the Model_Context, in catalog
 * order and in one synchronous loop. Each registration uses the same `signal`,
 * so aborting it unregisters every tool. A `registerTool` that throws or
 * rejects is swallowed and the remaining tools still register (criterion 1.6).
 * No `exposedTo` is passed (criterion 1.8). No DOM and no `window`.
 */
import type { ToolExecute } from '../core/webmcpContext';
import type { ToolResult } from '../core/webmcpResults';
import { TOOL_CATALOG, toRegistration } from '../core/webmcpTools';
import type { WebMcpDeps } from './deps';
import { runTool, type HostGetter } from './runTool';

const identity = (result: ToolResult): unknown => result;

/** Resolves when every registration settled; never rejects. */
export function registerAgentTools(
  deps: WebMcpDeps,
  getHost: HostGetter,
  signal: AbortSignal,
): Promise<void> {
  const modelContext = deps.modelContext;
  if (modelContext === null) return Promise.resolve();
  const encode = deps.encodeResult ? deps.encodeResult.bind(deps) : identity;

  const registrations: Promise<unknown>[] = [];
  for (const def of TOOL_CATALOG) {
    const execute: ToolExecute = (input, options) =>
      runTool(def.name, input, options?.signal, getHost).then(encode);
    let registration: Promise<unknown>;
    try {
      registration = Promise.resolve(
        modelContext.registerTool({ ...toRegistration(def), execute }, { signal }),
      ).catch(() => undefined);
    } catch {
      registration = Promise.resolve();
    }
    registrations.push(registration);
  }

  const settled = Promise.allSettled(registrations);
  try {
    if (typeof modelContext.waitForToolsUntil === 'function') {
      // A returned promise that rejects must not surface as unhandled.
      Promise.resolve(modelContext.waitForToolsUntil(settled)).catch(() => undefined);
    }
  } catch {
    // Ignored: registration does not depend on waitForToolsUntil.
  }

  return settled.then(() => undefined);
}
