/**
 * Shared Chrome lookup for the Node scripts that drive headless Chrome
 * (`render-og-image.ts`, `render-screenshots.ts`). Pure: the environment and
 * the file existence check are passed in.
 */

/** Default Chrome locations, tried in order after `CHROME_PATH`. */
export const CHROME_CANDIDATES: readonly string[] = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

/**
 * Returns the first existing Chrome executable: `env.CHROME_PATH` when set and
 * present, then `CHROME_CANDIDATES` in order; `null` when none exists.
 */
export function findChrome(
  env: { CHROME_PATH?: string },
  exists: (p: string) => boolean,
): string | null {
  const candidates = [env.CHROME_PATH, ...CHROME_CANDIDATES].filter((p): p is string => Boolean(p));
  return candidates.find((p) => exists(p)) ?? null;
}
