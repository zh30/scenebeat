/**
 * The bridge between an agent's `set_transcript` call and the Replace_Confirmation
 * dialog (Requirements 7.3 to 7.6, 13.2, 13.5).
 *
 * An AgentRequest settles at most once. An abort of the call's signal (also one that
 * was already aborted) closes the dialog through `onAbort` and settles `aborted`.
 * Settling removes the abort listener, so a later abort has no effect.
 */
import { AGENT_REPLACE_MESSAGE } from '../components/ConfirmReplaceDialog';

/** How an Agent_Confirmation ended. */
export type TranscriptOutcome = 'replace' | 'keep' | 'superseded' | 'aborted';

export interface AgentRequest {
  /** Body text of the Agent_Confirmation dialog. */
  readonly message: string;
  /** Ends the request; only the first call has an effect. */
  settle(outcome: TranscriptOutcome): void;
}

export function createAgentRequest(
  signal: AbortSignal | undefined,
  onAbort: () => void,
): { request: AgentRequest; promise: Promise<TranscriptOutcome> } {
  let resolve!: (outcome: TranscriptOutcome) => void;
  const promise = new Promise<TranscriptOutcome>((r) => {
    resolve = r;
  });
  let settled = false;

  const settle = (outcome: TranscriptOutcome): void => {
    if (settled) return;
    settled = true;
    signal?.removeEventListener('abort', handleAbort);
    resolve(outcome);
  };

  function handleAbort(): void {
    if (settled) return;
    onAbort();
    settle('aborted');
  }

  const request: AgentRequest = { message: AGENT_REPLACE_MESSAGE, settle };

  if (signal) {
    if (signal.aborted) handleAbort();
    else signal.addEventListener('abort', handleAbort, { once: true });
  }

  return { request, promise };
}
