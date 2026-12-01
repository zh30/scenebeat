// Feature: scenebeat-webmcp, Property 111: Context detection
// For any `document` and `navigator` description in which each `modelContext` member is
// missing, `null`, a number, a string, an object without `registerTool`, an object whose
// `registerTool` is not a function, a getter that throws, or a valid object,
// `detectModelContext` does not throw; it returns the document context when that is valid,
// otherwise the navigator context when that is valid, and `unsupported` when neither is
// valid; the reported `source` matches the chosen member.
// **Validates: Requirements 1.1, 1.2**
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { detectModelContext } from '../../src/core/webmcpContext';
import type { Detected } from '../../src/core/webmcpContext';
import { contextEnvArb } from './arbitraries';

describe('Property 111: Context detection', () => {
  it('prefers a valid document context, then a valid navigator context, else unsupported', () => {
    fc.assert(
      fc.property(contextEnvArb, ({ env, document, navigator }) => {
        let result: Detected | undefined;
        expect(() => {
          result = detectModelContext(env);
        }).not.toThrow();
        if (document.valid) {
          expect(result).toEqual({ kind: 'supported', source: 'document', context: document.context });
          expect(result?.kind === 'supported' && result.context).toBe(document.context);
        } else if (navigator.valid) {
          expect(result).toEqual({ kind: 'supported', source: 'navigator', context: navigator.context });
          expect(result?.kind === 'supported' && result.context).toBe(navigator.context);
        } else {
          expect(result).toEqual({ kind: 'unsupported' });
        }
      }),
      { numRuns: 100 },
    );
  });
});
