// Feature: scenebeat-webmcp, Property 110: Transcript tools resolve like Launch_Intents
// For any current transcript, sample transcript, tool kind, and tool text,
// `decideTranscript` returns `unchanged` exactly when `resolveLaunch` of the
// matching intent (`share`, `load-sample`, or `new-transcript`) returns `noop`
// or its transcript equals the current text; otherwise it returns the same kind
// (`apply` or `confirm`) and the same transcript as `resolveLaunch`; in
// particular `confirm` exactly when the current transcript is non-blank and
// differs from the new one.
// **Validates: Requirements 7.1, 7.7, 7.10**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { resolveLaunch, type LaunchIntent } from '../../src/core/launchParams';
import { decideTranscript, type TranscriptKind } from '../../src/core/webmcpTranscript';
import { transcriptPairArb } from './arbitraries';

/** The Launch_Intent each transcript tool matches (criterion 7.1), written independently. */
function matchingIntent(kind: TranscriptKind, text: string): LaunchIntent {
  if (kind === 'set_transcript') return { kind: 'share', transcript: text };
  if (kind === 'load_sample') return { kind: 'load-sample' };
  return { kind: 'new-transcript' };
}

describe('Property 110: Transcript tools resolve like Launch_Intents', () => {
  it('decideTranscript equals resolveLaunch of the matching intent, mapped to apply/confirm', () => {
    fc.assert(
      fc.property(transcriptPairArb, ({ kind, current, sample, text }) => {
        const decision = decideTranscript(kind, text, current, sample);
        const resolution = resolveLaunch(matchingIntent(kind, text), current, sample);

        if (resolution.kind === 'noop' || resolution.transcript === current) {
          expect(decision).toEqual({ kind: 'unchanged' });
          return;
        }
        expect(decision).toEqual({ kind: resolution.kind, transcript: resolution.transcript });

        // `confirm` exactly when the current transcript is non-blank and differs.
        const expectedNew = kind === 'set_transcript' ? text : kind === 'load_sample' ? sample : '';
        expect(resolution.transcript).toBe(expectedNew);
        expect(decision.kind === 'confirm').toBe(current.trim() !== '' && current !== expectedNew);
      }),
      { numRuns: 100 },
    );
  });
});
