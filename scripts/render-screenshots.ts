/**
 * Render_Script: `pnpm render:screenshots` (run by hand after `pnpm build`).
 *
 * Serves dist/ on 127.0.0.1 (sw.js blocked), drives headless Chrome over the Chrome
 * DevTools Protocol with Node built-ins only, captures the real Production_Build in the
 * App_States of the Showcase_Definition (src/pwa/showcase.ts), composes each capture
 * into its Showcase_Template (scripts/screenshots/*.html), checks every result, and
 * replaces public/screenshots/ in one step. Set CHROME_PATH if Chrome is not in the
 * default location for your OS. Any failure prints one line and exits 1 without
 * touching public/screenshots/.
 *
 * Options: `--out-dir=<path>` writes the set to another directory (a dry run).
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FORM_FACTOR_SIZE,
  captureViewport,
  SHOWCASE,
  SHOWCASE_FORMAT,
  showcaseFileName,
  showcaseScreenshots,
  type AppState,
  type FormFactor,
  type ShowcaseEntry,
} from '../src/pwa/showcase.ts';
import { findChrome } from './chromePath.ts';
import { readImageSize } from './imageSize.ts';
import { checkScreenshots, filePathOf, formatScreenshotProblem } from './screenshotRules.ts';
import {
  CAPTURE_SELECTOR,
  CLEAN_CHECK_SOURCE,
  SETTLE_WAIT_MS,
  STABLE_ATTEMPTS,
  STABLE_GAP_MS,
  TEXT_MEASURE_SOURCE,
  planCapture,
  type CleanExpectation,
  type Step,
} from './screenshots/appStates.ts';
import { connectCdp, type CdpClient } from './screenshots/cdp.ts';
import { launchChrome, type ChromeProcess } from './screenshots/chrome.ts';
import {
  buildShowcaseHtml,
  checkComposition,
  checkTextFit,
  type CaptureSize,
  type CompositionProblem,
  type TextMeasure,
} from './screenshots/composition.ts';
import { layoutFor } from './screenshots/layouts.ts';
import { createPage, type CapturePage, type Rect } from './screenshots/page.ts';
import { startCaptureServer, type CaptureServer } from './screenshots/server.ts';
import { nodeFsOps, replaceDirectory } from './screenshots/writeSet.ts';

export interface RenderOptions {
  /** Repository root; defaults to the parent of scripts/. Tests pass a temp directory. */
  root?: string;
  env?: { CHROME_PATH?: string };
  /** Output directory (absolute, or relative to `root`); defaults to public/screenshots. */
  outDir?: string;
}

/** Final composition quality when SHOWCASE_FORMAT is 'jpeg'. */
export const JPEG_QUALITY = 85;
/** Nominal 16:9 Stage_Frame of the Wide_Layout at 1280x800, in CSS px. */
export const NOMINAL_STAGE = { width: 428, height: 241 } as const;
const BROWSER_CLOSE_WAIT_MS = 2_000;
const REVEAL_MAX_WHEELS = 20;
const REVEAL_WHEEL_GAP_MS = 150;
const INSTALL_VIOLATION = '(.sb-install)';
const INSTALL_DISMISS = '.sb-install__dismiss';
const JPEG_HINT = "Set SHOWCASE_FORMAT to 'jpeg' in src/pwa/showcase.ts and run again.";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** A failure already phrased for the one-line report. */
class RenderFailure extends Error {}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function oneLine(text: string): string {
  return text.replace(/\s*\r?\n\s*/g, ' | ');
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && Buffer.compare(a, b) === 0;
}

function parseOutDir(argv: readonly string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--out-dir=')) return arg.slice('--out-dir='.length);
    if (arg === '--out-dir' && argv[i + 1] !== undefined) return argv[i + 1];
  }
  return undefined;
}

/** Device-pixel size the static check assumes for a capture target. */
function nominalCapture(state: AppState, form: FormFactor): CaptureSize {
  const viewport = captureViewport(state, form);
  if (state.capture === 'stage') {
    return { width: NOMINAL_STAGE.width * viewport.dpr, height: NOMINAL_STAGE.height * viewport.dpr, dpr: viewport.dpr };
  }
  return { width: viewport.width * viewport.dpr, height: viewport.height * viewport.dpr, dpr: viewport.dpr };
}

function formatComposition(problems: readonly CompositionProblem[]): string {
  return problems.map((p) => `[${p.rule}] ${p.subject}: ${p.message}`).join('; ');
}

interface Capture {
  size: CaptureSize;
  png: Uint8Array;
}

/** Runs one App_State's plan and returns its settled capture. */
async function captureState(page: CapturePage, origin: string, state: AppState, form: FormFactor): Promise<Capture> {
  try {
    return await captureStateOnce(page, origin, state, form);
  } catch (error) {
    // A late install prompt behind the inert App_Frame (Presenter_Mode) cannot be
    // dismissed in place; run the App_State once more from a fresh load.
    if (!(error instanceof RenderFailure) || !error.message.includes(INSTALL_VIOLATION)) throw error;
    return captureStateOnce(page, origin, state, form);
  }
}

async function captureStateOnce(page: CapturePage, origin: string, state: AppState, form: FormFactor): Promise<Capture> {
  const steps = planCapture(state, form);
  let lastPointerStep: Step | null = null;

  const exists = (selector: string): Promise<boolean> =>
    page.evaluate<boolean>(`document.querySelector(${JSON.stringify(selector)}) !== null`);

  const pointerAgain = async (): Promise<void> => {
    if (lastPointerStep !== null) await run(lastPointerStep);
    if (!(state.present === true)) await page.evaluate('void (document.activeElement && document.activeElement.blur && document.activeElement.blur())');
  };

  const cleanCheck = (expect: CleanExpectation): Promise<string[]> =>
    page.evaluate<string[]>(`(function (expect) {${CLEAN_CHECK_SOURCE}})(${JSON.stringify(expect)})`);

  const reveal = async (selector: string, label: string): Promise<void> => {
    await page.waitFor(selector, label);
    for (let i = 0; i <= REVEAL_MAX_WHEELS; i++) {
      const info = await page.evaluate<{ delta: number; region: string | null } | null>(`(function (sel) {
        var el = document.querySelector(sel);
        if (el === null) return null;
        var region = el.closest('[data-scroll-region]');
        if (region === null) return { delta: 0, region: null };
        var r = el.getBoundingClientRect();
        var g = region.getBoundingClientRect();
        var delta = 0;
        if (r.top < g.top) delta = r.top - g.top - 8;
        else if (r.bottom > g.bottom) delta = r.bottom - g.bottom + 8;
        var name = region.matches('.sb-list__rows') ? '.sb-list__rows[data-scroll-region]'
          : region.getAttribute('data-panel') ? '[data-panel="' + region.getAttribute('data-panel') + '"]' : null;
        return { delta: delta, region: name };
      })(${JSON.stringify(selector)})`);
      if (info === null) throw new RenderFailure(`${label} not found (${selector})`);
      if (info.delta === 0) return;
      if (info.region === null || i === REVEAL_MAX_WHEELS) {
        throw new RenderFailure(`${label} could not be scrolled into view (${selector})`);
      }
      await page.wheel(info.region, Math.round(info.delta));
      await sleep(REVEAL_WHEEL_GAP_MS);
    }
  };

  const clipFor = async (): Promise<Rect> => {
    if (state.capture === 'frame') {
      const v = captureViewport(state, form);
      return { x: 0, y: 0, width: v.width, height: v.height };
    }
    const selector = CAPTURE_SELECTOR[state.capture];
    const box = await page.rect(selector);
    if (box === null) {
      const label = state.capture === 'stage' ? 'Stage_Frame' : 'Presentation_Surface';
      throw new RenderFailure(`${label} not found (${selector})`);
    }
    return box;
  };

  const stableCapture = async (): Promise<Capture> => {
    const clip = await clipFor();
    let previous = await page.capture(clip, 'png');
    for (let attempt = 0; attempt < STABLE_ATTEMPTS; attempt++) {
      await sleep(STABLE_GAP_MS);
      const next = await page.capture(clip, 'png');
      if (sameBytes(previous, next)) {
        const info = readImageSize(next);
        if (info.format !== 'image/png') throw new RenderFailure('Chrome returned a capture that is not a PNG');
        return { png: next, size: { width: info.width, height: info.height, dpr: captureViewport(state, form).dpr } };
      }
      previous = next;
    }
    throw new RenderFailure(
      `the stage did not settle (${STABLE_ATTEMPTS} capture pairs ${STABLE_GAP_MS} ms apart differed)`,
    );
  };

  async function run(step: Step): Promise<Capture | null> {
    switch (step.kind) {
      case 'viewport':
        await page.setViewport(captureViewport(state, step.form));
        return null;
      case 'reset-and-open':
        // Leave the app first, so its save-on-hide cannot refill the cleared storage.
        await page.navigate('about:blank');
        await page.clearLocalStorage(origin);
        await page.navigate(`${origin}/?action=sample`);
        return null;
      case 'wait-for':
        await page.waitFor(step.selector, step.label);
        return null;
      case 'click':
        if (step.skipIf !== undefined && (await exists(step.skipIf))) return null;
        if (step.optional === true && (await page.rect(step.selector)) === null) return null;
        // Chrome may offer the install prompt at any time after load; dismiss it the way a
        // user would before the next interaction (the App_Frame is inert once presenting).
        if (step.selector !== INSTALL_DISMISS && (await page.rect(INSTALL_DISMISS)) !== null) {
          await page.click(INSTALL_DISMISS, 'Dismiss install button');
        }
        await page.click(step.selector, step.label);
        lastPointerStep = { kind: 'hover', selector: step.selector, label: step.label };
        return null;
      case 'reveal':
        await reveal(step.selector, step.label);
        return null;
      case 'hover':
        await page.hover(step.selector, step.label);
        lastPointerStep = step;
        return null;
      case 'park':
        await page.hover('.sb-brand', 'Brand mark (.sb-brand)');
        lastPointerStep = step;
        return null;
      case 'blur':
        await page.evaluate('void (document.activeElement && document.activeElement.blur && document.activeElement.blur())');
        return null;
      case 'settle':
        await sleep(SETTLE_WAIT_MS);
        return null;
      case 'clean-check': {
        let violations = await cleanCheck(step.expect);
        if (violations.some((v) => v.includes(INSTALL_VIOLATION)) && (await page.rect(INSTALL_DISMISS)) !== null) {
          // One retry for an install button that appeared after the first dismissal.
          await page.click(INSTALL_DISMISS, 'Dismiss install button');
          await pointerAgain();
          await sleep(SETTLE_WAIT_MS);
          violations = await cleanCheck(step.expect);
        }
        if (violations.length > 0) throw new RenderFailure(`not ready to capture: ${violations.join('; ')}`);
        return null;
      }
      case 'capture':
        return stableCapture();
    }
  }

  for (const step of steps) {
    const result = await run(step);
    if (result !== null) return result;
  }
  throw new RenderFailure('capture plan has no capture step');
}

/** Composes one entry and returns the final image bytes. */
async function composeEntry(
  page: CapturePage,
  root: string,
  entry: ShowcaseEntry,
  captures: readonly Capture[],
): Promise<Uint8Array> {
  const layout = layoutFor(entry);
  const problems = checkComposition(layout, captures.map((c) => c.size));
  if (problems.length > 0) throw new RenderFailure(`composition: ${formatComposition(problems)}`);

  const template = await readFile(join(root, 'scripts', 'screenshots', entry.template), 'utf8');
  const html = buildShowcaseHtml(template, { entry, layout, captures });
  const size = FORM_FACTOR_SIZE[entry.formFactor];

  await page.navigate('about:blank');
  await page.setViewport({ width: size.width, height: size.height, dpr: 1, mobile: false });
  await page.setContent(html);
  await page.evaluate(
    'Promise.all([document.fonts.ready].concat(Array.from(document.images).map(function (img) { return img.decode(); }))).then(function () { return true; })',
  );

  const measures = await page.evaluate<TextMeasure[]>(`(function () {${TEXT_MEASURE_SOURCE}})()`);
  const fit = checkTextFit(entry.formFactor, measures);
  if (fit.length > 0) throw new RenderFailure(`text does not fit: ${fit.join('; ')}`);

  const bytes = await page.capture(
    { x: 0, y: 0, width: size.width, height: size.height },
    SHOWCASE_FORMAT,
    SHOWCASE_FORMAT === 'jpeg' ? JPEG_QUALITY : undefined,
  );
  const info = readImageSize(bytes);
  const expectedType = SHOWCASE_FORMAT === 'jpeg' ? 'image/jpeg' : 'image/png';
  if (info.format !== expectedType || info.width !== size.width || info.height !== size.height) {
    const actual = info.format === 'unknown' ? 'unknown format' : `${info.format} ${info.width}x${info.height}`;
    throw new RenderFailure(`output is ${actual}, expected ${expectedType} ${size.width}x${size.height}`);
  }
  return bytes;
}

export async function main(argv: string[], options: RenderOptions = {}): Promise<number> {
  const root = resolve(options.root ?? DEFAULT_ROOT);
  const env = options.env ?? process.env;
  const outOption = options.outDir ?? parseOutDir(argv);
  const outDir = outOption === undefined ? join(root, 'public', 'screenshots') : resolve(root, outOption);
  const outLabel = (file: string): string => {
    const rel = relative(root, join(outDir, file));
    return (rel.startsWith('..') || isAbsolute(rel) ? join(outDir, file) : rel).split('\\').join('/');
  };

  // 1. The build must exist (criterion 5.2), before any Chrome lookup.
  const dist = join(root, 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('dist/index.html not found. Run `pnpm build` first.');
    return 1;
  }

  // 2. Chrome (criterion 5.4).
  const executable = findChrome(env, existsSync);
  if (executable === null) {
    console.error('Chrome not found. Set CHROME_PATH to the Chrome executable.');
    return 1;
  }

  // 3. Static layout rules with nominal capture sizes.
  for (const entry of SHOWCASE) {
    const nominal = entry.captures.map((state) => nominalCapture(state, entry.formFactor));
    const problems = checkComposition(layoutFor(entry), nominal);
    if (problems.length > 0) {
      console.error(`${entry.id} ${showcaseFileName(entry)}: layout: ${formatComposition(problems)}`);
      return 1;
    }
  }

  // Parent of the staging and swap directories: the repository root for the default
  // output (keeps leftovers out of public/), else the output's parent directory.
  const swapParent = outOption === undefined ? root : dirname(outDir);
  const staging = join(swapParent, `.screenshots-staging-${process.pid}`);
  const old = join(swapParent, `.screenshots-old-${process.pid}`);

  let server: CaptureServer | null = null;
  let chrome: ChromeProcess | null = null;
  let cdp: CdpClient | null = null;
  let cleaning: Promise<void> | null = null;

  const cleanup = (): Promise<void> => {
    cleaning ??= (async () => {
      if (cdp !== null) {
        const client = cdp;
        await Promise.race([client.send('Browser.close').catch(() => undefined), sleep(BROWSER_CLOSE_WAIT_MS)]);
        client.close();
      }
      if (chrome !== null) await chrome.close().catch(() => undefined);
      if (server !== null) await server.close().catch(() => undefined);
      await nodeFsOps.rm(staging).catch(() => undefined);
      await nodeFsOps.rm(old).catch(() => undefined);
    })();
    return cleaning;
  };

  const onSignal = (signal: NodeJS.Signals): void => {
    const code = signal === 'SIGINT' ? 130 : 143;
    console.error(`Interrupted (${signal}); cleaning up.`);
    void cleanup().finally(() => process.exit(code));
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  let context = 'setup';
  const started = Date.now();
  try {
    // 4. Capture_Server, Chrome, and one flat CDP page session.
    server = await startCaptureServer(dist, { blocked: ['sw.js'] });
    chrome = await launchChrome(executable);
    cdp = await connectCdp(chrome.browserUrl);
    const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
    const page = createPage(cdp, sessionId);
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    // 5. App_Captures for every entry.
    const captured = new Map<ShowcaseEntry['id'], Capture[]>();
    for (const entry of SHOWCASE) {
      context = `${entry.id} ${showcaseFileName(entry)}`;
      const t0 = Date.now();
      const list: Capture[] = [];
      for (const state of entry.captures) list.push(await captureState(page, server.origin, state, entry.formFactor));
      captured.set(entry.id, list);
      console.log(`captured ${context} (${list.length} capture${list.length === 1 ? '' : 's'}, ${Date.now() - t0} ms)`);
    }

    // 6. Compositions.
    const staged = new Map<string, Uint8Array>();
    for (const entry of SHOWCASE) {
      context = `${entry.id} ${showcaseFileName(entry)}`;
      const bytes = await composeEntry(page, root, entry, captured.get(entry.id) ?? []);
      staged.set(showcaseFileName(entry), bytes);
    }
    context = 'screenshot check';

    // 7. Screenshot_Rules on the staged set (criterion 5.12).
    const manifestEntries = showcaseScreenshots();
    const byPath = new Map<string, Uint8Array>();
    for (const e of manifestEntries) {
      const file = e.src.slice(e.src.lastIndexOf('/') + 1);
      const bytes = staged.get(file);
      if (bytes !== undefined) byPath.set(filePathOf(e.src), bytes);
    }
    const problems = checkScreenshots(manifestEntries, byPath);
    if (problems.length > 0) {
      const onlySize = problems.every((p) => p.rule === 'file-size');
      const hint = onlySize && SHOWCASE_FORMAT === 'png' ? ` ${JPEG_HINT}` : '';
      console.error(`Screenshot check failed: ${problems.map(formatScreenshotProblem).join('; ')}${hint}`);
      return 1;
    }

    // 8. Swap the set in.
    context = `writing ${outLabel('')}`;
    await nodeFsOps.mkdir(dirname(outDir));
    await replaceDirectory(outDir, staged, { staging, old }, nodeFsOps);

    for (const entry of SHOWCASE) {
      const file = showcaseFileName(entry);
      const bytes = staged.get(file) as Uint8Array;
      const size = FORM_FACTOR_SIZE[entry.formFactor];
      console.log(`${outLabel(file)} ${size.width}x${size.height} ${Math.round(bytes.length / 1024)} KB`);
    }
    console.log(`Rendered ${staged.size} screenshots in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    return 0;
  } catch (error) {
    const prefix = context === 'setup' ? '' : `${context}: `;
    const text = error instanceof RenderFailure ? error.message : messageOf(error);
    console.error(oneLine(`${prefix}${text}`));
    return 1;
  } finally {
    await cleanup();
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = await main(process.argv.slice(2));
