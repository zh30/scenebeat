// Smoke tests for the Presenter_Mode module boundaries.
// Feature: scenebeat-presenter-mode
// **Validates: Requirements 12.1, 12.2, 12.3, 12.5, 12.6**
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';

const root = resolve(__dirname, '..');
const read = (rel: string): string => readFileSync(join(root, rel), 'utf8');

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(rel);
    return /\.(ts|tsx)$/.test(entry.name) ? [rel] : [];
  });
}

/** Remove // and /* *\/ comments so prose in doc comments is not mistaken for code. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** Module specifiers of static imports, re-exports, and dynamic imports. */
function importSpecifiers(text: string): string[] {
  const code = stripComments(text);
  const specs: string[] = [];
  const patterns = [
    /\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const re of patterns) for (const m of code.matchAll(re)) specs.push(m[1]);
  return specs;
}

/** Repository-relative target of a relative specifier, without extension; null for packages. */
function resolveSpecifier(fromRel: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  return posix.normalize(posix.join(dirname(fromRel), spec)).replace(/\.(ts|tsx)$/, '');
}

const CORE_MODULES = [
  'src/core/presenterKeys.ts',
  'src/core/presenterState.ts',
  'src/core/presentationFit.ts',
  'src/core/controlVisibility.ts',
  'src/core/wakeLockPolicy.ts',
];

describe('presenter-mode repository boundaries', () => {
  it.each(CORE_MODULES)('%s imports no React, react-dom, or src/presenter/ (12.3)', (rel) => {
    expect(existsSync(join(root, rel))).toBe(true);
    const specs = importSpecifiers(read(rel));
    const offenders = specs.filter((spec) => {
      if (spec === 'react' || spec.startsWith('react/')) return true;
      if (spec === 'react-dom' || spec.startsWith('react-dom/')) return true;
      const target = resolveSpecifier(rel, spec);
      return target !== null && (target === 'src/presenter' || target.startsWith('src/presenter/'));
    });
    expect(offenders).toEqual([]);
  });

  it.each(CORE_MODULES)('%s references no document, window, or navigator (12.3)', (rel) => {
    const code = stripComments(read(rel));
    expect(code).not.toMatch(/\b(?:document|window|navigator)\b/);
  });

  it('only src/main.tsx imports src/presenter/browserDeps (12.1, 12.2)', () => {
    const files = [...sourceFiles('src'), ...sourceFiles('tests')];
    const importers = files.filter((rel) =>
      importSpecifiers(read(rel)).some(
        (spec) => resolveSpecifier(rel, spec) === 'src/presenter/browserDeps',
      ),
    );
    expect(importers).toEqual(['src/main.tsx']);
  });

  it('src/presenter/ makes no network requests (12.5)', () => {
    const files = sourceFiles('src/presenter');
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((rel) =>
      /\bfetch\b|XMLHttpRequest|WebSocket/.test(stripComments(read(rel))),
    );
    expect(offenders).toEqual([]);
  });

  it('package.json dependencies hold only react and react-dom (12.6)', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies?: Record<string, string> };
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual(['react', 'react-dom']);
  });
});
