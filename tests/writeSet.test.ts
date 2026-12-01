// Unit tests for scripts/screenshots/writeSet.ts: atomic replacement of the screenshot set.
// Validates Requirements 1.6 (stale placeholders are gone) and 5.12 (a failed run leaves
// the previous set untouched).
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeFsOps, replaceDirectory, type FsOps } from '../scripts/screenshots/writeSet.ts';

let root: string;
let target: string;
let dirs: { staging: string; old: string };

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

const newSet = new Map<string, Uint8Array>([
  ['wide-1-edit.png', bytes('wide one')],
  ['narrow-1-edit.png', bytes('narrow one')],
]);

async function snapshot(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const name of (await readdir(dir)).sort()) {
    out[name] = (await readFile(join(dir, name))).toString('base64');
  }
  return out;
}

async function seedPlaceholders(): Promise<void> {
  await mkdir(target);
  await writeFile(join(target, 'wide.png'), bytes('old wide'));
  await writeFile(join(target, 'narrow.png'), bytes('old narrow'));
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'scenebeat-writeset-'));
  target = join(root, 'screenshots');
  dirs = { staging: join(root, 'screenshots.staging'), old: join(root, 'screenshots.old') };
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('replaceDirectory', () => {
  it('replaces wide.png and narrow.png with the new set', async () => {
    await seedPlaceholders();

    await replaceDirectory(target, newSet, dirs, nodeFsOps);

    expect((await readdir(target)).sort()).toEqual(['narrow-1-edit.png', 'wide-1-edit.png']);
    expect(await readFile(join(target, 'wide-1-edit.png'))).toEqual(Buffer.from('wide one'));
    expect(await nodeFsOps.exists(dirs.old)).toBe(false);
    expect(await nodeFsOps.exists(dirs.staging)).toBe(false);
  });

  it('leaves the target byte-identical and no old directory when writeFile fails', async () => {
    await seedPlaceholders();
    const before = await snapshot(target);
    const failing: FsOps = {
      ...nodeFsOps,
      async writeFile() {
        throw new Error('disk full');
      },
    };

    await expect(replaceDirectory(target, newSet, dirs, failing)).rejects.toThrow('disk full');

    expect(await snapshot(target)).toEqual(before);
    expect(await nodeFsOps.exists(dirs.old)).toBe(false);
  });

  it('restores the target when the second rename fails', async () => {
    await seedPlaceholders();
    const before = await snapshot(target);
    let renames = 0;
    const failing: FsOps = {
      ...nodeFsOps,
      async rename(from, to) {
        renames += 1;
        if (renames === 2) throw new Error('rename failed');
        await nodeFsOps.rename(from, to);
      },
    };

    await expect(replaceDirectory(target, newSet, dirs, failing)).rejects.toThrow(
      'rename failed',
    );

    expect(await snapshot(target)).toEqual(before);
    expect(await nodeFsOps.exists(dirs.old)).toBe(false);
  });

  it('creates a missing target', async () => {
    await replaceDirectory(target, newSet, dirs, nodeFsOps);

    expect(await snapshot(target)).toEqual({
      'narrow-1-edit.png': Buffer.from('narrow one').toString('base64'),
      'wide-1-edit.png': Buffer.from('wide one').toString('base64'),
    });
  });
});
