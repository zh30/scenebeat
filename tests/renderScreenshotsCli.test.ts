/**
 * Render_Script CLI (scripts/render-screenshots.ts): a missing Production_Build stops the
 * script before any Chrome lookup and leaves public/screenshots/ untouched.
 *
 * **Validates: Requirements 5.2, 8.8**
 *
 * Feature: scenebeat-help-guide. The --set option is parsed before the build check.
 * **Validates: Requirements 10.1, 10.8**
 */
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Guards: this test must never reach a real Chrome. Chrome lookup and launch are replaced
// by spies, so even a regression in the build check cannot spawn a browser.
const findChrome = vi.fn((): string | null => null);
const launchChrome = vi.fn(async (): Promise<never> => {
  throw new Error('launchChrome must not be called');
});
vi.mock('../scripts/chromePath.ts', () => ({ findChrome }));
vi.mock('../scripts/screenshots/chrome.ts', () => ({ launchChrome }));

const { main, parseSet, SET_USAGE } = await import('../scripts/render-screenshots.ts');

describe('render-screenshots CLI without a build', () => {
  let root: string;
  let errors: string[];

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'scenebeat-render-'));
    errors = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.join(' '));
    });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    findChrome.mockClear();
    launchChrome.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it('returns 1, names pnpm build, skips Chrome, and leaves public/screenshots/ untouched', async () => {
    const shots = join(root, 'public', 'screenshots');
    mkdirSync(shots, { recursive: true });
    const sentinel = join(shots, 'sentinel.txt');
    writeFileSync(sentinel, 'keep me');

    const code = await main([], { root, env: { CHROME_PATH: join(root, 'no-such-chrome') } });

    expect(code).toBe(1);
    expect(errors.join('\n')).toContain('pnpm build');
    expect(findChrome).not.toHaveBeenCalled();
    expect(launchChrome).not.toHaveBeenCalled();
    expect(readdirSync(shots)).toEqual(['sentinel.txt']);
    expect(readFileSync(sentinel, 'utf8')).toBe('keep me');
    expect(readdirSync(root).sort()).toEqual(['public']);
  });
});

describe('render-screenshots --set option', () => {
  it.each([
    [[], 'all'],
    [['--set', 'showcase'], 'showcase'],
    [['--set', 'guide'], 'guide'],
    [['--set=guide'], 'guide'],
    [['--set=showcase'], 'showcase'],
    [['--set', 'banana'], null],
    [['--set=banana'], null],
    [['--set'], null],
  ] as const)('parseSet(%j) is %j', (argv, expected) => {
    expect(parseSet(argv)).toBe(expected);
  });

  it('main rejects --set banana with the usage message before the dist check', async () => {
    const root = mkdtempSync(join(tmpdir(), 'scenebeat-render-set-'));
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.join(' '));
    });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    findChrome.mockClear();
    launchChrome.mockClear();
    try {
      const code = await main(['--set', 'banana'], { root, env: { CHROME_PATH: join(root, 'no-such-chrome') } });
      expect(code).toBe(1);
      expect(SET_USAGE).toBe('Unknown --set value. Use --set showcase or --set guide.');
      expect(errors).toEqual([SET_USAGE]);
      expect(errors.join('\n')).not.toContain('dist/index.html');
      expect(errors.join('\n')).not.toContain('pnpm build');
      expect(findChrome).not.toHaveBeenCalled();
      expect(launchChrome).not.toHaveBeenCalled();
      expect(readdirSync(root)).toEqual([]);
    } finally {
      vi.restoreAllMocks();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
