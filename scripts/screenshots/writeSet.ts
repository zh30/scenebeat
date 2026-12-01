// Atomic replacement of the Showcase_Screenshot set in `public/screenshots/`.
// The new files are written to a staging directory, then swapped in by `rename`, so a
// failed run leaves the previous set untouched (criterion 5.12) and a successful run
// drops every stale file, such as the old placeholders (criterion 1.6).
// File system effects arrive through `FsOps`; `nodeFsOps` is the real implementation.
import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface FsOps {
  mkdir(path: string): Promise<void>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  /** Recursive and forced: removing a missing path succeeds. */
  rm(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}

/** The real `FsOps`, built on node:fs/promises. */
export const nodeFsOps: FsOps = {
  async mkdir(path) {
    await mkdir(path, { recursive: true });
  },
  async writeFile(path, data) {
    await writeFile(path, data);
  },
  async rename(from, to) {
    await rename(from, to);
  },
  async rm(path) {
    await rm(path, { recursive: true, force: true });
  },
  async exists(path) {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  },
};

/**
 * Writes `files` (file name → bytes) into `staging`, then: rename target → old (when
 * target exists), rename staging → target, rm old. If the second rename fails, rename
 * old → target and rethrow. On any failure the target directory holds exactly its
 * previous files; on success it holds exactly `files`.
 */
export async function replaceDirectory(
  target: string,
  files: ReadonlyMap<string, Uint8Array>,
  dirs: { staging: string; old: string },
  fs: FsOps,
): Promise<void> {
  const { staging, old } = dirs;

  // Leftovers of an earlier crashed run would otherwise end up in the new set.
  await fs.rm(staging);
  await fs.rm(old);

  await fs.mkdir(staging);
  for (const [name, data] of files) {
    await fs.writeFile(join(staging, name), data);
  }

  const hadTarget = await fs.exists(target);
  if (hadTarget) {
    await fs.rename(target, old);
  }

  try {
    await fs.rename(staging, target);
  } catch (error) {
    if (hadTarget) {
      await fs.rename(old, target);
    }
    throw error;
  }

  if (hadTarget) {
    // The new set is in place; a failure to delete the old set must not report the
    // run as failed. The directory sits outside public/ and is git-ignored.
    try {
      await fs.rm(old);
    } catch {
      // ignore
    }
  }
}
