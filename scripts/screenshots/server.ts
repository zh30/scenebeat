// Capture_Server: serves the Production_Build (`dist/`) to headless Chrome during
// `pnpm render:screenshots`. `resolveRequestPath` and `handleRequest` are pure (no file
// system, clock, network, or process access); file access arrives as a parameter.
// `startCaptureServer` is the I/O part (node:http, node:fs/promises).
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export type Resolution = { kind: 'file'; path: string } | { kind: 'not-found' };

const NOT_FOUND: Resolution = { kind: 'not-found' };

/**
 * Maps a raw request target to a file under `root` (absolute). Pure (node:path only).
 * Steps: drop '?…' and '#…'; percent-decode (failure → not-found); reject a path that
 * does not start with '/', starts with '//', or contains '\\', '\0', or ':'; reject any
 * '.' or '..' segment; '/' → 'index.html'; join; reject unless `relative(root, p)` is
 * non-empty, not absolute, and does not start with '..'.
 */
export function resolveRequestPath(root: string, target: string): Resolution {
  const end = target.search(/[?#]/);
  const raw = end === -1 ? target : target.slice(0, end);

  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return NOT_FOUND;
  }

  if (!decoded.startsWith('/') || decoded.startsWith('//')) return NOT_FOUND;
  if (decoded.includes('\\') || decoded.includes('\0') || decoded.includes(':')) return NOT_FOUND;

  const segments = decoded.slice(1).split('/');
  if (segments.some((segment) => segment === '.' || segment === '..')) return NOT_FOUND;

  const relativePath = decoded === '/' ? 'index.html' : decoded.slice(1);
  const path = join(root, relativePath);
  const inside = relative(root, path);
  if (inside === '' || isAbsolute(inside) || inside.startsWith('..')) return NOT_FOUND;

  return { kind: 'file', path };
}

export interface ServedFile {
  status: 200 | 404;
  contentType: string;
  body: Uint8Array | null;
}

export interface FileAccess {
  isFile(path: string): Promise<boolean>;
  read(path: string): Promise<Uint8Array>;
}

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
};

const DEFAULT_CONTENT_TYPE = 'application/octet-stream';

function contentTypeOf(path: string): string {
  return CONTENT_TYPES[extname(path).toLowerCase()] ?? DEFAULT_CONTENT_TYPE;
}

const NOT_FOUND_RESPONSE: ServedFile = {
  status: 404,
  contentType: 'text/plain',
  body: null,
};

/** GET and HEAD only (others 404); blocked names (e.g. 'sw.js') 404; content type by extension. */
export async function handleRequest(
  root: string,
  method: string,
  target: string,
  access: FileAccess,
  blocked: ReadonlySet<string>,
): Promise<ServedFile> {
  if (method !== 'GET' && method !== 'HEAD') return NOT_FOUND_RESPONSE;

  const resolution = resolveRequestPath(root, target);
  if (resolution.kind === 'not-found') return NOT_FOUND_RESPONSE;

  const name = relative(root, resolution.path).split(sep).join('/');
  if (blocked.has(name)) return NOT_FOUND_RESPONSE;

  try {
    if (!(await access.isFile(resolution.path))) return NOT_FOUND_RESPONSE;
    const body = await access.read(resolution.path);
    return {
      status: 200,
      contentType: contentTypeOf(resolution.path),
      body: method === 'HEAD' ? null : body,
    };
  } catch {
    return NOT_FOUND_RESPONSE;
  }
}

export interface CaptureServer {
  origin: string;
  close(): Promise<void>;
}

const FS_ACCESS: FileAccess = {
  async isFile(path) {
    return (await stat(path)).isFile();
  },
  read(path) {
    return readFile(path);
  },
};

/** Binds 127.0.0.1 on port 0; `Cache-Control: no-store`; close() also ends open connections. */
export async function startCaptureServer(
  root: string,
  options: { blocked: readonly string[] },
): Promise<CaptureServer> {
  const absoluteRoot = resolve(root);
  const blocked: ReadonlySet<string> = new Set(options.blocked);

  const server = createServer((request, response) => {
    handleRequest(absoluteRoot, request.method ?? '', request.url ?? '', FS_ACCESS, blocked)
      .then((served) => {
        response.writeHead(served.status, {
          'Content-Type': served.contentType,
          'Cache-Control': 'no-store',
          ...(served.body === null ? {} : { 'Content-Length': served.body.byteLength }),
        });
        response.end(served.body ?? undefined);
      })
      .catch(() => {
        if (!response.headersSent) {
          response.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
        }
        response.end();
      });
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', rejectListen);
      resolveListen();
    });
  });

  const address = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${address.port}`;

  return {
    origin,
    close() {
      return new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
        server.closeAllConnections();
      });
    },
  };
}
