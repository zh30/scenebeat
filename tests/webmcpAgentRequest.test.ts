import { describe, expect, it, vi } from 'vitest';
import { createAgentRequest } from '../src/webmcp/agentRequest';
import { AGENT_REPLACE_MESSAGE } from '../src/components/ConfirmReplaceDialog';

describe('createAgentRequest', () => {
  it('carries the agent confirmation message', () => {
    const { request } = createAgentRequest(undefined, () => {});
    expect(request.message).toBe(AGENT_REPLACE_MESSAGE);
  });

  it('settles once: only the first outcome counts', async () => {
    const onAbort = vi.fn();
    const controller = new AbortController();
    const { request, promise } = createAgentRequest(controller.signal, onAbort);
    request.settle('replace');
    request.settle('keep');
    request.settle('superseded');
    await expect(promise).resolves.toBe('replace');
    expect(onAbort).not.toHaveBeenCalled();
  });

  it('an abort calls onAbort once and settles aborted', async () => {
    const onAbort = vi.fn();
    const controller = new AbortController();
    const { request, promise } = createAgentRequest(controller.signal, onAbort);
    controller.abort();
    expect(onAbort).toHaveBeenCalledTimes(1);
    request.settle('replace');
    await expect(promise).resolves.toBe('aborted');
    expect(onAbort).toHaveBeenCalledTimes(1);
  });

  it('an already aborted signal settles aborted at once', async () => {
    const onAbort = vi.fn();
    const controller = new AbortController();
    controller.abort();
    const { request, promise } = createAgentRequest(controller.signal, onAbort);
    expect(onAbort).toHaveBeenCalledTimes(1);
    request.settle('keep');
    await expect(promise).resolves.toBe('aborted');
  });

  it('settling removes the abort listener, so a later abort has no effect', async () => {
    const onAbort = vi.fn();
    const controller = new AbortController();
    const signal = controller.signal;
    const add = vi.spyOn(signal, 'addEventListener');
    const remove = vi.spyOn(signal, 'removeEventListener');
    const { request, promise } = createAgentRequest(signal, onAbort);
    expect(add).toHaveBeenCalledTimes(1);
    const listener = add.mock.calls[0][1];
    request.settle('keep');
    expect(remove).toHaveBeenCalledWith('abort', listener);
    controller.abort();
    expect(onAbort).not.toHaveBeenCalled();
    await expect(promise).resolves.toBe('keep');
  });

  it('works without a signal', async () => {
    const onAbort = vi.fn();
    const { request, promise } = createAgentRequest(undefined, onAbort);
    request.settle('superseded');
    await expect(promise).resolves.toBe('superseded');
    expect(onAbort).not.toHaveBeenCalled();
  });
});
