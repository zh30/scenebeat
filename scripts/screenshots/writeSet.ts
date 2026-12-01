// Atomic replacement of the Showcase_Screenshot set in `public/screenshots/`.
// The new files are written to a staging directory, then swapped in by `rename`, so a
// failed run leaves the previous set untouched (criterion 5.12) and a successful run
// drops every stale file, such as the old placeholders (criterion 1.6).
// `replaceDirectories` swaps several directories (the Showcase_Set and the
// Guide_Image_Set) all or nothing (help-guide criterion 10.6).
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

/** One directory to replace: its new files and its staging and old directories. */
export interface DirectoryJob {
  target: string;
  files: ReadonlyMap<string, Uint8Array>;
  staging: string;
  old: string;
}

/**
 * Writes every job's staging directory, then swaps the jobs in order (rename target →
 * old when the target exists, rename staging → target). If a swap fails, every job
 * already swapped is moved back (target → staging, old → target) and the failing job's
 * old directory is restored; then the error is rethrown. On any failure every target
 * holds exactly its previous files; on success each holds exactly its job's `files`,
 * and every old directory is removed (failures to remove are ignored).
 */
export async function replaceDirectories(
  jobs: readonly DirectoryJob[],
  fs: FsOps,
): Promise<void> {
  // Leftovers of an earlier crashed run would otherwise end up in the new sets.
  for (const job of jobs) {
    await fs.rm(job.staging);
    await fs.rm(job.old);
  }

  // Nothing touches a target until every staging directory is complete.
  for (const job of jobs) {
    await fs.mkdir(job.staging);
    for (const [name, data] of job.files) {
      await fs.writeFile(join(job.staging, name), data);
    }
  }

  // Jobs fully swapped so far, with whether each had a previous target.
  const swapped: { job: DirectoryJob; hadTarget: boolean }[] = [];
  for (const job of jobs) {
    const hadTarget = await fs.exists(job.target);
    let movedOld = false;
    try {
      if (hadTarget) {
        await fs.rename(job.target, job.old);
        movedOld = true;
      }
      await fs.rename(job.staging, job.target);
    } catch (error) {
      if (movedOld) {
        await fs.rename(job.old, job.target);
      }
      // Undo the earlier swaps, last first.
      for (const done of swapped.reverse()) {
        await fs.rename(done.job.target, done.job.staging);
        if (done.hadTarget) {
          await fs.rename(done.job.old, done.job.target);
        }
      }
      throw error;
    }
    swapped.push({ job, hadTarget });
  }

  for (const { job, hadTarget } of swapped) {
    if (!hadTarget) continue;
    // The new sets are in place; a failure to delete an old set must not report the
    // run as failed. The directories sit outside public/ and are git-ignored.
    try {
      await fs.rm(job.old);
    } catch {
      // ignore
    }
  }
}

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
  await replaceDirectories([{ target, files, ...dirs }], fs);
}
