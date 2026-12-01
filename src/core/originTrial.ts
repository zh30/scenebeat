// Origin_Trial_Injector: turns the optional WebMCP origin trial token from the
// build environment into a meta tag, nothing, or a build error. Pure: no file
// I/O, no environment access, never throws. The plugin in
// scripts/originTrialPlugin.ts reads the variable and calls this module.

/** The environment variable that holds the Origin_Trial_Token. */
export const ORIGIN_TRIAL_ENV = 'VITE_WEBMCP_ORIGIN_TRIAL';

/** The longest token accepted, in characters (after trimming). */
export const MAX_TOKEN_LENGTH = 4096;

export type OriginTrialResult =
  | { kind: 'none' }
  | { kind: 'tag'; token: string } // token is trimmed
  | { kind: 'invalid'; message: string }; // never contains the token

const TOKEN_PATTERN = /^[A-Za-z0-9+/=]+$/;

// Fixed text: it never includes the token, so a failing build does not print it.
const INVALID_MESSAGE =
  `${ORIGIN_TRIAL_ENV} is not a valid origin trial token ` +
  `(allowed: A-Z a-z 0-9 + / =, at most ${MAX_TOKEN_LENGTH} characters)`;

/**
 * Classifies a raw environment value: blank (undefined, empty, or whitespace)
 * gives `none`; a trimmed value of 1 to MAX_TOKEN_LENGTH characters of
 * `A-Za-z0-9+/=` gives `tag`; anything else gives `invalid`.
 */
export function originTrialTag(raw: string | undefined): OriginTrialResult {
  if (typeof raw !== 'string') return { kind: 'none' };
  const token = raw.trim();
  if (token.length === 0) return { kind: 'none' };
  if (token.length > MAX_TOKEN_LENGTH || !TOKEN_PATTERN.test(token)) {
    return { kind: 'invalid', message: INVALID_MESSAGE };
  }
  return { kind: 'tag', token };
}

/**
 * The meta element for a valid token. The valid alphabet needs no HTML
 * escaping, so the token is inserted as is.
 */
export function originTrialMetaHtml(token: string): string {
  return `<meta http-equiv="origin-trial" content="${token}">`;
}
