// Unit tests for the Capture_Server's pure parts: path resolution and request handling.
// No real port, file system, or browser (Requirement 8.8).
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  handleRequest,
  resolveRequestPath,
  type FileAccess,
} from '../scripts/screenshots/server.ts';

const ROOT = resolve('/project/dist');
const BLOCKED: ReadonlySet<string> = new Set(['sw.js']);

describe('resolveRequestPath', () => {
  it('resolves a file inside dist/', () => {
    expect(resolveRequestPath(ROOT, '/assets/index-abc.js')).toEqual({
      kind: 'file',
      path: join(ROOT, 'assets', 'index-abc.js'),
    });
  });

  it('resolves / to index.html', () => {
    expect(resolveRequestPath(ROOT, '/')).toEqual({ kind: 'file', path: join(ROOT, 'index.html') });
  });

  it.each([
    ['../ traversal', '/../secret'],
    ['encoded traversal', '/assets/%2e%2e/%2e%2e/secret'],
    ['encoded absolute path', '/%2Fetc%2Fpasswd'],
    ['drive letter', '/C:/Windows/win.ini'],
    ['encoded backslash', '/a%5cb'],
    ['encoded NUL', '/a%00b'],
    ['malformed percent encoding', '/%E0%A4%A'],
  ])('rejects %s (%s)', (_label, target) => {
    expect(resolveRequestPath(ROOT, target)).toEqual({ kind: 'not-found' });
  });
});

interface FakeEntry {
  kind: 'file' | 'dir' | 'unreadable';
  body?: Uint8Array;
}

function fakeAccess(entries: Record<string, FakeEntry>): FileAccess {
  const byPath = new Map(Object.entries(entries).map(([name, entry]) => [join(ROOT, name), entry]));
  return {
    async isFile(path) {
      const entry = byPath.get(path);
      return entry !== undefined && entry.kind !== 'dir';
    },
    async read(path) {
      const entry = byPath.get(path);
      if (entry === undefined || entry.kind !== 'file' || entry.body === undefined) {
        throw new Error(`EACCES: ${path}`);
      }
      return entry.body;
    },
  };
}

const bytes = (text: string) => new TextEncoder().encode(text);

const access = fakeAccess({
  'index.html': { kind: 'file', body: bytes('<!doctype html>') },
  'assets/index-abc.js': { kind: 'file', body: bytes('console.log(1)') },
  'manifest.webmanifest': { kind: 'file', body: bytes('{}') },
  'icons/icon-192.png': { kind: 'file', body: bytes('PNG') },
  'sw.js': { kind: 'file', body: bytes('self') },
  assets: { kind: 'dir' },
  'broken.js': { kind: 'unreadable' },
});

describe('handleRequest', () => {
  it.each([
    ['/', 'text/html; charset=utf-8', '<!doctype html>'],
    ['/assets/index-abc.js', 'text/javascript', 'console.log(1)'],
    ['/manifest.webmanifest', 'application/manifest+json', '{}'],
    ['/icons/icon-192.png', 'image/png', 'PNG'],
  ])('serves %s with status 200 and %s', async (target, contentType, body) => {
    const response = await handleRequest(ROOT, 'GET', target, access, BLOCKED);
    expect(response.status).toBe(200);
    expect(response.contentType).toBe(contentType);
    expect(response.body).toEqual(bytes(body));
  });

  it.each([
    ['a blocked sw.js', 'GET', '/sw.js'],
    ['a directory', 'GET', '/assets'],
    ['a POST request', 'POST', '/index.html'],
    ['a read error', 'GET', '/broken.js'],
  ])('returns 404 for %s', async (_label, method, target) => {
    const response = await handleRequest(ROOT, method, target, access, BLOCKED);
    expect(response.status).toBe(404);
    expect(response.body).toBeNull();
  });
});
