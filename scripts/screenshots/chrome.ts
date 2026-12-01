// Headless Chrome launcher for the Render_Script.
// parseDevToolsActivePort and chromeArgs are pure; launchChrome owns the child process
// and the Capture_Profile (a fresh temporary user data directory, deleted on close).
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const POLL_INTERVAL_MS = 50;
const LAUNCH_TIMEOUT_MS = 15_000;
const EXIT_TIMEOUT_MS = 5_000;
const STDERR_LINES = 20;

/** First line: port (1..65535); second line: '/devtools/browser/<id>'. Null on anything else. */
export function parseDevToolsActivePort(text: string): { port: number; path: string } | null {
  const lines = text.split(/\r?\n/);
  // Allow trailing empty lines only.
  while (lines.length > 2 && lines[lines.length - 1] === '') lines.pop();
  if (lines.length !== 2) return null;
  const [portLine, path] = lines as [string, string];
  if (!/^\d{1,5}$/.test(portLine)) return null;
  const port = Number(portLine);
  if (port < 1 || port > 65535) return null;
  if (!/^\/devtools\/browser\/[^\s/]+$/.test(path)) return null;
  return { port, path };
}

/** Fixed flags plus the profile directory; first page about:blank. */
export function chromeArgs(profileDir: string): string[] {
  return [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    '--hide-scrollbars',
    '--mute-audio',
    '--force-color-profile=srgb',
    'about:blank',
  ];
}

export interface ChromeProcess {
  browserUrl: string;
  profileDir: string;
  close(): Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function waitForExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.off('exit', onExit);
      resolve(false);
    }, timeoutMs);
    const onExit = () => {
      clearTimeout(timer);
      resolve(true);
    };
    child.once('exit', onExit);
  });
}

async function removeProfile(profileDir: string): Promise<void> {
  await rm(profileDir, { recursive: true, force: true, maxRetries: 5 });
}

/** Creates the Capture_Profile (mkdtemp in os.tmpdir()), spawns Chrome, polls DevToolsActivePort every 50 ms for 15 s. */
export async function launchChrome(executable: string): Promise<ChromeProcess> {
  const profileDir = await mkdtemp(join(tmpdir(), 'scenebeat-capture-'));
  const stderrLines: string[] = [];
  let partial = '';
  let spawnError: Error | null = null;

  let child: ChildProcess;
  try {
    child = spawn(executable, chromeArgs(profileDir), { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (error) {
    await removeProfile(profileDir);
    throw error;
  }

  child.on('error', (error) => {
    spawnError = error;
  });
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => {
    const parts = (partial + chunk).split(/\r?\n/);
    partial = parts.pop() ?? '';
    for (const line of parts) {
      stderrLines.push(line);
      if (stderrLines.length > STDERR_LINES) stderrLines.shift();
    }
  });

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    const exited = await waitForExit(child, EXIT_TIMEOUT_MS);
    if (!exited) {
      child.kill('SIGKILL');
      await waitForExit(child, EXIT_TIMEOUT_MS);
    }
    await removeProfile(profileDir);
  };

  const fail = async (reason: string): Promise<never> => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    closed = true;
    await waitForExit(child, EXIT_TIMEOUT_MS);
    await removeProfile(profileDir);
    const tail = [...stderrLines, ...(partial ? [partial] : [])].slice(-STDERR_LINES);
    const details = tail.length > 0 ? `\nChrome stderr (last ${tail.length} lines):\n${tail.join('\n')}` : '';
    throw new Error(`${reason}${details}`);
  };

  const portFile = join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + LAUNCH_TIMEOUT_MS;
  for (;;) {
    if (spawnError) return fail(`Could not start Chrome at ${executable}: ${(spawnError as Error).message}`);
    if (child.exitCode !== null || child.signalCode !== null) {
      return fail(`Chrome exited before DevTools was ready (code ${child.exitCode ?? child.signalCode}).`);
    }
    try {
      const parsed = parseDevToolsActivePort(await readFile(portFile, 'utf8'));
      if (parsed) {
        return { browserUrl: `ws://127.0.0.1:${parsed.port}${parsed.path}`, profileDir, close };
      }
    } catch {
      // Not written yet.
    }
    if (Date.now() >= deadline) {
      return fail(`Chrome did not write DevToolsActivePort within ${LAUNCH_TIMEOUT_MS / 1000} s.`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}
