// Feature: scenebeat-install-showcase, Property 104: Capture server path containment
// For any root directory and request target built from 0 to 6 segments (ordinary
// names, `.`, `..`, percent-encoded forms such as `%2e%2e`, `%2f`, `%5c`, `%00`,
// backslashes, drive letters like `C:`, empty segments, and an optional query or
// fragment), `resolveRequestPath` either returns `not-found` or a path `p` for which
// `relative(root, p)` is non-empty, not absolute, and does not start with `..`; it
// returns `not-found` whenever a decoded segment is `.` or `..` or the decoded path
// contains `\`, NUL, or `:`; and for targets of ordinary names only it returns
// `join(root, ...names)` (or `join(root, 'index.html')` for `/`).
// **Validates: Requirements 5.3, 8.6**
import { isAbsolute, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { resolveRequestPath } from '../../scripts/screenshots/server';
import { captureRootArb, requestTargetArb } from './arbitraries';

/** The decoded path part of the target, or null when percent-decoding fails. */
function decodedPath(target: string): string | null {
  const end = target.search(/[?#]/);
  const raw = end === -1 ? target : target.slice(0, end);
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

describe('Property 104: Capture server path containment', () => {
  it('resolves only to paths inside the root, and ordinary targets to join(root, ...names)', () => {
    fc.assert(
      fc.property(captureRootArb, requestTargetArb, (root, testCase) => {
        const result = resolveRequestPath(root, testCase.target);

        if (result.kind === 'file') {
          const inside = relative(root, result.path);
          expect(inside).not.toBe('');
          expect(isAbsolute(inside)).toBe(false);
          expect(inside.startsWith('..')).toBe(false);
        }

        const decoded = decodedPath(testCase.target);
        if (decoded !== null) {
          const dotSegment = decoded
            .slice(1)
            .split('/')
            .some((segment) => segment === '.' || segment === '..');
          const badChar = decoded.includes('\\') || decoded.includes('\0') || decoded.includes(':');
          if (dotSegment || badChar) {
            expect(result).toEqual({ kind: 'not-found' });
          }
        }

        if (testCase.ordinary) {
          const expected =
            testCase.segments.length === 0 ? join(root, 'index.html') : join(root, ...testCase.segments);
          expect(result).toEqual({ kind: 'file', path: expected });
        }
      }),
      { numRuns: 100 },
    );
  });
});
