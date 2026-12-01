import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const doc = new DOMParser().parseFromString(html, 'text/html');
const meta = (attr: 'property' | 'name', key: string) =>
  doc.querySelector(`meta[${attr}="${key}"]`)?.getAttribute('content') ?? null;

describe('link preview image (Open Graph / Twitter Card)', () => {
  it('ships a 1200x630 PNG under 1 MB, rendered from the committed template', () => {
    const file = resolve(root, 'public/og-image.png');
    const png = readFileSync(file);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(statSync(file).size).toBeLessThan(1024 * 1024);
    expect(existsSync(resolve(root, 'scripts/og/og-image.html'))).toBe(true);
  });

  it('declares the Open Graph tags Facebook and YouTube read', () => {
    expect(meta('property', 'og:type')).toBe('website');
    expect(meta('property', 'og:site_name')).toBe('SceneBeat');
    expect(meta('property', 'og:title')).toMatch(/SceneBeat/);
    expect(meta('property', 'og:description')).toBe(meta('name', 'description'));
    expect(meta('property', 'og:url')).toBe('%VITE_SITE_URL%');
    expect(meta('property', 'og:image')).toBe('%VITE_SITE_URL%og-image.png');
    expect(meta('property', 'og:image:secure_url')).toBe('%VITE_SITE_URL%og-image.png');
    expect(meta('property', 'og:image:type')).toBe('image/png');
    expect(meta('property', 'og:image:width')).toBe('1200');
    expect(meta('property', 'og:image:height')).toBe('630');
    expect(meta('property', 'og:image:alt')).toMatch(/\S{3,}/);
  });

  it('declares a large-image Twitter Card with the same image', () => {
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    expect(meta('name', 'twitter:image')).toBe(meta('property', 'og:image'));
    expect(meta('name', 'twitter:title')).toBe(meta('property', 'og:title'));
    expect(meta('name', 'twitter:image:alt')).toBe(meta('property', 'og:image:alt'));
  });

  it('keeps the OG image out of the service worker precache', () => {
    const config = readFileSync(resolve(root, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(/globIgnores:\s*\[\s*'og-image\.png',\s*'screenshots\/\*\*'\s*\]/);
    expect(config).toMatch(/VITE_SITE_URL/);
  });
});
