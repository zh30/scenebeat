/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa';
import { MANIFEST } from './src/pwa/manifest.ts';
import { originTrialPlugin } from './scripts/originTrialPlugin.ts';

// Public site address used for absolute Open Graph / Twitter Card URLs in
// index.html (%VITE_SITE_URL%). The deploy workflow sets it from the SITE_URL
// repository variable; local builds default to the production address.
const siteUrl = (process.env.VITE_SITE_URL || 'https://scenebeat.zhanghe.dev/').replace(/\/?$/, '/');
process.env.VITE_SITE_URL = siteUrl;

export default defineConfig({
  // Relative base: one build works at `/` and under any sub-path.
  base: './',
  plugins: [
    react(),
    // Adds <meta http-equiv="origin-trial"> only for a valid token; null (dropped) when unset.
    originTrialPlugin(process.env.VITE_WEBMCP_ORIGIN_TRIAL),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: false,
      manifestFilename: 'manifest.webmanifest',
      // MANIFEST's local types are wider than the plugin's literal unions
      // (e.g. display_override: string[], dir includes 'auto'); values match the design.
      manifest: MANIFEST as Partial<ManifestOptions>,
      includeManifestIcons: true,
      devOptions: { enabled: false },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        // Only crawlers and the install dialog fetch these; keep them out of the offline cache.
        globIgnores: ['og-image.png', 'screenshots/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [],
        clientsClaim: false,
        skipWaiting: false,
      },
    }),
  ].filter((plugin): plugin is NonNullable<typeof plugin> => plugin !== null),
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    // Property tests with many runs can pass 5 s on a loaded CI runner.
    testTimeout: 20_000,
  },
});
