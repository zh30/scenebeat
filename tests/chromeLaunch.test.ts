// Unit tests for the Render_Script's Chrome launcher pure parts and the shared Chrome lookup.
// No real Chrome launch (Requirements 5.4, 5.5).
import { describe, expect, it } from 'vitest';
import { CHROME_CANDIDATES, findChrome } from '../scripts/chromePath.ts';
import { chromeArgs, parseDevToolsActivePort } from '../scripts/screenshots/chrome.ts';

const PATH = '/devtools/browser/0a1b2c3d-4e5f-6789-abcd-ef0123456789';

describe('parseDevToolsActivePort', () => {
  it('parses a port and a browser path', () => {
    expect(parseDevToolsActivePort(`53412\n${PATH}`)).toEqual({ port: 53412, path: PATH });
    expect(parseDevToolsActivePort(`53412\n${PATH}\n`)).toEqual({ port: 53412, path: PATH });
  });

  it('accepts CRLF line endings', () => {
    expect(parseDevToolsActivePort(`9222\r\n${PATH}\r\n`)).toEqual({ port: 9222, path: PATH });
  });

  it('rejects port 0', () => {
    expect(parseDevToolsActivePort(`0\n${PATH}`)).toBeNull();
  });

  it('rejects a missing second line', () => {
    expect(parseDevToolsActivePort('53412')).toBeNull();
    expect(parseDevToolsActivePort('53412\n')).toBeNull();
    expect(parseDevToolsActivePort('')).toBeNull();
  });

  it('rejects a non-numeric port', () => {
    expect(parseDevToolsActivePort(`abc\n${PATH}`)).toBeNull();
    expect(parseDevToolsActivePort(`12a4\n${PATH}`)).toBeNull();
  });
});

describe('chromeArgs', () => {
  it('runs headless with a free debugging port and the given profile directory', () => {
    const dir = '/tmp/scenebeat-capture-xyz';
    const args = chromeArgs(dir);
    expect(args).toContain('--headless=new');
    expect(args).toContain('--remote-debugging-port=0');
    expect(args).toContain(`--user-data-dir=${dir}`);
  });
});

describe('findChrome', () => {
  const existing = (paths: readonly string[]) => (p: string) => paths.includes(p);

  it('prefers CHROME_PATH when it exists', () => {
    const custom = '/opt/chrome/chrome';
    expect(findChrome({ CHROME_PATH: custom }, existing([custom, ...CHROME_CANDIDATES]))).toBe(custom);
  });

  it('falls back to the candidates in order', () => {
    const [, second, third] = CHROME_CANDIDATES as [string, string, string];
    expect(findChrome({ CHROME_PATH: '/missing/chrome' }, existing([third, second]))).toBe(second);
    expect(findChrome({}, existing([third]))).toBe(third);
    expect(findChrome({}, existing([...CHROME_CANDIDATES]))).toBe(CHROME_CANDIDATES[0]);
  });

  it('returns null when nothing exists', () => {
    expect(findChrome({ CHROME_PATH: '/missing/chrome' }, () => false)).toBeNull();
    expect(findChrome({}, () => false)).toBeNull();
  });
});
