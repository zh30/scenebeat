// Smoke tests for the help guide repository boundaries, dependencies, and build settings.
// Feature: scenebeat-help-guide
// **Validates: Requirements 6.1, 6.3, 10.8, 10.9, 11.4, 11.7**
import { readdirSync, readFileSync } from 'node:fs';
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

/** devDependency names at the last release (commit f3d508e). */
const RELEASE_DEV_DEPENDENCIES = [
  '@testing-library/dom',
  '@testing-library/jest-dom',
  '@testing-library/react',
  '@testing-library/user-event',
  '@types/node',
  '@types/react',
  '@types/react-dom',
  '@vitejs/plugin-react',
  'fast-check',
  'jsdom',
  'tsx',
  'typescript',
  'vite',
  'vite-plugin-pwa',
  'vitest',
  'workbox-window',
  'wrangler',
];

describe('help guide source boundaries', () => {
  const srcFiles = sourceFiles('src');

  it('no file under src/ sets HTML from strings (6.3)', () => {
    expect(srcFiles.length).toBeGreaterThan(0);
    const offenders = srcFiles.filter((rel) =>
      /dangerouslySetInnerHTML|\.innerHTML\s*=/.test(stripComments(read(rel))),
    );
    expect(offenders).toEqual([]);
  });

  it('no src/ file imports scripts/ (10.9)', () => {
    const offenders = srcFiles.filter((rel) =>
      importSpecifiers(read(rel)).some((spec) => {
        const target = resolveSpecifier(rel, spec);
        return target !== null && (target === 'scripts' || target.startsWith('scripts/'));
      }),
    );
    expect(offenders).toEqual([]);
  });

  it('nothing in src/content/ imports React or node: (6.1, 10.9)', () => {
    const contentFiles = sourceFiles('src/content');
    expect(contentFiles).toEqual(expect.arrayContaining(['src/content/guide.ts', 'src/content/guideImages.ts']));
    const offenders = contentFiles.filter((rel) =>
      importSpecifiers(read(rel)).some(
        (spec) =>
          spec === 'react' ||
          spec.startsWith('react/') ||
          spec === 'react-dom' ||
          spec.startsWith('react-dom/') ||
          spec.startsWith('node:'),
      ),
    );
    expect(offenders).toEqual([]);
  });
});

describe('help guide dependencies (6.1, 10.8)', () => {
  const pkg = JSON.parse(read('package.json')) as {
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  it('dependencies hold only react and react-dom', () => {
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual(['react', 'react-dom']);
  });

  it('devDependencies equal the last release set', () => {
    expect(Object.keys(pkg.devDependencies ?? {}).sort()).toEqual(RELEASE_DEV_DEPENDENCIES);
  });

  it('build and test do not run render:screenshots', () => {
    expect(pkg.scripts?.build).toBeDefined();
    expect(pkg.scripts?.test).toBeDefined();
    expect(pkg.scripts?.build).not.toContain('render:screenshots');
    expect(pkg.scripts?.test).not.toContain('render:screenshots');
  });

  it.each(['.github/workflows/ci.yml', '.github/workflows/deploy.yml'])(
    '%s does not mention render:screenshots',
    (rel) => {
      expect(read(rel)).not.toContain('render:screenshots');
    },
  );
});

describe('help guide precache settings (11.4, 11.7)', () => {
  const config = read('vite.config.ts');

  it('keeps excluding og-image.png and screenshots/', () => {
    expect(config).toContain("globIgnores: ['og-image.png', 'screenshots/**']");
  });

  it('has a globPatterns entry that includes png', () => {
    const patterns = /globPatterns:\s*\[([^\]]*)\]/.exec(config);
    expect(patterns).not.toBeNull();
    const entries = [...patterns![1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
    expect(entries.some((entry) => /\bpng\b/.test(entry))).toBe(true);
  });
});
