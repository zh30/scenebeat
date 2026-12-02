---
inclusion: always
---

# Tech Stack

- Node.js `^22.12.0 || >=24.0.0` (required by the installed Vite, Vitest, and jsdom; see `engines` in `package.json`)
- Vite 8 with `@vitejs/plugin-react`, React 18, TypeScript with `strict: true` (plus `noUnusedLocals`, `noUnusedParameters`, `allowImportingTsExtensions`)
- Vite `base: './'`: every built URL is relative, so one build works at `/` and under any sub-path
- `vite-plugin-pwa` 2.0.0 (Workbox `generateSW`, `registerType: 'prompt'`, `injectRegister: false`) generates `manifest.webmanifest` from `src/pwa/manifest.ts` and a precache-only `sw.js` (no runtime caching, `navigateFallback: 'index.html'`); `workbox-window` backs `virtual:pwa-register`. Both are devDependencies
- Vitest (jsdom environment, globals enabled, setup file `tests/setup.ts`), fast-check for property tests, React Testing Library
- `tsx` runs TypeScript scripts in Node (`scripts/`)
- Scene motion is a pure function in `src/core/` (`sceneMotion.ts`) painted on canvas by `src/video/` (`scenePainter.ts`) for both the Player and the video; no animation library. System fonts only (a sans stack and a serif stack for quotes), no bundled fonts
- Single-screen layout: plain CSS (`src/styles/app.css`) plus pure sizing logic in `src/core/`; the root `font-size` is `100%` (follows the browser setting), so `rem` sizes scale with it
- Video export uses browser APIs only: a 2D canvas, `canvas.captureStream(30)`, and `MediaRecorder` (H.264 MP4 preferred, WebM fallback, no audio)

## Package scripts (pnpm)

| Command | What it does |
|---|---|
| `pnpm dev` | Vite dev server (no service worker) |
| `pnpm build` | `tsc --noEmit && vite build`; type errors fail the build; emits the manifest, `sw.js`, and `workbox-*.js` |
| `pnpm test` | `vitest --run` (all tests, once) |
| `pnpm preview` | Serve the production build (service worker active) |
| `pnpm validate:storyboard <file>` | Validate a storyboard file (version 1.0 or 1.1); exit 0 valid, 1 invalid or malformed JSON |
| `pnpm generate:pwa-assets` | Regenerate `public/favicon.svg` and `public/icons/*` (no screenshots). Run by hand, never by `build`; outputs are committed |
| `pnpm render:og-image` | Render `scripts/og/og-image.html` to `public/og-image.png` (1200x630) with headless Chrome. Run by hand after editing the template; output is committed |
| `pnpm render:screenshots` | Capture the built app (`dist/`, served on `127.0.0.1`) in headless Chrome over the Chrome DevTools Protocol and write both sets by default: the Showcase_Set (four wide 1280x720, three narrow 750x1334) to `public/screenshots/` and the Guide_Image_Set (from `src/content/guideImages.ts`) to `public/guide/`, replacing each directory's contents only when every image passes its checks. `--set showcase` or `--set guide` renders one set; `--out-dir` and `--guide-out-dir` write elsewhere for a dry run (set `CHROME_PATH` if needed). Run by hand after `pnpm build`, never by `build`, `test`, or CI; only these hand runs write `public/screenshots/` and `public/guide/`, and the outputs are committed |
| `pnpm check:pwa` | Check `dist/`: required files, precache coverage, no root-absolute URLs, the manifest screenshot rules (form factors, types, labels, relative `src`, files present with matching sizes, side range and ratio, count, file size), the precache exclusion (nothing under `screenshots/` and no `og-image.png` in `sw.js`), a non-blank manifest `description` of at most 324 code points, the Guide_Image rules over `dist/guide/` (`scripts/guideImageRules.ts`: every file present, a PNG of its defined size, even sides of at most 1600 px, at most 512 KiB each and 2 MiB for the set, no duplicate or extra files), and precache coverage of `guide/` (every Guide_Image in `sw.js`); exit 0 or 1. Run after `pnpm build` |

## Rules

- Use pnpm (version pinned in `packageManager`); do not add `package-lock.json` or `yarn.lock`.
- Core logic is pure TypeScript in `src/core/` (including `savedWork`, `launchParams`, `installPrompt`, `updateGate`, `layoutMode`, `stageFit`, `panelState`, `viewportFit`, `reveal`, `rowControls`, `sceneVariant`, `direction`, `speaker`, `countUp`, `lineBreak`, `sceneMotion`, `previewClock`, `easing`, `grain`, `contrast`, `presenterKeys`, `presenterState`, `presentationFit`, `controlVisibility`, `wakeLockPolicy`, `webmcpTools`, `webmcpInput`, `webmcpGate`, `webmcpSnapshot`, `webmcpResults`, `webmcpTranscript`, `webmcpContext`, `sceneEdit`, `originTrial`, `guide`, `helpGate`, `guideScroll`, `choiceLine`): deterministic, no I/O, no React, no DOM. React components hold only UI state and call the core.
- Text layout (`sceneLayout.ts`) takes a measure function as a parameter; the Player and the video renderer share the same measurer so line breaks match.
- One renderer for preview and video: the Player's canvas stage (`StageCanvas` driving `stageController.ts`) and `renderVideo` both paint with `createScenePainter`, so equal `(scene, elapsedMs)` pairs give equal frames. The video always uses full motion and the last scene has no exit; the preview follows the reduced-motion preference. Without a 2D context the Player shows `SceneView` (the Fallback_View: settled text as DOM, 200 ms fade). The Storyboard JSON is unchanged; Scene_Variants are derived at render time.
- `src/video/` is the only place that touches canvas, `MediaRecorder`, `requestAnimationFrame`, fonts, or document visibility for rendering, and it receives each of them as an injected dependency (`RenderDeps`, `FrameContext`, `FrameClock`, `Recorder`, `VideoEnv`, `StageDeps`) so tests can pass fakes.
- The Player stage gets its 2D context, frame clock, device pixel ratio, reduced-motion preference, and grain tile through `StageDeps` (`App`'s optional `stage` prop; default `defaultStageDeps()`: no 2D context, so the Fallback_View, timer clock, dpr 1, no reduced motion). `createBrowserStageDeps()` in `src/video/stageDeps.ts` builds the real deps; only `src/main.tsx` calls it, never a test. The backing store is css px × dpr, capped at 2, and frames are requested only while the picture changes.
- `src/pwa/` holds the PWA browser layer. Service worker registration, `beforeinstallprompt`/`appinstalled`, `matchMedia`, `localStorage`, `launchQueue`, `history`, page visibility, and timers all arrive through `PwaDeps` (`App`'s optional `pwa` prop; default `defaultPwaDeps()`: no service worker, no install env, in-memory storage). `src/pwa/browserDeps.ts` builds the real deps and imports `virtual:pwa-register`; only `src/main.tsx` imports it, never a test.
- `src/layout/` holds the layout browser layer. Window size, `visualViewport`, the root scroll position, and `requestAnimationFrame` for layout all arrive through `LayoutDeps` (`App`'s optional `layout` prop; default `defaultLayoutDeps()`: a fixed 1280x800 viewport, which selects the wide layout, no `visualViewport`, no events, `setTimeout(0)` frames). `src/layout/browserDeps.ts` is the only module that touches those APIs for layout; only `src/main.tsx` imports it, never a test.
- `src/presenter/` holds the Presenter_Mode browser layer. The Fullscreen API and `fullscreenchange`, `navigator.wakeLock`, page visibility, the Screen_Size source, the document `keydown` listener, and timers all arrive through `PresenterDeps` (`App`'s optional `presenter` prop; default `defaultPresenterDeps()`: no Fullscreen API, so the Overlay_Surface, and no Wake_Lock). `src/presenter/browserDeps.ts` builds the real deps and supports both the standard and the `webkit`-prefixed Fullscreen API; only `src/main.tsx` imports it, never a test. Wake_Lock failures (API missing or request rejected) are ignored and show no message. The Presentation_Stage reuses the Player's `StageDeps`.
- `src/webmcp/` holds the WebMCP browser layer. The page's Model_Context (`document.modelContext`, else the deprecated `navigator.modelContext`) arrives through `WebMcpDeps` (`App`'s optional `webmcp` prop; default `defaultWebMcpDeps()`: no Model_Context, so no Agent_Tool is registered). `src/webmcp/browserDeps.ts` runs the Context_Detector and builds the real deps; only `src/main.tsx` imports it, never a test. The handlers reach the app only through the `ToolHost` that `App` builds from live state.
- The WebMCP origin trial token comes from the `VITE_WEBMCP_ORIGIN_TRIAL` build variable (set in `deploy.yml` from the `WEBMCP_ORIGIN_TRIAL_TOKEN` repository variable; CI builds without it). `scripts/originTrialPlugin.ts` calls the pure `src/core/originTrial.ts` and adds one `<meta http-equiv="origin-trial">` tag to `index.html` only for a valid token; that meta tag is the only output of the token. A blank value adds no tag, and an invalid token fails the build without printing it.
- The Layout_Selector (`src/core/layoutMode.ts`) is the single source of the layout breakpoints: `compact` below 768 CSS px wide or below 560 px tall, `medium` from 768 to 1279, `wide` from 1280. CSS and components follow its result (a `data-layout` attribute) instead of repeating the numbers in media queries.
- The service worker registers only in production builds where `serviceWorker` is supported; registration errors are ignored and the app keeps working online.
- Saved work lives in one `localStorage` key, `scenebeat:work:v1` (written 500 ms after the last change, flushed on hide); flags use `scenebeat:offline-ready-shown:v1` and `scenebeat:install-dismissed:v1`. Storage errors never break the app.
- Manifest, icon, and share-target URLs stay relative (`./…`); `pnpm check:pwa` rejects root-absolute URLs.
- Open Graph / Twitter Card tags in `index.html` are the one exception: crawlers need absolute URLs, so they use `%VITE_SITE_URL%` (from the `SITE_URL` repository variable in the deploy workflow; local builds default to `https://scenebeat.zhanghe.dev/`). `og-image.png` and `screenshots/` are excluded from the precache (Workbox `globIgnores: ['og-image.png', 'screenshots/**']`). The Guide_Images under `guide/` are precached on purpose, so the Help_Dialog shows them offline.
- Playback logic is a pure reducer (`src/playback/playbackReducer.ts`); the timer lives only in `usePlayback`.
- `buildStoryboard` produces version `"1.0"`; the app shows and exports `buildEditedStoryboard` output (version `"1.1"`).
- `validateStoryboard` takes `unknown`, never throws, and returns a list of `{ path, message }` errors (empty means valid).
- No network access except the service worker fetching App_Shell files: no `fetch`, XHR, WebSocket, or runtime caching in app code.
- Do not add runtime dependencies without a clear need (`dependencies` holds only `react` and `react-dom`).

## Testing

- Property tests: fast-check, at least 100 runs (`{ numRuns: 100 }`), one property per file in `tests/properties/pNN-<name>.property.test.ts`. Each file carries a comment `Feature: <spec>, Property N: <text>` and `**Validates: Requirements X.Y**`. Numbering is global and continues across specs: P01 to P24 are `scenebeat-mvp`, P25 to P51 are `scenebeat-edit-export`, P52 to P65 are `scenebeat-pwa`, P66 to P72 are `scenebeat-app-layout`, P73 to P75 are `scenebeat-scene-list`, P76 to P91 are `scenebeat-scene-visuals`, P92 to P99 are `scenebeat-presenter-mode`, P100 to P104 are `scenebeat-install-showcase`, P105 to P112 are `scenebeat-webmcp` (P113 and P114 stay unused), P115 to P118 are `scenebeat-help-guide`, P119 and P120 are `scenebeat-compact-layout`; a new spec starts at the next free number (P121). Property numbers match that spec's design document.
- Shared generators live in `tests/properties/arbitraries.ts`.
- Unit, component, CLI, and smoke tests: `tests/*.test.ts(x)`.
- jsdom has no 2D canvas or `MediaRecorder`. `tests/setup.ts` makes `getContext` return `null`, so the app uses `fallbackMeasure` and reports video as unsupported unless a test installs fakes. It also clears `localStorage` after each test.
- Stage tests pass fake `StageDeps` (`tests/manualStage.ts`: a recording 2D context from `tests/recordingContext.ts`, a manual frame clock, a fake reduced-motion source). Painter tests compare draw-call recordings (`tests/scenePainter.test.ts` snapshot matrix in `tests/__snapshots__/scenePainter.<ratio>.txt`; `tests/parity.test.tsx` for preview against video).
- PWA tests pass fake `PwaDeps` (fake `registerSW`, `InstallEnv`, storage, `Timers`, `LaunchEnv`) instead of touching real browser APIs.
- App and layout tests pass fake `LayoutDeps` (fake `ViewportEnv` size, `visualViewport`, root scroll, and `FrameScheduler`) to pick a layout; without the prop, `defaultLayoutDeps()` gives a fixed 1280x800 wide viewport, so tests that need `medium` or `compact` pass one. jsdom has no `ResizeObserver`, so components fall back to CSS sizing unless a test installs a fake.
- Presenter tests pass fake `PresenterDeps` (`tests/manualPresenter.ts`: a fake fullscreen env, a fake wake lock, a visibility switch, a screen resizer, a key dispatcher, and manual timers and `now`) instead of touching the real Fullscreen or Wake Lock APIs.
- WebMCP tests pass fake `WebMcpDeps` with a fake Model_Context (`tests/manualModelContext.ts`: stores registered tools by name, throws on a duplicate name, removes a tool when its registration signal aborts, and `call(name, input, signal?)` returns the result after a JSON round trip) instead of touching `document.modelContext` or `navigator.modelContext`.
- Test real behavior; avoid mocks except for browser APIs (`URL.createObjectURL`, `matchMedia`, timers, canvas context, `MediaRecorder`, `captureStream`, frame clock, service worker registration, install prompt, storage, launch queue, `ResizeObserver`, `visualViewport`, Fullscreen API, Wake Lock, keyboard events, Model_Context).

## Deployment

- Cloudflare Workers static assets, configured in `wrangler.jsonc` (no Worker script, SPA fallback). Response headers live in `public/_headers`.
- `.github/workflows/ci.yml` runs test, build and `check:pwa` on PRs and pushes to `main`.
- `.github/workflows/deploy.yml` deploys only for `vX.Y.Z` tags on a commit in `main`, then creates a GitHub Release. Needs secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and variable `SITE_URL`.
- Wrangler is a pinned devDependency; pnpm's release-age policy applies, so upgrade it only to versions it accepts. `workerd`'s build script is not allowed (deploys don't need it).
- Node version for CI is `.nvmrc`.
