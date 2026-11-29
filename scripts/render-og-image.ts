/**
 * Renders scripts/og/og-image.html to public/og-image.png (1200x630) with
 * headless Chrome. Run with `pnpm render:og-image`. Set CHROME_PATH if Chrome
 * is not in the default location for your OS.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'scripts/og/og-image.html');
const output = resolve(root, 'public/og-image.png');

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter((p): p is string => Boolean(p));
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Chrome not found. Set CHROME_PATH to the Chrome executable.');
  return found;
}

const result = spawnSync(
  findChrome(),
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--window-size=${OG_WIDTH},${OG_HEIGHT}`,
    `--screenshot=${output}`,
    pathToFileURL(source).href,
  ],
  { stdio: 'inherit' },
);
if (result.status !== 0) process.exit(result.status ?? 1);

const png = readFileSync(output);
const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
if (width !== OG_WIDTH || height !== OG_HEIGHT) {
  console.error(`Expected ${OG_WIDTH}x${OG_HEIGHT}, got ${width}x${height}`);
  process.exit(1);
}
console.log(`public/og-image.png ${width}x${height} (${Math.round(png.length / 1024)} KB)`);
