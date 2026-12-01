// Smoke tests for the install showcase repository boundaries.
// Feature: scenebeat-install-showcase
// **Validates: Requirements 3.1, 5.1, 5.15, 5.16, 7.8, 8.1, 8.2**
// Feature: scenebeat-help-guide
// **Validates: Requirements 10.1, 10.8**
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASSETS } from '../scripts/generate-pwa-assets.ts';
import { buildShowcaseHtml, type CompositionInput } from '../scripts/screenshots/composition.ts';
import { layoutFor } from '../scripts/screenshots/layouts.ts';
import { SHOWCASE, type FormFactor } from '../src/pwa/showcase.ts';

const root = resolve(__dirname, '..');
const read = (rel: string): string => readFileSync(join(root, rel), 'utf8');

function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return filesUnder(rel, pattern);
    return pattern.test(entry.name) ? [rel] : [];
  });
}

/** Remove // and /* *\/ comments so prose in doc comments is not mistaken for code. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** Module specifiers of static imports, re-exports, dynamic imports, and require calls. */
function importSpecifiers(text: string): string[] {
  const code = stripComments(text);
  const patterns = [
    /\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  return patterns.flatMap((re) => [...code.matchAll(re)].map((m) => m[1]));
}

const pkg = JSON.parse(read('package.json')) as {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

/** devDependency names before this spec; the Render_Script adds none (criterion 5.15). */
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

const TEMPLATES: Record<FormFactor, string> = {
  wide: 'scripts/screenshots/wide.html',
  narrow: 'scripts/screenshots/narrow.html',
};

describe('install showcase repository boundaries', () => {
  it('defines render:screenshots and keeps it out of build, test, and CI (5.1, 8.1)', () => {
    expect(pkg.scripts['render:screenshots']).toBe('tsx scripts/render-screenshots.ts');
    expect(pkg.scripts.build).not.toContain('render:screenshots');
    expect(pkg.scripts.test).not.toContain('render:screenshots');
    for (const workflow of ['.github/workflows/ci.yml', '.github/workflows/deploy.yml']) {
      expect(read(workflow)).not.toMatch(/render:screenshots|render-screenshots/);
    }
  });

  it('adds no runtime or dev dependency (5.15)', () => {
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['react', 'react-dom']);
    expect(Object.keys(pkg.devDependencies).sort()).toEqual([...DEV_DEPENDENCIES].sort());
  });

  it('no script imports puppeteer, playwright, or ws (5.15)', () => {
    const banned = /^(puppeteer|puppeteer-core|playwright|playwright-core|ws)(\/|$)|^@playwright\//;
    const offenders = filesUnder('scripts', /\.(ts|tsx|js|mjs|cjs)$/).flatMap((rel) =>
      importSpecifiers(read(rel))
        .filter((spec) => banned.test(spec))
        .map((spec) => `${rel}: ${spec}`),
    );
    expect(offenders).toEqual([]);
  });

  it('no file under src/ imports from scripts/ (8.2)', () => {
    const offenders = filesUnder('src', /\.(ts|tsx)$/).flatMap((rel) =>
      importSpecifiers(read(rel))
        .filter((spec) => {
          if (!spec.startsWith('.')) return false;
          const target = posix.normalize(posix.join(posix.dirname(rel), spec));
          return target === 'scripts' || target.startsWith('scripts/');
        })
        .map((spec) => `${rel}: ${spec}`),
    );
    expect(offenders).toEqual([]);
  });

  it('generate:pwa-assets writes nothing under screenshots/ (7.8)', () => {
    expect(ASSETS.length).toBeGreaterThan(0);
    expect(ASSETS.filter((asset) => asset.path.startsWith('screenshots/'))).toEqual([]);
  });

  it('only render-screenshots.ts mentions public/screenshots in script code (7.8)', () => {
    // The literal path, or the path built from segments such as join(root, 'public', 'screenshots').
    const mention = /public\/screenshots|['"`]public['"`]\s*,\s*['"`]screenshots['"`]/;
    const mentioning = filesUnder('scripts', /\.ts$/).filter((rel) => mention.test(stripComments(read(rel))));
    expect(mentioning).toEqual(['scripts/render-screenshots.ts']);
  });

  it('only render-screenshots.ts mentions public/guide in script code (help-guide 10.1, 10.8)', () => {
    const mention = /public\/guide|['"`]public['"`]\s*,\s*['"`]guide['"`]/;
    const mentioning = filesUnder('scripts', /\.ts$/).filter((rel) => mention.test(stripComments(read(rel))));
    expect(mentioning).toEqual(['scripts/render-screenshots.ts']);
  });

  it.each(Object.entries(TEMPLATES))('the %s template uses the dark theme and no network or font loading (3.1)', (_, rel) => {
    expect(existsSync(join(root, rel))).toBe(true);
    const html = read(rel);
    expect(html).toContain('#121110');
    for (const banned of ['http:', 'https:', '@font-face', '@import']) {
      expect(html).not.toContain(banned);
    }
  });

  it.each(Object.entries(TEMPLATES))('the composed %s page carries the play-mark (3.1)', (form, rel) => {
    const entry = SHOWCASE.find((e) => e.formFactor === form);
    expect(entry).toBeDefined();
    if (!entry) return;
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const input: CompositionInput = {
      entry,
      layout: layoutFor(entry),
      captures: entry.captures.map(() => ({ size: { width: 800, height: 600, dpr: 2 }, png })),
    };
    const html = buildShowcaseHtml(read(rel), input);
    expect(html).toContain('M12 9.5v13l10-6.5z');
    for (const banned of ['http:', 'https:', '@font-face', '@import']) {
      expect(html).not.toContain(banned);
    }
  });
});
