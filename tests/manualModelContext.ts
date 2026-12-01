// Fake Model_Context for WebMCP tests (not a test file): a `ModelContextLike`
// that stores registered tools by name like the WebMCP draft does. A duplicate
// name throws, aborting the registration signal removes the tool, and
// `call(name, input, signal?)` delivers the result after a JSON round trip, as
// a browser would hand it to an agent.
import type { ModelContextLike, ToolExecute } from '../src/core/webmcpContext';
import type { ToolRegistration } from '../src/core/webmcpTools';

export type RegisteredTool = ToolRegistration & { execute: ToolExecute };

/** One `registerTool` call as the app made it, including failed ones. */
export interface RegistrationCall {
  tool: RegisteredTool;
  options: { signal?: AbortSignal } | undefined;
  /** What the fake did with the call. */
  outcome: 'registered' | 'duplicate' | 'thrown' | 'rejected' | 'aborted';
}

export interface ManualModelContextOptions {
  /** When false, the context has no `waitForToolsUntil` member. Default true. */
  waitForToolsUntil?: boolean;
  /** Names whose `registerTool` call throws synchronously. */
  throwFor?: readonly string[];
  /** Names whose `registerTool` call returns a rejected promise. */
  rejectFor?: readonly string[];
}

export interface ManualModelContext {
  /** The object to pass as the Model_Context. */
  context: ModelContextLike;
  /** Currently registered tools, in registration order. */
  tools(): RegisteredTool[];
  /** Names of the currently registered tools, in registration order. */
  toolNames(): string[];
  /** Every `registerTool` call in call order. */
  registrations: RegistrationCall[];
  /** Promises passed to `waitForToolsUntil`, in call order. */
  waitPromises: Promise<unknown>[];
  /**
   * Calls the registered tool's `execute` with `{ signal }` (a fresh signal
   * when none is given) and returns the result after a JSON round trip.
   * Throws when no tool of that name is registered.
   */
  call(name: string, input: unknown, signal?: AbortSignal): Promise<unknown>;
}

export function createManualModelContext(options: ManualModelContextOptions = {}): ManualModelContext {
  const throwFor = new Set(options.throwFor ?? []);
  const rejectFor = new Set(options.rejectFor ?? []);
  const registered = new Map<string, RegisteredTool>();
  const registrations: RegistrationCall[] = [];
  const waitPromises: Promise<unknown>[] = [];

  const registerTool = (
    tool: RegisteredTool,
    registerOptions?: { signal?: AbortSignal },
  ): unknown => {
    const record = (outcome: RegistrationCall['outcome']): void => {
      registrations.push({ tool, options: registerOptions, outcome });
    };
    if (throwFor.has(tool.name)) {
      record('thrown');
      throw new Error(`registerTool failed for ${tool.name}`);
    }
    if (rejectFor.has(tool.name)) {
      record('rejected');
      return Promise.reject(new Error(`registerTool rejected for ${tool.name}`));
    }
    if (registered.has(tool.name)) {
      record('duplicate');
      throw new DOMException(`A tool named ${tool.name} is already registered`, 'InvalidStateError');
    }
    const signal = registerOptions?.signal;
    if (signal?.aborted) {
      record('aborted');
      return undefined;
    }
    registered.set(tool.name, tool);
    record('registered');
    signal?.addEventListener(
      'abort',
      () => {
        if (registered.get(tool.name) === tool) registered.delete(tool.name);
      },
      { once: true },
    );
    return undefined;
  };

  const context: ModelContextLike = { registerTool };
  if (options.waitForToolsUntil !== false) {
    context.waitForToolsUntil = (settled: Promise<unknown>): unknown => {
      waitPromises.push(settled);
      return undefined;
    };
  }

  return {
    context,
    tools: () => [...registered.values()],
    toolNames: () => [...registered.keys()],
    registrations,
    waitPromises,
    async call(name, input, signal) {
      const tool = registered.get(name);
      if (tool === undefined) throw new Error(`No tool named ${name} is registered`);
      const result = await tool.execute(input, { signal: signal ?? new AbortController().signal });
      return result === undefined ? undefined : JSON.parse(JSON.stringify(result));
    },
  };
}
