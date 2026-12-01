// Smoke tests for the WebMCP repository boundaries, build variable, and docs.
// Feature: scenebeat-webmcp
// **Validates: Requirements 1.8, 2.5, 2.6, 2.8, 15.3, 15.4, 16.2, 16.3, 16.5, 17.1, 17.2**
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

const TRIAL_VAR = 'VITE_WEBMCP_ORIGIN_TRIAL';

const HEADERS = `# Cloudflare Workers static-assets response headers (copied to dist/ by Vite).

/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin

# Hashed build output never changes for a given URL. The rules match file
# extensions, not the whole folder: a missing path under /assets/ falls back to
# index.html (SPA mode), and that HTML must not be cached for a year.
/assets/*.js
  Cache-Control: public, max-age=31536000, immutable
/assets/*.css
  Cache-Control: public, max-age=31536000, immutable

# The service worker and its entry files must always be revalidated so updates reach users.
/sw.js
  Cache-Control: no-cache
/workbox-*.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/manifest.webmanifest
  Cache-Control: no-cache
  Content-Type: application/manifest+json
`;

const DEV_DEPENDENCIES = [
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

describe('webmcp deployment files', () => {
  it('deploy.yml sets the origin trial variable in the job env only (2.5, 2.6)', () => {
    const deploy = read('.github/workflows/deploy.yml');
    const env = /\n {4}env:\n([\s\S]*?)\n {4}steps:/.exec(deploy);
    expect(env).not.toBeNull();
    expect(env![1]).toContain(
      `      ${TRIAL_VAR}: \${{ vars.WEBMCP_ORIGIN_TRIAL_TOKEN }}`,
    );
    const summary = deploy.slice(deploy.indexOf('- name: Summary'));
    expect(deploy.includes('- name: Summary')).toBe(true);
    expect(summary).not.toMatch(/WEBMCP|ORIGIN_TRIAL/);
  });

  it('ci.yml does not mention WEBMCP (2.6)', () => {
    expect(read('.github/workflows/ci.yml')).not.toContain('WEBMCP');
  });

  it('index.html has no origin-trial tag (2.8)', () => {
    expect(read('index.html')).not.toContain('origin-trial');
  });

  it('public/_headers is unchanged (15.4)', () => {
    expect(read('public/_headers')).toBe(HEADERS);
  });
});

describe('webmcp dependencies', () => {
  const pkg = JSON.parse(read('package.json')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  it('dependencies hold only react and react-dom (15.3)', () => {
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual(['react', 'react-dom']);
  });

  it('devDependencies gain nothing, and no webmcp-types (15.3)', () => {
    expect(Object.keys(pkg.devDependencies ?? {}).sort()).toEqual(DEV_DEPENDENCIES);
    expect(pkg.devDependencies).not.toHaveProperty('webmcp-types');
  });

  it('nothing under src/, scripts/, or tests/ imports webmcp-types (15.3)', () => {
    const files = [...sourceFiles('src'), ...sourceFiles('scripts'), ...sourceFiles('tests')];
    const importers = files.filter((rel) =>
      importSpecifiers(read(rel)).some((spec) => spec === 'webmcp-types' || spec.startsWith('webmcp-types/')),
    );
    expect(importers).toEqual([]);
  });
});

describe('webmcp module boundaries', () => {
  const webmcpFiles = [
    ...sourceFiles('src/webmcp'),
    ...sourceFiles('src/core').filter((rel) => /^src\/core\/webmcp[^/]*\.ts$/.test(rel)),
  ];

  it('src/webmcp/ and src/core/webmcp*.ts make no network requests or cross-origin exposure (1.8, 15.3)', () => {
    expect(webmcpFiles.some((rel) => rel.startsWith('src/webmcp/'))).toBe(true);
    expect(webmcpFiles.some((rel) => rel.startsWith('src/core/webmcp'))).toBe(true);
    const offenders = webmcpFiles.filter((rel) =>
      /\bfetch\s*\(|XMLHttpRequest|WebSocket|exposedTo\s*:/.test(stripComments(read(rel))),
    );
    expect(offenders).toEqual([]);
  });

  it('only src/main.tsx imports src/webmcp/browserDeps, and no test does (16.2, 16.3)', () => {
    expect(existsSync(join(root, 'src/webmcp/browserDeps.ts'))).toBe(true);
    const files = [...sourceFiles('src'), ...sourceFiles('tests')];
    const importers = files.filter((rel) =>
      importSpecifiers(read(rel)).some(
        (spec) => resolveSpecifier(rel, spec) === 'src/webmcp/browserDeps',
      ),
    );
    expect(importers).toEqual(['src/main.tsx']);
  });

  it('src/ never reads the origin trial variable from the env (2.5, 2.8)', () => {
    const offenders = sourceFiles('src').filter((rel) => {
      let code = stripComments(read(rel));
      if (rel === 'src/core/originTrial.ts') {
        // The name constant is allowed; nothing else may mention the variable.
        code = code.replace(`export const ORIGIN_TRIAL_ENV = '${TRIAL_VAR}';`, '');
      }
      return code.includes('VITE_WEBMCP') || /import\.meta\.env\b[^;\n]*WEBMCP/.test(code);
    });
    expect(offenders).toEqual([]);
    expect(read('src/core/originTrial.ts')).toContain(`export const ORIGIN_TRIAL_ENV = '${TRIAL_VAR}';`);
  });
});

describe('webmcp docs and steering (17.1, 17.2)', () => {
  it.each([
    '.kiro/steering/tech.md',
    '.kiro/steering/structure.md',
    '.kiro/steering/product.md',
    'README.md',
  ])('%s mentions WebMCP, the variable, and the tools', (rel) => {
    const text = read(rel);
    expect(text).toContain('WebMCP');
    expect(text).toContain(TRIAL_VAR);
    expect(text).toMatch(/Agent_Tools?|get_storyboard/);
  });

  it('tech.md and structure.md mention the src/webmcp/ layer', () => {
    expect(read('.kiro/steering/tech.md')).toContain('src/webmcp/');
    expect(read('.kiro/steering/structure.md')).toContain('webmcp/');
    expect(read('README.md')).toContain('src/webmcp');
  });
});
