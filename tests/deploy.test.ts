import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
const jsonc = (p: string) =>
  JSON.parse(read(p).replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));

describe('Cloudflare deployment', () => {
  it('serves dist/ as a single-page app on Workers static assets', () => {
    const cfg = jsonc('wrangler.jsonc');
    expect(cfg.name).toBe('scenebeat');
    expect(cfg.main).toBeUndefined();
    expect(cfg.assets.directory).toBe('./dist');
    expect(cfg.assets.not_found_handling).toBe('single-page-application');
    expect(cfg.routes).toEqual([{ pattern: 'scenebeat.zhanghe.dev', custom_domain: true }]);
  });

  it('keeps the service worker and HTML uncached and hashed assets immutable', () => {
    const headers = read('public/_headers');
    expect(headers).toMatch(/\/sw\.js\n\s+Cache-Control: no-cache/);
    expect(headers).toMatch(/\/index\.html\n\s+Cache-Control: no-cache/);
    expect(headers).toMatch(/\/assets\/\*\.js\n\s+Cache-Control: public, max-age=31536000, immutable/);
    expect(headers).toMatch(/\/assets\/\*\.css\n\s+Cache-Control: public, max-age=31536000, immutable/);
    // A folder-wide rule would also hit the SPA fallback HTML for missing paths.
    expect(headers).not.toMatch(/^\/assets\/\*\s*$/m);
  });

  it('gives every file Vite emits into assets/ an immutable rule', () => {
    const headers = read('public/_headers');
    const covered = [...headers.matchAll(/^\/assets\/\*\.(\w+)$/gm)].map((m) => m[1]);
    const config = read('vite.config.ts');
    // The build only emits JS and CSS into assets/ (no assetsInclude or url() assets).
    expect(config).not.toMatch(/assetsInclude/);
    expect(covered.sort()).toEqual(['css', 'js']);
  });

  it('deploys only on version tags, after tests, build and the PWA check', () => {
    const wf = read('.github/workflows/deploy.yml');
    expect(wf).toMatch(/tags: \['v\*\.\*\.\*'\]/);
    expect(wf).toMatch(/merge-base --is-ancestor/);
    const order = ['pnpm test', 'pnpm build', 'pnpm check:pwa', 'cloudflare/wrangler-action@v4'].map((s) => wf.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) {
      expect(wf).toContain(`secrets.${name}`);
    }
    expect(wf).toContain('vars.SITE_URL');
  });

  it('pins the Node version CI uses and runs CI on pull requests', () => {
    expect(read('.nvmrc').trim()).toBe('24');
    expect(existsSync(resolve(root, '.github/workflows/ci.yml'))).toBe(true);
    expect(read('.github/workflows/ci.yml')).toMatch(/pull_request:/);
  });
});
