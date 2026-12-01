// Feature: scenebeat-webmcp, Property 112: Origin trial injection
// For any string (including blank, whitespace-padded valid tokens, tokens with each
// of the characters outside `A-Za-z0-9+/=`, and tokens of 4,090 to 4,100 characters)
// and `undefined`, `originTrialTag` does not throw and returns `none` for blank input,
// exactly one `tag` whose `token` equals the trimmed input when the trimmed input is
// 1 to 4096 characters of `A-Za-z0-9+/=`, and `invalid` otherwise with a `message`
// that names `VITE_WEBMCP_ORIGIN_TRIAL` and is a fixed text independent of the input,
// so it never contains the token; `originTrialMetaHtml` of a valid token contains the
// token once, inside the `content` attribute.
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ORIGIN_TRIAL_ENV, originTrialMetaHtml, originTrialTag } from '../../src/core/originTrial';
import { ORIGIN_TRIAL_INVALID_MESSAGE, tokenCaseArb } from './arbitraries';

describe('Property 112: Origin trial injection', () => {
  it('classifies every token as none, tag, or invalid without throwing', () => {
    fc.assert(
      fc.property(tokenCaseArb, ({ raw, trimmed, expected }) => {
        const result = originTrialTag(raw);
        expect(result.kind).toBe(expected);

        if (result.kind === 'tag') {
          expect(result.token).toBe(trimmed);
          const html = originTrialMetaHtml(result.token);
          expect(html).toBe(`<meta http-equiv="origin-trial" content="${result.token}">`);
          const contents = [...html.matchAll(/content="([^"]*)"/g)].map((m) => m[1]);
          expect(contents).toEqual([result.token]);
        } else if (result.kind === 'invalid') {
          expect(result.message).toBe(ORIGIN_TRIAL_INVALID_MESSAGE);
          expect(result.message).toContain(ORIGIN_TRIAL_ENV);
          expect(result.message.includes(trimmed as string)).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});
