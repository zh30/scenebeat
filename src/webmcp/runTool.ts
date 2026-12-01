/**
 * The runner of every Agent_Tool call (scenebeat-webmcp, criterion 5.8).
 *
 * Order: the AbortSignal (and a mounted app), the Tool_Input, the Regeneration_Delay
 * flush and App_Snapshot, the Tool_Gate, then the tool's handler. Any exception
 * becomes `internal_error` with the fixed message; the exception itself is never
 * read into the result. Never throws or rejects. No DOM and no `window`.
 */
import { gateTool, gateView } from '../core/webmcpGate';
import { validateInput } from '../core/webmcpInput';
import { invalidInput, toolError, type ToolResult } from '../core/webmcpResults';
import type { ToolName } from '../core/webmcpTools';
import { HANDLERS, type Handler } from './handlers';
import type { ToolHost } from './toolHost';

/** The current ToolHost, or null after the App unmounted. */
export type HostGetter = () => ToolHost | null;

async function run<N extends ToolName>(
  name: N,
  rawInput: unknown,
  signal: AbortSignal | undefined,
  getHost: HostGetter,
): Promise<ToolResult> {
  if (signal?.aborted) return toolError('aborted');
  const host = getHost();
  if (host === null) return toolError('aborted');

  const checked = validateInput(name, rawInput);
  if (!checked.ok) return invalidInput(checked.field);

  host.flushStoryboard();
  const snap = host.snapshot();

  const blocked = gateTool(name, gateView(snap));
  if (blocked !== null) return toolError(blocked);

  const handler = HANDLERS[name] as Handler<N>;
  return await handler(checked.input, { host, snap, signal });
}

export async function runTool(
  name: ToolName,
  rawInput: unknown,
  signal: AbortSignal | undefined,
  getHost: HostGetter,
): Promise<ToolResult> {
  try {
    return await run(name, rawInput, signal, getHost);
  } catch {
    return toolError('internal_error');
  }
}
