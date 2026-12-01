/**
 * Transcript_Resolution for the transcript Agent_Tools (`set_transcript`,
 * `load_sample`, `clear_transcript`; Requirements 7.1, 7.7, 7.10). Each tool
 * maps to the matching Launch_Intent and is resolved by `resolveLaunch`, so an
 * agent replaces the transcript under the same rules as a shortcut or a share.
 * The sample transcript is a parameter, so this module never imports
 * `src/data/`. Pure: no I/O, React, or DOM.
 */
import { resolveLaunch, type LaunchIntent } from './launchParams';

export type TranscriptKind = 'set_transcript' | 'load_sample' | 'clear_transcript';

export type TranscriptDecision =
  | { kind: 'unchanged' }
  | { kind: 'apply'; transcript: string }
  | { kind: 'confirm'; transcript: string };

/** The Launch_Intent that matches a transcript tool (criterion 7.1). */
export function intentFor(kind: TranscriptKind, text: string): LaunchIntent {
  switch (kind) {
    case 'set_transcript':
      return { kind: 'share', transcript: text };
    case 'load_sample':
      return { kind: 'load-sample' };
    case 'clear_transcript':
      return { kind: 'new-transcript' };
  }
}

/**
 * `resolveLaunch(intentFor(kind, text), current, sample)`, except that a
 * `noop` or a new transcript equal to `current` is `unchanged` (criterion 7.7).
 */
export function decideTranscript(
  kind: TranscriptKind,
  text: string,
  current: string,
  sample: string,
): TranscriptDecision {
  const resolution = resolveLaunch(intentFor(kind, text), current, sample);
  if (resolution.kind === 'noop' || resolution.transcript === current) {
    return { kind: 'unchanged' };
  }
  return { kind: resolution.kind, transcript: resolution.transcript };
}
