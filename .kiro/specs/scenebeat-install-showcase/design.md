# Design Document: scenebeat-install-showcase

## Overview

This feature replaces the two placeholder screenshots and the one-sentence manifest description with a Showcase_Set of seven store-style screenshots (four `wide`, three `narrow`) and a 297-character App_Description, so that Chrome's Richer_Install_Dialog reads like a small store page. It adds:

- `src/pwa/showcase.ts`: the Showcase_Definition, pure data shared by `src/pwa/manifest.ts` (and so `vite.config.ts`), the Render_Script, and the tests.
- `pnpm render:screenshots` (`scripts/render-screenshots.ts` plus modules under `scripts/screenshots/`): a hand-run Render_Script that serves `dist/` on `127.0.0.1`, drives headless Chrome over the Chrome DevTools Protocol (CDP) with Node built-ins, captures the real Production_Build in fixed App_States, composes each capture into an HTML Showcase_Template, checks everything, and replaces `public/screenshots/` in one step.
- `scripts/imageSize.ts` (Image_Size_Reader) and `scripts/screenshotRules.ts` (Screenshot_Checker): pure functions used by `pnpm check:pwa`, the Render_Script, and the tests.
- A Workbox `globIgnores` entry `screenshots/**` and three new `checkBuild` rules (screenshots, precache exclusion, description).

The app UI, its behaviour, the Storyboard JSON, Saved_Work, the exports, the layout, Presenter_Mode, the icons, the OG image, the shortcuts, the share target, and the launch handler do not change. No dependency is added.

### Starting point (from reading the code)

- `src/pwa/manifest.ts` is pure data (no DOM, React, or plugin types) imported by `vite.config.ts` (`manifest: MANIFEST`) and by tests; no file under `src/` imports it, so nothing in it reaches the client bundle. It declares `screenshots` inline (`./screenshots/wide.png`, `./screenshots/narrow.png`) and `APP_DESCRIPTION` (101 characters). `ManifestScreenshot` already has `src`, `sizes`, `type`, `form_factor`, `label`.
- `index.html` repeats the description in `<meta name="description">`, `og:description`, and `twitter:description`. `tests/manifest.test.ts` asserts `APP_DESCRIPTION` equals the meta description and pins the two screenshot entries; `tests/ogImage.test.ts` asserts `og:description` equals the meta description and that `globIgnores` is exactly `['og-image.png']` (regex `globIgnores:\s*\[\s*'og-image\.png'\s*\]`).
- `vite.config.ts`: Workbox `globPatterns` `**/*.{js,css,html,svg,png,webp,woff2}`, `globIgnores: ['og-image.png']`, `includeManifestIcons: true`. In vite-plugin-pwa 2.0.0, `includeManifestIcons` adds only `icons` and shortcut icons to the precache, not `screenshots`. The current `dist/sw.js` precaches `screenshots/wide.png` and `screenshots/narrow.png` through the glob.
- `scripts/check-pwa-build.ts`: pure `checkBuild(files: BuildFiles)` returning strings; checks required files, precache coverage of `.html/.js/.css` and `icons/`, and root-absolute URLs (index.html, CSS, manifest, precache). `builtManifestUrls` already reads `screenshots[].src` defensively. `readBuildDir` loads every file as bytes; `main` prints problems and returns 0 or 1. `tests/checkPwaBuild.test.ts` has a `passingBuild()` fixture whose manifest lists one screenshot (`./screenshots/wide.png`) with no file and no `description`.
- `scripts/generate-pwa-assets.ts` runs `main()` at import time; its `ASSETS` list includes `screenshots/wide.png` and `screenshots/narrow.png` with `keepExisting: true`. `tests/pwaAssets.test.ts` reads the IHDR of every manifest icon and screenshot with a local PNG reader.
- `scripts/png.ts`: `encodePng(width, height, rgba)` (RGBA, filter 0, one IDAT) and `crc32`; the IHDR is written inline.
- `scripts/render-og-image.ts`: `findChrome()` (`CHROME_PATH`, then macOS, Linux `google-chrome` and `chromium`, Windows paths), `spawnSync` with `--headless=new --screenshot`, checks the PNG size at bytes 16 and 20.
- `scripts/og/og-image.html`: the brand look: `--bg #121110`, ink `#f4f0e8`, muted `#a8a196`, accent `#ff8a3d`, the orange play-mark SVG, radial orange and blue glows, a faint 48 px grid, a system sans stack (it names `'Inter'` first, which only resolves if installed locally).
- `package.json`: `type: module`, engines `^22.12.0 || >=24.0.0`; `.nvmrc` is `24`. Node's global `WebSocket` is available without a flag since Node 22.0.0 and marked stable in 22.4.0 ([Node.js WebSocket guide](https://nodejs.org/learn/getting-started/websocket)); locally `node -e "typeof WebSocket"` prints `function` on Node 26. A probe showed Node's client sends no `Origin` header, so Chrome's DevTools endpoint accepts it without `--remote-allow-origins`.
- `tsconfig.json` includes `src`, `tests`, `scripts`, and `vite.config.ts`, so `pnpm build` (`tsc --noEmit`) type-checks the new scripts.
- App DOM hooks used for the App_States (no app change needed):

  | Need | Hook |
  |---|---|
  | Layout mode | `.sb-app[data-layout="wide" \| "compact"]` |
  | Scenes built | `.sb-list__item` rows; the first row of a template: `.sb-list__item:has(.sb-chip[data-template="<t>"]) .sb-list__row` |
  | Scene list scroll region | `.sb-list__rows[data-scroll-region]` |
  | Tabs (compact) | `#sb-tab-<panel>` with `aria-selected` |
  | Panels | `[data-panel="<panel>"]`; Download content `.sb-export-panel` |
  | Aspect ratio | label `.sb-ratio__option[data-ratio="<id>"]`, checked: `.sb-ratio__option--checked` |
  | Playback paused | `.sb-play-button[aria-label="Play"]` (playing: `aria-label="Pause"`) |
  | Canvas stage | `canvas.sb-stage-canvas`; Fallback_View: `[data-testid="scene-view"]`; empty stage `.sb-player__empty` |
  | Stage_Frame | `.sb-player__screen` |
  | Present | `.sb-present-button`; surface `.sb-present[data-surface][data-controls]`; controls `.sb-present__controls`, label `.sb-present__position` |
  | Unwanted UI | `.sb-install`, `.sb-ios-row`, `.sb-notice-area > *`, `.sb-toast`, `.sb-dialog__title` (Replace_Confirmation), `.sb-export-panel__unsupported` |
  | Neutral pointer spot | `.sb-brand` in the app bar |

- Settle_Time is `min(1400, 0.4 × Display_Duration)` ms (scene-visuals glossary), so a capture 1500 ms or more after the last interaction, with playback paused, shows the Settled_Frame. While paused, a scene change uses the `replay` clock, which requests no frames after the Settle_Time; Presenter_Mode's manual hold does the same. Presenter_Controls hide 2000 ms after the last pointer activity unless the pointer is over them.
- Wide layout at 1280x800: side tracks 340 and 382 px, centre 470 px, so the 16:9 Stage_Frame is about 428x241 CSS px. Compact layout at 390x844 puts one Panel above the Tab_Bar.
- Presenter_Mode at 1280x800 fits the 16:9 stage at y 40 to 760 and puts the Presenter_Controls 16 px above the screen bottom (y 728 to 785), across the stage edge and the black bar. No crop that keeps a 2× downscale shows the whole pill without that bar, so W3 is captured at `PRESENT_VIEWPORT` (1280x720, a 16:9 screen like a projector), where the stage fills the surface.

### Decisions

| Decision | Choice | Reason |
|---|---|---|
| Where the Showcase_Definition lives | `src/pwa/showcase.ts`, pure data plus two pure helpers (`showcaseFileName`, `showcaseScreenshots`), with `import type` only from `src/core/` | `manifest.ts` must derive its `screenshots` from it (criterion 1.5) and `vite.config.ts` imports `manifest.ts`, so it has to be importable by Vite's config loader and by tests without Node APIs. Nothing in `src/` app code imports it, so it never reaches the bundle. Scripts may import `src/`; `src/` never imports `scripts/` (criterion 5.16). |
| Template geometry | `scripts/screenshots/layouts.ts`, keyed by a `ShowcaseLayoutId` declared in `showcase.ts` | Geometry is render-time detail the manifest does not need; a `Record<ShowcaseLayoutId, …>` makes `tsc` reject a missing layout. |
| Template files | Two HTML files, `scripts/screenshots/wide.html` and `narrow.html`, holding the theme CSS and one `<!--showcase-->` marker; a pure `buildShowcaseHtml` fills the marker with absolutely positioned boxes from the layout | One look per Form_Factor, geometry as data that a pure checker can verify (criteria 3.2, 3.5 to 3.7). |
| Capture source | `dist/` served by the Render_Script's own Capture_Server (`node:http`, `127.0.0.1`, port 0) | Criterion 5.3; no extra process; the Production_Build is what users install. |
| Service worker during capture | The Capture_Server answers 404 for `sw.js` | `127.0.0.1` is a secure context, so the build would register the worker and show the Offline_Ready_Notice at an unpredictable moment (criterion 2.5). A failed registration is ignored by the app (tech rule), so the app code is unchanged. |
| Chrome driver | CDP over one browser-level WebSocket with flat sessions (`Target.attachToTarget { flatten: true }`) | Decision 12: Node built-ins only. One socket, no HTTP discovery call; `fetch` is not needed. |
| Chrome start | `--headless=new --remote-debugging-port=0 --user-data-dir=<temp>`; read `<temp>/DevToolsActivePort` | Port 0 avoids collisions; the file gives the port and the browser socket path without parsing stderr. |
| User interactions | `Input.dispatchMouseEvent` for clicks, hover, and wheel scrolling at element centres; no synthetic `el.click()` | Criterion 2.3 (user-equivalent); a real click carries the user activation that `requestFullscreen` needs for W3. |
| Fresh app state per screenshot | Before each App_State: set the viewport, `Storage.clearDataForOrigin` (local storage), then navigate to `./?action=sample` | Every capture starts from the same state; ratio and selection never leak between screenshots. |
| Settled frame proof | Wait 1600 ms after the last interaction, then capture twice 300 ms apart and require byte-equal PNGs (up to three attempts) | Criterion 5.8 needs at least 1500 ms; equal frames show nothing is animating (no entrance, no caret blink, no hover fade). |
| Capture resolution | App_Captures at device pixel ratio 2 (criterion 5.7); every capture is shown at an output scale `k` (output px per CSS px) with `1 ≤ 2 / k ≤ 2`, cropped by its slot box | Criterion 3.7 allows at most a 2× downscale from device pixels, which means app UI appears at no less than its CSS size. Captures are cropped (app window bleeding off an edge) instead of shrunk. |
| Composition | Render the filled template in the same Chrome page with `Page.setDocumentContent`, captures embedded as `data:image/png;base64` URLs, viewport set to the exact output size at device pixel ratio 1, then `Page.captureScreenshot` with a full clip | Exact 1280x720 or 750x1334 output with no resampling of the final image; no network request (criterion 3.1). |
| Image format | `SHOWCASE_FORMAT: 'png' \| 'jpeg'` in `showcase.ts`, `'png'` now. Captures stay PNG; only the final composition uses the format (JPEG at quality 85). When `'png'` and any file exceeds 1 MiB, the run fails with the one-line switch to make | Decision 13 (whole set, one type). The script never edits source files; the manifest and the files change together because both derive from the constant. |
| Writing the set | Stage all files in `<repo>/.screenshots-staging-<pid>/`, check them, then swap directories by `rename` (old set moved aside, new set moved in, old set deleted) | Criterion 5.12 (nothing changes on failure) and 1.6 (stale files such as the placeholders disappear with the old directory). Staging outside `public/` keeps a crashed run's leftovers out of the build. |
| Shared Chrome lookup | Move `findChrome` from `render-og-image.ts` to `scripts/chromePath.ts` and import it in both scripts | Criterion 5.4 requires the same lookup; one copy keeps it the same. No behaviour change for `render:og-image`. |
| `generate-pwa-assets` | Drop the two screenshot assets and `keepExisting`; export `ASSETS` and run `main()` only when invoked directly | Criteria 8.1, 8.2; the export lets a test check that no asset path is under `screenshots/`. |
| Precache exclusion | `globIgnores: ['og-image.png', 'screenshots/**']` and a `checkBuild` rule that rejects any precache URL under `screenshots/` or equal to `og-image.png` | Criteria 7.1, 7.4; the rule catches a future config edit that brings them back. |
| Description length unit | Unicode code points (`[...text].length`) | The App_Description is ASCII, so code points equal UTF-16 units and visible characters; the rule stays meaningful if non-ASCII text is added. |

## Architecture

```mermaid
flowchart TB
  subgraph src["src/ (pure data, no Node APIs)"]
    SHOW["pwa/showcase.ts<br/>SHOWCASE · SHOWCASE_FORMAT · showcaseScreenshots"]
    MAN["pwa/manifest.ts<br/>MANIFEST.screenshots = showcaseScreenshots()<br/>APP_DESCRIPTION (297 chars)"]
    CON["core/contrast.ts (unchanged)"]
  end
  VC["vite.config.ts<br/>globIgnores + screenshots/**"]
  subgraph pure["scripts/ pure modules"]
    IMG["imageSize.ts<br/>readImageSize"]
    RULES["screenshotRules.ts<br/>checkScreenshots"]
    CHK["check-pwa-build.ts<br/>checkBuild (+ screenshots, precache exclusion, description)"]
    PNG["png.ts<br/>+ encodePngHeader"]
    LAY["screenshots/layouts.ts<br/>LAYOUTS"]
    COMP["screenshots/composition.ts<br/>checkComposition · placeImage · buildShowcaseHtml · checkTextFit"]
    PLAN["screenshots/appStates.ts<br/>planCapture · CLEAN_CHECK_SOURCE · TEXT_MEASURE_SOURCE"]
    PATH["screenshots/server.ts<br/>resolveRequestPath · handleRequest"]
    DAP["screenshots/chrome.ts<br/>parseDevToolsActivePort · chromeArgs"]
  end
  subgraph io["scripts/ I/O modules (never run by tests against real Chrome or ports)"]
    SRV["server.ts<br/>startCaptureServer (node:http)"]
    CHR["chrome.ts<br/>launchChrome (child_process, temp profile)"]
    CDP["screenshots/cdp.ts<br/>connectCdp (WebSocket injected)"]
    PAGE["screenshots/page.ts<br/>createPage (CDP commands)"]
    WR["screenshots/writeSet.ts<br/>replaceDirectory"]
    FIND["chromePath.ts<br/>findChrome"]
    CLI["render-screenshots.ts<br/>main"]
    OG["render-og-image.ts"]
  end
  TPL["screenshots/wide.html · narrow.html"]
  SHOW --> MAN --> VC
  SHOW --> CLI
  SHOW --> LAY
  RULES --> IMG
  CHK --> RULES
  COMP --> CON
  COMP --> LAY
  CLI --> PLAN & COMP & RULES & IMG & SRV & CHR & CDP & PAGE & WR & FIND & TPL
  SRV --> PATH
  CHR --> DAP
  OG --> FIND
```

### Module boundaries

- `src/pwa/showcase.ts` and `src/pwa/manifest.ts`: pure data and pure functions; `import type` only from `src/core/` (`AspectRatioId`, `PanelId`, `SceneTemplate`). No `node:` import, so `vite.config.ts` and jsdom tests load them.
- Pure script modules (`imageSize.ts`, `screenshotRules.ts`, `check-pwa-build.ts#checkBuild`, `screenshots/composition.ts`, `screenshots/layouts.ts`, `screenshots/appStates.ts`, `resolveRequestPath`/`handleRequest` in `server.ts`, `parseDevToolsActivePort`/`chromeArgs` in `chrome.ts`): no file system, clock, network, or process access. `resolveRequestPath` uses `node:path` string functions only.
- I/O modules take their effects as parameters where a test needs to fake them: `connectCdp` takes a `WebSocket` constructor, `replaceDirectory` takes a small `FsOps` object, `handleRequest` takes a `stat`/`read` pair. Only `scripts/render-screenshots.ts#main` wires the real ones.
- `src/` never imports `scripts/`. No test launches Chrome, opens a port, or runs `render-screenshots.ts` (criterion 8.8).

### Render run

```mermaid
sequenceDiagram
  participant CLI as render-screenshots main
  participant SRV as Capture_Server (127.0.0.1:0)
  participant CH as headless Chrome (temp profile)
  participant PG as CDP page session
  participant FS as public/screenshots
  CLI->>CLI: dist/index.html exists? else exit 1 "run pnpm build first"
  CLI->>CLI: findChrome() else exit 1 naming CHROME_PATH
  CLI->>CLI: checkComposition(LAYOUTS, nominal sizes) (static rules)
  CLI->>SRV: startCaptureServer(dist, { blocked: ['sw.js'] })
  CLI->>CH: spawn --headless=new --remote-debugging-port=0 --user-data-dir=tmp
  CLI->>CH: read tmp/DevToolsActivePort → ws://127.0.0.1:port/devtools/browser/id
  CLI->>PG: Target.createTarget + attachToTarget(flatten) → sessionId; Page.enable, Runtime.enable
  loop each Showcase_Screenshot, each App_State
    PG->>PG: setDeviceMetricsOverride(captureViewport: 1280x800, 1280x720 for W3, or 390x844; dpr 2), setEmulatedMedia(reduced motion: no-preference)
    PG->>CH: Storage.clearDataForOrigin(origin, local_storage); Page.navigate(origin/?action=sample)
    PG->>SRV: GET / , assets, manifest (sw.js → 404)
    PG->>PG: planCapture(state) steps: wait-for, clicks, wheel, hover, blur
    PG->>PG: wait 1600 ms; CLEAN_CHECK_SOURCE → violations? exit 1
    PG->>PG: captureScreenshot(clip) ×2, 300 ms apart, equal bytes
  end
  loop each Showcase_Screenshot
    CLI->>CLI: checkComposition(layout, real capture sizes); buildShowcaseHtml(template, input)
    PG->>PG: setDeviceMetricsOverride(output size, dpr 1); setDocumentContent(html); await images and fonts
    PG->>PG: TEXT_MEASURE_SOURCE → checkTextFit → exit 1 on overflow or > 2 lines
    PG->>PG: captureScreenshot(full clip, SHOWCASE_FORMAT)
    CLI->>CLI: readImageSize = output size and format?
  end
  CLI->>CLI: checkScreenshots(showcaseScreenshots(), staged bytes) → problems? exit 1 (+ JPEG hint)
  CLI->>FS: replaceDirectory(public/screenshots, staged files)
  CLI->>CH: Browser.close (kill after 5 s); delete temp profile
  CLI->>SRV: close
  CLI->>CLI: print "<file> <w>x<h> <KB>", exit 0
```

Every exit path (success, failure, `SIGINT`) runs the same `finally` chain: close the CDP socket, close Chrome (CDP `Browser.close`, then `SIGKILL` after 5 s), delete the Capture_Profile (`rm -r` with retries for Windows file locks), close the Capture_Server, and delete the staging directory if it still exists.

### Capture plan per Showcase_Screenshot

| # | Viewport | Steps after load (all clicks are mouse events at the element centre) | Capture target |
|---|---|---|---|
| W1 | 1280x800 | ratio 16:9; pause if playing; wheel-reveal and click the first `big-number` row; park pointer on `.sb-brand`; blur | `frame` (whole viewport) |
| W2 | 1280x800 | four App_States, one per template in the order `big-number`, `quote`, `timeline`, `keyword-highlight`; each: ratio 16:9; pause if playing; reveal and click the template's first row; park; blur | `stage` ×4 (`.sb-player__screen`) |
| W3 | 1280x720 (`PRESENT_VIEWPORT`) | ratio 16:9; pause if playing; reveal and click the first `quote` row; click `.sb-present-button`; wait for `.sb-present`; hover `.sb-present__position` | `surface` (`.sb-present`) |
| W4 | 1280x800 | ratio 16:9; pause if playing; wait for `[data-panel="download"] .sb-export-panel`; park; blur | `frame` |
| N1 | 390x844 | tab Preview; ratio 9:16; pause if playing; tab Scenes; reveal and click the first `big-number` row; tab Preview; park; blur | `frame` |
| N2 | 390x844 | tab Preview; ratio 9:16; pause if playing; tab Scenes; expect list `scrollTop` 0; park; blur | `frame` |
| N3 | 390x844 | tab Preview; ratio 9:16; pause if playing; tab Download; park; blur | `frame` |

Each W2 Stage_Frame capture is its own App_State (fresh load), so the four tiles are independent. "Park" moves the pointer to the centre of `.sb-brand`, so no row or button shows a hover style. In W3 the pointer stays over the Presenter_Controls, which keeps them shown indefinitely (presenter-mode criterion 7.4) while the stage settles.

## Components and Interfaces

### `src/pwa/showcase.ts` (new): Showcase_Definition

```ts
import type { AspectRatioId } from '../core/aspectRatio.ts';
import type { PanelId } from '../core/panelState.ts';
import type { SceneTemplate } from '../core/types.ts';
import type { ManifestScreenshot } from './manifest.ts';

export type FormFactor = 'wide' | 'narrow';
export type ShowcaseFormat = 'png' | 'jpeg';

/** Decision 13: the whole set uses one format. Switch to 'jpeg' when a PNG exceeds 1 MiB. */
export const SHOWCASE_FORMAT: ShowcaseFormat = 'png';

export const FORM_FACTOR_SIZE: Readonly<Record<FormFactor, { width: number; height: number }>> = {
  wide: { width: 1280, height: 720 },
  narrow: { width: 750, height: 1334 },
};

/** CSS viewport per Form_Factor for App_Captures (criterion 5.7). */
export const CAPTURE_VIEWPORT: Readonly<Record<FormFactor, { width: number; height: number; dpr: 2; mobile: boolean }>> = {
  wide: { width: 1280, height: 800, dpr: 2, mobile: false },
  narrow: { width: 390, height: 844, dpr: 2, mobile: true },
};

/** W3 (a wide App_State with present: true): a 16:9 screen, so the presentation has no letterbox (criterion 5.7). */
export const PRESENT_VIEWPORT = { width: 1280, height: 720, dpr: 2, mobile: false };
/** PRESENT_VIEWPORT for a wide presentation, else CAPTURE_VIEWPORT[form]. */
export function captureViewport(state: Pick<AppState, 'present'>, form: FormFactor): { width: number; height: number; dpr: 2; mobile: boolean };

export type ShowcaseLayoutId = 'wide-hero' | 'wide-grid' | 'wide-present' | 'narrow-phone';
export type CaptureTarget = 'frame' | 'stage' | 'surface';

export interface AppState {
  /** Expected `data-layout` of `.sb-app`. */
  layout: 'wide' | 'compact';
  ratio: AspectRatioId;
  /** Compact: the tab shown at capture time. Wide: a Panel that must be in view. */
  panel?: PanelId;
  /** Select the first Scene of this template in the scene list. */
  select?: SceneTemplate;
  /** Open Presenter_Mode with the Present button. */
  present?: boolean;
  /** Require the scene list scroll region at scrollTop 0. */
  listAtTop?: boolean;
  capture: CaptureTarget;
}

export interface ShowcaseEntry {
  id: 'W1' | 'W2' | 'W3' | 'W4' | 'N1' | 'N2' | 'N3';
  /** File name without extension, e.g. 'wide-1-instant'. */
  name: string;
  formFactor: FormFactor;
  label: string;
  headline: string;
  subline: string;
  /** Showcase_Template file under scripts/screenshots/. */
  template: 'wide.html' | 'narrow.html';
  layout: ShowcaseLayoutId;
  /** One App_State per capture slot of the layout, in slot order. */
  captures: readonly AppState[];
}

/** Wide_Set first, then Narrow_Set, each in the order of criteria 2.1 and 2.2. */
export const SHOWCASE: readonly ShowcaseEntry[];

/** `${name}.png` or `${name}.jpg`. */
export function showcaseFileName(entry: ShowcaseEntry, format?: ShowcaseFormat): string;

/** The manifest `screenshots` list: src `./screenshots/<file>`, sizes, type, form_factor, label. */
export function showcaseScreenshots(format?: ShowcaseFormat): ManifestScreenshot[];
```

`manifest.ts` changes `screenshots: [...]` to `screenshots: showcaseScreenshots()` and `APP_DESCRIPTION` to the text of criterion 4.4. `showcase.ts` imports only the `ManifestScreenshot` type from `manifest.ts`, so the two modules have no runtime cycle.

### `src/pwa/manifest.ts`, `index.html`, `vite.config.ts` (changed)

- `APP_DESCRIPTION` becomes the 297-character text of criterion 4.4 (first sentence 136 characters). The doc comment keeps "Identical to `<meta name="description">` in index.html".
- `index.html`: `content` of `<meta name="description">`, `og:description`, and `twitter:description` set to the same text. `og:title`, `twitter:title`, both `image:alt` tags, and `<title>` unchanged (criterion 4.6).
- `vite.config.ts`: `globIgnores: ['og-image.png', 'screenshots/**']` with the comment "Only crawlers and the install dialog fetch these; keep them out of the offline cache."

### `scripts/png.ts` (changed)

```ts
/** PNG signature followed by the IHDR chunk (8-bit RGBA, no interlace). Used by encodePng. */
export function encodePngHeader(width: number, height: number): Buffer;
```

`encodePng` builds its output as `encodePngHeader(...)` + IDAT + IEND, byte-identical to today (the existing `png.test.ts` cases and the committed icons stay valid). Tests and fixtures use `encodePngHeader` to make header-only PNGs of any size cheaply.

### `scripts/imageSize.ts` (new): Image_Size_Reader

```ts
export type ImageType = 'image/png' | 'image/jpeg';
export type ImageInfo = { format: ImageType; width: number; height: number } | { format: 'unknown' };

/** Never throws; reads only the header bytes. */
export function readImageSize(bytes: Uint8Array): ImageInfo;
```

- PNG: the 8-byte signature, then a chunk whose type at bytes 12 to 15 is `IHDR`; width and height are big-endian `uint32` at 16 and 20. Fewer than 24 bytes, a different first chunk, or a zero side gives `unknown`.
- JPEG: `FF D8`, then a segment walk from offset 2: skip `FF` fill bytes; markers `D0` to `D7`, `01`, and `D8` have no length; any other marker has a big-endian length of at least 2. The first start-of-frame marker (`C0` to `C3`, `C5` to `C7`, `C9` to `CB`, `CD` to `CF`) gives height at +5 and width at +7 from the marker byte `FF`. `D9` (end of image), `DA` (start of scan) before a frame header, a length running past the end, or a zero side gives `unknown`.

### `scripts/screenshotRules.ts` (new): Screenshot_Checker

```ts
export const MIN_SIDE = 320;
export const MAX_SIDE = 3840;
export const MAX_SIDE_RATIO_TENTHS = 23; // long side ≤ 2.3 × short side, compared as long × 10 ≤ short × 23
export const MAX_PER_FORM_FACTOR = 8;
export const MAX_SCREENSHOT_BYTES = 1_048_576;

export type ScreenshotRule =
  | 'not-a-list' | 'entry' | 'form-factor' | 'type' | 'label' | 'src'
  | 'missing-file' | 'format' | 'sizes' | 'size-range' | 'side-ratio'
  | 'same-ratio' | 'count' | 'form-factor-missing' | 'duplicate-label' | 'duplicate-src' | 'file-size';

export interface ScreenshotProblem {
  /** The entry's `src` when it is a non-empty string, `#<index>` otherwise, or the form factor for 'form-factor-missing'. */
  subject: string;
  rule: ScreenshotRule;
  message: string;
}

/** Relative, no scheme, no leading '/', no '\\', no '..' segment, no query or fragment. */
export function isBaseRelativeUrl(url: string): boolean;
/** './screenshots/a.png' → 'screenshots/a.png'. */
export function filePathOf(src: string): string;
/** 'WxH' with positive integers, else null. */
export function parseSizes(sizes: unknown): { width: number; height: number } | null;

/**
 * Pure and total: `entries` is the untrusted `screenshots` value of a manifest; `files`
 * maps paths relative to the base (no leading './') to bytes.
 */
export function checkScreenshots(entries: unknown, files: ReadonlyMap<string, Uint8Array>): ScreenshotProblem[];

/** `screenshot <subject>: [<rule>] <message>`. */
export function formatScreenshotProblem(p: ScreenshotProblem): string;
```

The rule table is in Data Models. The checker also exports `checkDescription(description: unknown): string[]` (missing, empty or whitespace, or more than 324 code points), used by `checkBuild` and the tests.

### `scripts/check-pwa-build.ts` (changed): Build_Checker

`checkBuild(files)` keeps every existing check, message, and order (criterion 7.7) and appends, in this order:

1. **Precache exclusion** (criterion 7.4): for each distinct normalised precache URL (leading `./` dropped) that starts with `screenshots/` or equals `og-image.png`: `sw.js: precached but excluded from the App_Shell: <url>`.
2. **Description** (criterion 7.5): `manifest.webmanifest: ` + each message of `checkDescription(parsed.description)`.
3. **Screenshots** (criterion 7.3): `manifest.webmanifest: ` + `formatScreenshotProblem(p)` for each problem of `checkScreenshots(parsed.screenshots, bytes)`, where `bytes` is `files` with string values encoded as UTF-8.

Rules 2 and 3 run only when the manifest parsed as a JSON object (the existing "not valid JSON" message covers the rest). The module comment lists the new checks.

### `scripts/chromePath.ts` (new) and `scripts/render-og-image.ts` (changed)

```ts
export const CHROME_CANDIDATES: readonly string[]; // macOS, /usr/bin/google-chrome, /usr/bin/chromium, Windows
export function findChrome(env: { CHROME_PATH?: string }, exists: (p: string) => boolean): string | null;
```

`render-og-image.ts` calls `findChrome(process.env, existsSync)` and keeps its message and exit behaviour.

### `scripts/screenshots/server.ts` (new): Capture_Server

```ts
export type Resolution = { kind: 'file'; path: string } | { kind: 'not-found' };

/**
 * Maps a raw request target to a file under `root` (absolute). Pure (node:path only).
 * Steps: drop '?…' and '#…'; percent-decode (failure → not-found); reject a path that
 * does not start with '/', starts with '//', or contains '\\', '\0', or ':'; reject any
 * '.' or '..' segment; '/' → 'index.html'; join; reject unless `relative(root, p)` is
 * non-empty, not absolute, and does not start with '..'.
 */
export function resolveRequestPath(root: string, target: string): Resolution;

export interface ServedFile { status: 200 | 404; contentType: string; body: Uint8Array | null }
export interface FileAccess { isFile(path: string): Promise<boolean>; read(path: string): Promise<Uint8Array> }

/** GET and HEAD only (others 404); blocked names (e.g. 'sw.js') 404; content type by extension. */
export function handleRequest(
  root: string, method: string, target: string, access: FileAccess, blocked: ReadonlySet<string>,
): Promise<ServedFile>;

export interface CaptureServer { origin: string; close(): Promise<void> }
/** Binds 127.0.0.1 on port 0; `Cache-Control: no-store`; close() also ends open connections. */
export function startCaptureServer(root: string, options: { blocked: readonly string[] }): Promise<CaptureServer>;
```

Content types: `.html` `text/html; charset=utf-8`, `.js` `text/javascript`, `.css` `text/css`, `.webmanifest` `application/manifest+json`, `.json` `application/json`, `.png` `image/png`, `.jpg` `image/jpeg`, `.svg` `image/svg+xml`, `.txt` `text/plain`, other `application/octet-stream`. Directory requests other than `/` and missing files are 404 (no SPA fallback is needed: every navigation is `/?action=sample`).

### `scripts/screenshots/chrome.ts` (new)

```ts
/** First line: port (1..65535); second line: '/devtools/browser/<id>'. Null on anything else. */
export function parseDevToolsActivePort(text: string): { port: number; path: string } | null;

/** Fixed flags plus the profile directory; first page about:blank. */
export function chromeArgs(profileDir: string): string[];

export interface ChromeProcess { browserUrl: string; profileDir: string; close(): Promise<void> }
/** Creates the Capture_Profile (mkdtemp in os.tmpdir()), spawns Chrome, polls DevToolsActivePort every 50 ms for 15 s. */
export function launchChrome(executable: string): Promise<ChromeProcess>;
```

`chromeArgs` returns `--headless=new`, `--remote-debugging-port=0`, `--user-data-dir=<dir>`, `--no-first-run`, `--no-default-browser-check`, `--disable-extensions`, `--disable-background-networking`, `--disable-component-update`, `--disable-sync`, `--disable-default-apps`, `--hide-scrollbars`, `--mute-audio`, `--force-color-profile=srgb`, `about:blank`. `close()` sends nothing itself; the caller closes the browser over CDP first, then `close()` waits up to 5 s for exit, kills, and removes `profileDir` (`rm` recursive, force, 5 retries).

### `scripts/screenshots/cdp.ts` (new): CDP client

```ts
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: (event: { data?: unknown }) => void): void;
}
export type WebSocketFactory = (url: string) => WebSocketLike;

export class CdpError extends Error { constructor(readonly method: string, message: string); }

export interface CdpClient {
  send<T = unknown>(method: string, params?: Record<string, unknown>, sessionId?: string): Promise<T>;
  /** Subscribe to an event; returns an unsubscribe function. */
  on(method: string, handler: (params: unknown, sessionId: string | undefined) => void): () => void;
  waitForEvent<T = unknown>(method: string, options: { sessionId?: string; timeoutMs: number }): Promise<T>;
  close(): void;
}

export function connectCdp(
  url: string,
  options?: { createSocket?: WebSocketFactory; commandTimeoutMs?: number },
): Promise<CdpClient>;
```

Messages are `{ id, method, params, sessionId? }`; responses are matched by `id`; `{ error }` rejects with `CdpError(method, error.message)`; events (no `id`) go to subscribers with their `sessionId`. Each command times out after `commandTimeoutMs` (default 30 s). A socket `close` or `error` rejects every pending command with "Chrome closed the DevTools connection". The default factory is `(url) => new WebSocket(url)` (Node's global).

### `scripts/screenshots/page.ts` (new): page helpers

```ts
export interface Rect { x: number; y: number; width: number; height: number }

export interface CapturePage {
  setViewport(v: { width: number; height: number; dpr: number; mobile: boolean }): Promise<void>;
  clearLocalStorage(origin: string): Promise<void>;
  navigate(url: string): Promise<void>;                 // resolves on Page.loadEventFired
  evaluate<T>(expression: string): Promise<T>;          // returnByValue, awaitPromise; throws on exceptionDetails
  waitFor(selector: string, label: string, timeoutMs?: number): Promise<void>; // default 10 000 ms, polls every 100 ms
  rect(selector: string): Promise<Rect | null>;         // getBoundingClientRect, null when missing or zero-sized
  click(selector: string, label: string): Promise<void>; // mouseMoved, mousePressed, mouseReleased at the centre
  hover(selector: string, label: string): Promise<void>;
  wheel(selector: string, deltaY: number): Promise<void>;
  capture(clip: Rect, format: 'png' | 'jpeg', quality?: number): Promise<Uint8Array>;
  setContent(html: string): Promise<void>;              // Page.setDocumentContent on the main frame
}

export function createPage(cdp: CdpClient, sessionId: string): CapturePage;
```

CDP commands used: `Target.createTarget`, `Target.attachToTarget` (`flatten: true`), `Page.enable`, `Runtime.enable`, `Page.navigate`, `Page.getFrameTree`, `Page.setDocumentContent`, `Page.captureScreenshot` (`clip` with `scale: 1`, `captureBeyondViewport: false`, `fromSurface: true`), `Emulation.setDeviceMetricsOverride` (`width`, `height`, `deviceScaleFactor`, `mobile`, `screenWidth`, `screenHeight` equal to the viewport, so fullscreen keeps the same size), `Emulation.setEmulatedMedia` (`prefers-reduced-motion: no-preference`), `Storage.clearDataForOrigin` (`local_storage`), `Input.dispatchMouseEvent`, `Runtime.evaluate`, `Browser.close` ([Chrome DevTools Protocol reference](https://chromedevtools.github.io/devtools-protocol/)). `click` and `hover` fail with the label when the element is missing or zero-sized after `waitFor`. Clips are rounded outward to half CSS pixels, so the PNG is exactly `2 × width` by `2 × height` device pixels.

### `scripts/screenshots/appStates.ts` (new): capture planner

```ts
export type Step =
  | { kind: 'viewport'; form: FormFactor }
  | { kind: 'reset-and-open' }                                   // clear local storage, navigate to ./?action=sample
  | { kind: 'wait-for'; selector: string; label: string }
  | { kind: 'click'; selector: string; label: string; skipIf?: string; optional?: boolean }
  | { kind: 'reveal'; selector: string; label: string }          // wheel its scroll region until fully visible (≤ 20 wheels)
  | { kind: 'hover'; selector: string; label: string }
  | { kind: 'park' }                                             // hover '.sb-brand'
  | { kind: 'blur' }                                             // document.activeElement.blur()
  | { kind: 'settle' }                                           // SETTLE_WAIT_MS
  | { kind: 'clean-check'; expect: CleanExpectation }
  | { kind: 'capture'; target: CaptureTarget };

export interface CleanExpectation {
  layout: 'wide' | 'compact';
  ratio: AspectRatioId;
  presenting: boolean;
  panel?: PanelId;
  listAtTop?: boolean;
}

export const SETTLE_WAIT_MS = 1600;
export const STABLE_GAP_MS = 300;
export const STABLE_ATTEMPTS = 3;

export function planCapture(state: AppState, form: FormFactor): Step[];
export const CAPTURE_SELECTOR: Readonly<Record<CaptureTarget, string>>; // frame: ':root', stage: '.sb-player__screen', surface: '.sb-present'

/** Plain JavaScript body run as `new Function('expect', source)` in the page; returns string[] violations. */
export const CLEAN_CHECK_SOURCE: string;
/** Plain JavaScript body returning TextMeasure[] for '.headline' and '.subline'. */
export const TEXT_MEASURE_SOURCE: string;
```

`planCapture` emits the prefix `viewport`, `reset-and-open`, `wait-for .sb-app[data-layout=…]`, `wait-for .sb-list__item`, `click .sb-install__dismiss (optional)`, then the per-state steps of the capture plan table, then `settle`, `clean-check`, `capture`. Every interactive step carries a label naming the element ("Scene row (quote)", "Present button", "Download tab").

`CLEAN_CHECK_SOURCE` reports a violation for each of: `[data-testid="scene-view"]` present (Fallback_View, criterion 5.9); no `canvas.sb-stage-canvas`; `.sb-player__empty`; `.sb-play-button[aria-label="Pause"]` (playing); `.sb-install`, `.sb-ios-row`, `.sb-toast`, `.sb-dialog__title`, any child of `.sb-notice-area`, `.sb-export-panel__unsupported`; an element matching `:focus-visible`; an active element that is a `textarea`, `input`, or `[contenteditable]`; `.sb-app` `data-layout` different from `expect.layout`; the checked ratio option different from `expect.ratio`; compact and `#sb-tab-<panel>` not `aria-selected="true"`; `presenting` and no `.sb-present[data-controls="shown"]`; `listAtTop` and `.sb-list__rows` `scrollTop ≠ 0`. It is a string of plain JavaScript (no imports, no TypeScript helpers), so the same text runs in Chrome and in a jsdom test via `new Function`.

### `scripts/screenshots/layouts.ts` (new) and `composition.ts` (new)

```ts
export interface Rect { x: number; y: number; width: number; height: number }
export type Anchor = { x: 'left' | 'center' | 'right'; y: 'top' | 'center' | 'bottom' };
export interface TextStyle { fontPx: number; lineHeight: number; color: string }
export interface CaptureSlot { box: Rect; scale: number; anchor: Anchor; frame: 'window' | 'phone' | 'none' }

export interface CompositionLayout {
  form: FormFactor;
  margin: number;           // 48 wide, 56 narrow
  brand: Rect;
  text: Rect;               // holds the headline then the subline
  headline: TextStyle;
  subline: TextStyle;
  /** Worst-case colour behind the text box (base #121110 with at most 20% accent glow). */
  textBackdrop: string;
  slots: readonly CaptureSlot[];
}

export const LAYOUTS: Readonly<Record<ShowcaseLayoutId, CompositionLayout>>;
export const TEXT_BACKDROP = '#412919'; // #121110 blended 20% toward #ff8a3d
export const MIN_CAPTURE_AREA = 0.45;
export const MIN_FONT: Readonly<Record<FormFactor, { headline: number; subline: number }>>; // 48/24, 64/32

export interface CaptureSize { width: number; height: number; dpr: number } // device pixels of the PNG
export type CompositionRule =
  | 'margin' | 'font-size' | 'contrast' | 'slot-count' | 'slot-bounds' | 'slot-fill'
  | 'scale' | 'overlap' | 'area';
export interface CompositionProblem { rule: CompositionRule; subject: string; message: string }

/** Pure; checks criteria 3.2, 3.3, 3.5, 3.6, 3.7 for one layout and its captures. */
export function checkComposition(layout: CompositionLayout, captures: readonly CaptureSize[]): CompositionProblem[];

/** Displayed image size and offset inside its slot box (offsets ≤ 0 crop). */
export function placeImage(slot: CaptureSlot, capture: CaptureSize): { width: number; height: number; left: number; top: number };

export interface CompositionInput {
  entry: ShowcaseEntry; layout: CompositionLayout;
  captures: readonly { size: CaptureSize; png: Uint8Array }[];
}
/** Replaces the single `<!--showcase-->` marker; escapes & < > " ' in texts; throws when the marker count ≠ 1. */
export function buildShowcaseHtml(template: string, input: CompositionInput): string;

export interface TextMeasure { role: 'headline' | 'subline'; fontPx: number; lines: number; overflows: boolean }
/** Problems for > 2 lines, overflow of the text box, or a computed font below MIN_FONT. */
export function checkTextFit(form: FormFactor, measures: readonly TextMeasure[]): string[];
```

`buildShowcaseHtml` emits, in output pixels: a `.brand` box (inline play-mark SVG and the word "SceneBeat"), a `.text` box containing `<h1 class="headline">` and `<p class="subline">`, and one `.capture` box per slot with `overflow: hidden`, a `data-frame` attribute, and an `<img>` sized and offset by `placeImage`. `TEXT_MEASURE_SOURCE` counts lines as the distinct rounded `top` values of `Range.getClientRects()` over each element's text, reads `getComputedStyle(el).fontSize`, and sets `overflows` when the `.text` box's `scrollHeight` or `scrollWidth` exceeds its client size by more than 0.5 px.

### Showcase_Templates `scripts/screenshots/wide.html`, `narrow.html` (new)

Static HTML documents sized `1280x720` or `750x1334` with `overflow: hidden`, the og-image palette (`--bg #121110`, ink `#f4f0e8` for the Headline, muted `#a8a196` for the Subline, accent `#ff8a3d`), the faint 48 px grid, and two radial glows (orange peak 30%, blue peak 14%) centred behind the capture area, so that the glow behind the text box stays at or below 20% (the `TEXT_BACKDROP` assumption; contrast 5.27:1 for the Subline and 11.87:1 for the Headline). Font stack: `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Noto Sans', 'Helvetica Neue', Arial, sans-serif` (no `Inter`, no `@font-face`, no `@import`, no `http:` or `https:` URL; images arrive as `data:` URLs). `.capture[data-frame="window"]`: 14 px top-left radius, 1 px `#2f2c29` border, shadow `0 30px 60px rgba(0,0,0,.55)`; `phone`: 40 px radius on the top corners. Text weights: Headline 800 with `letter-spacing: -0.03em`, Subline 400.

### `scripts/screenshots/writeSet.ts` (new)

```ts
export interface FsOps {
  mkdir(path: string): Promise<void>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  rm(path: string): Promise<void>;          // recursive, force
  exists(path: string): Promise<boolean>;
}

/**
 * Writes `files` into `staging`, then: rename target → old (when target exists),
 * rename staging → target, rm old. If the second rename fails, rename old → target
 * and rethrow. On any failure the target directory holds exactly its previous files.
 */
export function replaceDirectory(target: string, files: ReadonlyMap<string, Uint8Array>, dirs: { staging: string; old: string }, fs: FsOps): Promise<void>;
```

`main` passes `node:fs/promises` operations and the directories `<repo>/.screenshots-staging-<pid>` and `<repo>/.screenshots-old-<pid>`; `.gitignore` gains `.screenshots-*/`.

### `scripts/render-screenshots.ts` (new): Render_Script CLI

```ts
export interface RenderOptions {
  /** Repository root; defaults to the parent of scripts/. Tests pass a temp directory. */
  root?: string;
  env?: { CHROME_PATH?: string };
}
export async function main(argv: string[], options?: RenderOptions): Promise<number>;
```

Order of work, each failure printing one line naming the Showcase_Screenshot id and file (and the element label where relevant) and returning 1:

1. `dist/index.html` missing → "dist/index.html not found. Run `pnpm build` first." (criterion 5.2).
2. `findChrome` null → "Chrome not found. Set CHROME_PATH to the Chrome executable." (criterion 5.4).
3. `checkComposition` for every entry with nominal capture sizes (viewport or nominal Stage_Frame `428x241`) → static layout problems.
4. Server, Chrome, CDP session; captures per the plan (criteria 5.5 to 5.9).
5. Per entry: `checkComposition` with the real capture sizes, `buildShowcaseHtml`, `setContent`, wait for `document.fonts.ready` and every `img.decode()`, `checkTextFit` (criterion 5.11), capture, `readImageSize` equals the Form_Factor size and `SHOWCASE_FORMAT` (criterion 5.10).
6. `checkScreenshots(showcaseScreenshots(), staged)` (criterion 5.12); when the only failures are `file-size` and the format is PNG, the message ends with "Set SHOWCASE_FORMAT to 'jpeg' in src/pwa/showcase.ts and run again."
7. `replaceDirectory`, then print `public/screenshots/<file> <w>x<h> <n> KB` per file and return 0 (criterion 5.13).

The file ends with the same `invokedDirectly` guard as `check-pwa-build.ts`, so importing it in a test does nothing.

### `scripts/generate-pwa-assets.ts` (changed)

Remove the two screenshot entries and the `keepExisting` field and branch; update the header comment ("favicon, app icons, and Apple touch icon"); `export const ASSETS`; wrap `main()` in the `invokedDirectly` guard.

### `package.json`, README, steering (changed)

- `"render:screenshots": "tsx scripts/render-screenshots.ts"`. No dependency changes.
- README "Screenshots" paragraph: "`pnpm build && pnpm render:screenshots` renders the install-dialog screenshots from the built app with headless Chrome (set `CHROME_PATH` if needed) and replaces `public/screenshots/`; commit the result. `generate:pwa-assets` no longer writes screenshots." The `generate:pwa-assets` command comment drops "placeholder screenshots". Manual checklist item 2 notes screenshots are not in Cache Storage.
- Steering updates of criterion 9.3 (see Migration plan).

## Data Models

### Showcase_Definition content

| id | name | form | layout | captures | label |
|---|---|---|---|---|---|
| W1 | `wide-1-instant` | wide | `wide-hero` | frame: wide, 16:9, select `big-number` | SceneBeat on desktop: a pasted transcript, its scene list, and a big-number scene on the 16:9 preview stage |
| W2 | `wide-2-styles` | wide | `wide-grid` | stage ×4: wide, 16:9, select `big-number`, `quote`, `timeline`, `keyword-highlight` | Four 16:9 scenes from the sample transcript: a big number, a quote, a timeline, and a keyword highlight |
| W3 | `wide-3-present` | wide | `wide-present` | surface: wide, 16:9, select `quote`, present | Presenting full screen: a quote scene at 16:9 with the presenter controls at the bottom |
| W4 | `wide-4-export` | wide | `wide-hero` | frame: wide, 16:9, panel `download` | The Download panel on desktop with video, subtitle, and storyboard JSON options beside the scene list |
| N1 | `narrow-1-instant` | narrow | `narrow-phone` | frame: compact, 9:16, select `big-number`, panel `preview` | SceneBeat on a phone: the Preview tab with a big-number scene at 9:16 for Reels, Shorts, and TikTok |
| N2 | `narrow-2-styles` | narrow | `narrow-phone` | frame: compact, 9:16, panel `scenes`, listAtTop | The Scenes tab on a phone: each sentence of the sample with its big number, quote, timeline, or keyword chip |
| N3 | `narrow-3-offline` | narrow | `narrow-phone` | frame: compact, 9:16, panel `download` | The Download tab on a phone: video, subtitle, and storyboard downloads made on the device, offline |

Labels are 87 to 108 characters. Headlines and Sublines are the texts of criteria 2.1 and 2.2 unchanged (Headlines 17 to 40 characters, Sublines 46 to 68). All four `wide` entries are 1280x720 and all three `narrow` entries 750x1334, so each Form_Factor has one aspect ratio. The sample's first scenes of each template are English: timeline (sentence 1), keyword-highlight (2), quote (3), big-number (4).

### Layout geometry (initial values, output px)

| Layout | Brand | Text box | Headline / Subline | Slots (box x, y, w, h; scale k; anchor) | Capture area |
|---|---|---|---|---|---|
| `wide-hero` | 48, 48, 220, 36 | 48, 96, 1184, 120 | 52/1.1, 24/1.35 | 48, 232, 1232, 488; k 1; W1 left-top, W4 left-bottom; `window` | 65.2% |
| `wide-grid` | 1012, 48, 220, 36 | 48, 48, 940, 112 | 48/1.1, 24/1.35 | 180, 180 · 652, 180 · 180, 451 · 652, 451, each 448x251; k 1.06; center; `window` | 48.8% |
| `wide-present` | 48, 48, 220, 36 | 48, 112, 372, 300 | 52/1.1, 24/1.35 | 456, 0, 824, 720; k 1; center-bottom (surface captured at 1280x720, so the box shows its full height); `none` | 64.4% |
| `narrow-phone` | 56, 56, 260, 44 | 56, 128, 638, 248 | 64/1.08, 32/1.3 | 121, 400, 507, 934; k 1.3; N1 center-center, N2 and N3 center-top; `phone` | 47.3% |

With device pixel ratio 2, `k = 1` is a 2× downscale, `k = 1.06` is 1.89×, and `k = 1.3` is 1.54×. Slot boxes may touch or run to the image edge (the app window bleeds off the edge); only the brand and text boxes keep the margin. The implementation may tune these numbers; `checkComposition` (static and with real capture sizes) and `checkTextFit` decide whether a value is acceptable.

### Composition rules (`checkComposition`)

| Rule | Holds when | Criterion |
|---|---|---|
| `margin` | brand and text boxes lie inside the image inset by `margin` | 3.5 |
| `font-size` | headline `fontPx` ≥ 48 (wide) / 64 (narrow); subline ≥ 24 / 32 | 3.2 |
| `contrast` | `contrastRatio(color, textBackdrop) ≥ 4.5` for headline and subline (`src/core/contrast.ts`) | 3.3 |
| `slot-count` | `captures.length === slots.length` | 2.1 |
| `slot-bounds` | each slot box has positive size and lies inside `[0, W] × [0, H]` | 3.6 |
| `slot-fill` | box width ≤ `capture.width / dpr × k` and box height ≤ `capture.height / dpr × k` (no empty frame area) | 3.7 |
| `scale` | `k` finite and `1 ≤ dpr / k ≤ 2` (no upscaling past device pixels, at most 2× downscale); one `k` per slot gives equal axes | 3.7 |
| `overlap` | no two of {brand, text, slots} intersect with positive area | 3.4, 3.6 |
| `area` | Σ slot box areas ≥ 0.45 × W × H | 3.6 |

Subjects are `brand`, `text`, `headline`, `subline`, `slot <i>`, or `layout`.

### Screenshot rules (`checkScreenshots`)

`subject(e, i)` is `e.src` when it is a non-empty string, else `#i`. `D = parseSizes(e.sizes)`; `F = files.get(filePathOf(e.src))`; `I = readImageSize(F)`.

| Rule | Reported on entry `i` when | Criterion |
|---|---|---|
| `not-a-list` | `entries` is not an array (subject `screenshots`; then both `form-factor-missing` too) | 6.5 |
| `entry` | `entries[i]` is not a non-null object (no other rule is evaluated for it) | 6.1 |
| `form-factor` | `form_factor` ∉ {`wide`, `narrow`} | 6.1 |
| `type` | `type` ∉ {`image/png`, `image/jpeg`} | 6.1 |
| `label` | `label` is not a string with a non-whitespace character | 6.1 |
| `src` | `src` is not a string or `!isBaseRelativeUrl(src)` (file rules below are skipped) | 6.6 |
| `missing-file` | `src` valid and `F` undefined | 6.2 |
| `format` | `F` defined and (`I.format = unknown`, or `type` valid and `I.format ≠ type`) | 6.2 |
| `sizes` | `D = null`, or `F` defined, `I` known, and `(I.width, I.height) ≠ D` | 6.2 |
| `size-range` | `D ≠ null` and a side < 320 or > 3840 | 6.3 |
| `side-ratio` | `D ≠ null` and `max × 10 > min × 23` | 6.3 |
| `same-ratio` | `D ≠ null`, valid `form_factor`, and `D.w × R.h ≠ R.w × D.h` for `R`, the first earlier entry of that Form_Factor with `D ≠ null` | 6.4 |
| `count` | valid `form_factor` and the entry is the 9th or later of it | 6.5 |
| `form-factor-missing` | no entry has `form_factor` `wide` (subject `wide`), likewise `narrow` | 6.5 |
| `duplicate-label` | a string `label` equal to that of an earlier entry | 6.5 |
| `duplicate-src` | a string `src` equal to that of an earlier entry | 6.5 |
| `file-size` | `F` defined and `F.length > 1 048 576` | 6.7 |

Problems are ordered by entry index, then by the table order, then the two `form-factor-missing` problems last. The function never throws: every field is read through `typeof` checks.

### Constants

| Constant | Value | Where |
|---|---|---|
| `FORM_FACTOR_SIZE` | wide 1280x720, narrow 750x1334 | `showcase.ts` |
| `CAPTURE_VIEWPORT` | wide 1280x800, narrow 390x844, dpr 2 | `showcase.ts` |
| `SHOWCASE_FORMAT` | `'png'` | `showcase.ts` |
| JPEG quality | 85 | `render-screenshots.ts` |
| `SETTLE_WAIT_MS` / `STABLE_GAP_MS` / `STABLE_ATTEMPTS` | 1600 / 300 / 3 | `appStates.ts` |
| Element wait | 10 000 ms, polled every 100 ms | `page.ts` |
| CDP command timeout | 30 000 ms | `cdp.ts` |
| `DevToolsActivePort` wait | 15 000 ms, polled every 50 ms | `chrome.ts` |
| Chrome exit wait | 5 000 ms, then `SIGKILL` | `chrome.ts` |
| `DESCRIPTION_LIMIT` | 324 code points | `screenshotRules.ts` |
| `MAX_SCREENSHOT_BYTES` | 1 048 576 | `screenshotRules.ts` |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework reflection: the three candidate properties of the requirements are kept (P100 to P102). Criteria 6.1 to 6.8 and the no-throw part of 6.10 are one model property (P100) because they are rules of one function. The template geometry rules of Requirement 3 (font sizes, contrast, margins, capture area, scale) became pure in this design (`checkComposition`), so they get one model property (P103) instead of being left to the run-time check only. The Capture_Server's path containment (criterion 5.3) is a security rule over arbitrary request strings and gets P104; the four examples of criterion 8.6 stay unit tests. Fixed-data criteria (Requirements 1, 2, and 4) are example tests. Numbering continues from P99.

### Property 100: Screenshot checker model

*For any* `entries` value (arrays of 0 to 12 generated entries mixing valid and invalid `form_factor`, `type`, `label`, `sizes`, and `src` values, including duplicates, non-object entries, and non-array values) and any file map (header-only PNGs from `encodePngHeader` and synthetic JPEGs of generated sizes, sizes matching or differing from the declared ones, wrong formats, unknown bytes, missing files, and a few files padded past 1 048 576 bytes), `checkScreenshots` does not throw, returns the same list when called twice, and the set of `(subject, rule)` pairs it returns equals the set computed by a reference implementation of the rule table; in particular the list is empty exactly when the reference finds no broken rule.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.10**

### Property 101: Image size round trip

*For any* width and height in [1, 3840], `readImageSize` returns `{ format: 'image/png', width, height }` for `encodePng` output (when `width × height ≤ 65 536`) and for `encodePngHeader` output (any size), and `{ format: 'image/jpeg', width, height }` for a synthetic JPEG of `FF D8`, 0 to 4 APPn or DQT segments with random payloads, optional `FF` fill bytes, and a start-of-frame segment (`C0`, `C1`, or `C2`) of that size; *for any* byte string that starts with neither signature, and any truncation of the above before the size bytes, it returns `{ format: 'unknown' }` without throwing.

**Validates: Requirements 6.9, 6.10**

### Property 102: Precache exclusion

*For any* build file map made from the passing fixture plus a `sw.js` whose precache list mixes App_Shell URLs (which exist in the map) with generated URLs under `screenshots/` and `og-image.png`, each with or without a leading `./` and possibly repeated, `checkBuild` returns exactly one `precached but excluded from the App_Shell` problem for each distinct excluded URL (after dropping `./`), none for any other URL, and its remaining problems equal those of the same build without the excluded URLs.

**Validates: Requirements 7.4, 7.6, 7.7**

### Property 103: Composition checker model

*For any* layout (Form_Factor, brand and text rectangles, headline and subline font sizes and colours, backdrop colour, and 1 to 4 slots with generated boxes, scales in (0, 4], and anchors) and any list of capture sizes (device pixels and device pixel ratio 2, with a list length equal to or different from the slot count), the set of `(rule, subject)` pairs returned by `checkComposition` equals that of a reference implementation of the composition rule table, so that the result is empty exactly when every margin, font size, contrast, slot count, slot bounds, slot fill, scale, overlap, and area rule holds.

**Validates: Requirements 3.2, 3.3, 3.5, 3.6, 3.7**

### Property 104: Capture server path containment

*For any* root directory and request target built from 0 to 6 segments (ordinary names, `.`, `..`, percent-encoded forms such as `%2e%2e`, `%2f`, `%5c`, `%00`, backslashes, drive letters like `C:`, empty segments, and an optional query or fragment), `resolveRequestPath` either returns `not-found` or a path `p` for which `relative(root, p)` is non-empty, not absolute, and does not start with `..`; it returns `not-found` whenever a decoded segment is `.` or `..` or the decoded path contains `\`, NUL, or `:`; and for targets of ordinary names only it returns `join(root, ...names)` (or `join(root, 'index.html')` for `/`).

**Validates: Requirements 5.3, 8.6**

## Error Handling

- **`dist/index.html` missing**: exit 1 with "Run `pnpm build` first" before starting anything (criterion 5.2).
- **Chrome missing**: exit 1 naming `CHROME_PATH` (criterion 5.4).
- **Chrome fails to start or never writes `DevToolsActivePort` within 15 s**: exit 1 "Chrome did not start (no DevTools port)" with the last 20 lines of Chrome's stderr.
- **WebSocket closes or a command times out**: every pending command rejects; `main` reports the method name and the Showcase_Screenshot being processed, then cleans up.
- **CDP protocol error** (for example an unknown method in an old Chrome): `CdpError` names the method; the message suggests updating Chrome.
- **Element not found within 10 s** (scene row, tab, Present button, Presentation_Surface, Download_Panel): exit 1 with `<id> <file>: <label> not found` (criterion 5.9).
- **Clean check violation** (Fallback_View, missing canvas, playing, notice, install UI, dialog, focused text field, focus ring, wrong layout, ratio, tab, hidden Presenter_Controls, list not at top): exit 1 listing every violation for that Showcase_Screenshot. One retry is made only for an `.sb-install` that appeared after the first dismissal: dismiss again, settle again, check again.
- **Picture does not settle** (two captures 300 ms apart differ three times): exit 1 "the stage did not settle"; usually a sign that playback is running or a transition never ends.
- **Install prompt in headless Chrome**: dismissed with the app's own "Dismiss install" button (a user action); the flag lives only in the Capture_Profile.
- **Fullscreen in headless Chrome**: either surface kind works because both fill the viewport (`inset: 0`) and `screenWidth`/`screenHeight` equal the viewport; the clip is the measured `.sb-present` rectangle, and `slot-fill` rejects a surface smaller than the slot needs.
- **Composition problems with real sizes** (for example a Stage_Frame narrower than 423 CSS px after a CSS change): exit 1 with each `checkComposition` problem; the fix is a layout value in `layouts.ts`.
- **Text overflow or more than 2 lines** (font fallback on another OS): exit 1 naming the Showcase_Screenshot and `headline` or `subline` (criterion 5.11).
- **Output size or format mismatch**: exit 1 with the expected and actual values (criterion 5.10).
- **PNG over 1 MiB**: exit 1 with the file sizes and the instruction to set `SHOWCASE_FORMAT` to `'jpeg'` (Decision 13); with JPEG configured, an oversized file is an ordinary failure.
- **Write failure**: `replaceDirectory` restores the previous `public/screenshots/` when the swap fails; a failure while writing the staging directory never touches it (criterion 5.12).
- **`SIGINT` or `SIGTERM`**: the cleanup chain runs, then the process exits with 130 or 143.
- **Malformed built manifest** in `check:pwa`: "not valid JSON" as today; a `screenshots` value that is not a list gives `not-a-list` plus both `form-factor-missing` problems; non-object entries give `entry` problems; nothing throws.
- **Capture_Server**: undecodable or escaping paths, directories, blocked names, missing files, and non-GET/HEAD methods answer 404 with an empty body; read errors answer 404 and are not logged.

## Testing Strategy

### Approach

Pure logic carries P100 to P104 (`fast-check`, `{ numRuns: 100 }`, one property per file, each with the `Feature: scenebeat-install-showcase, Property N: <text>` comment and `**Validates: Requirements X.Y**`). Fixed data (the Showcase_Definition, the App_Description, the manifest, `index.html`, the Workbox config, the committed files) is checked by example and smoke tests. I/O modules are tested with fakes: a fake `WebSocketLike` for the CDP client, a fake `FileAccess` for `handleRequest`, temporary directories with an injected failing `rename` for `replaceDirectory`, and fake `env`/`exists` for `findChrome`. No test starts Chrome, binds a port, or runs the Render_Script (criterion 8.8). The run-time behaviour in Chrome is covered by the script's own checks and the manual checklist.

New generators in `tests/properties/arbitraries.ts`: screenshot entries (valid and broken field values), screenshot file maps (header-only PNGs, synthetic JPEGs, unknown bytes, oversized padding), JPEG segment lists, precache URL lists with excluded and shell URLs, composition layouts and capture sizes, and request targets from hostile segments.

### Property test files

| Property | File |
|---|---|
| P100 | `tests/properties/p100-screenshot-checker.property.test.ts` |
| P101 | `tests/properties/p101-image-size.property.test.ts` |
| P102 | `tests/properties/p102-precache-exclusion.property.test.ts` |
| P103 | `tests/properties/p103-composition-checker.property.test.ts` |
| P104 | `tests/properties/p104-path-containment.property.test.ts` |

P100 keeps oversized buffers rare (about 1 in 20 entries) so 100 runs stay well under the 20 s test timeout; the reference model lives in the test file.

### Unit, component, and smoke tests (new)

- `tests/showcase.test.ts` (criteria 1.1 to 1.5, 2.1, 2.2, 2.4, 8.3): `SHOWCASE` ids, names, Form_Factors, Headlines, and Sublines equal the tables of criteria 2.1 and 2.2; Headline ≤ 40 and Subline ≤ 75 characters; labels non-blank, ≤ 120 characters, unique; `MANIFEST.screenshots` deep-equals `showcaseScreenshots()`; every `src` matches `^\./screenshots/[a-z0-9-]+\.(png|jpg)$` and its extension and `type` follow `SHOWCASE_FORMAT`; each entry's `captures.length` equals its layout's slot count; `checkScreenshots(MANIFEST.screenshots, files of public/)` returns `[]`; the files under `public/screenshots/` are exactly the set's file names (criterion 1.6).
- `tests/manifest.test.ts` (changed, criteria 4.1 to 4.6, 8.4): the screenshot case now compares with `showcaseScreenshots()`; new cases: `APP_DESCRIPTION` has 250 to 310 code points; equals the text of criterion 4.4; its first sentence (up to the first `.`, `!`, or `?` followed by a space or the end) is ≤ 160 characters and contains "transcript" and "animated scenes"; it mentions big numbers, quotes, timelines, keyword highlights, full screen, video, subtitles, storyboard JSON, browser, offline, and "nothing is uploaded"; `og:description` and `twitter:description` equal it; `og:title`, `twitter:title`, both `image:alt` values, and `<title>` keep their current text.
- `tests/ogImage.test.ts` (changed): the `globIgnores` regex becomes `globIgnores:\s*\[\s*'og-image\.png',\s*'screenshots\/\*\*'\s*\]` (criterion 8.4).
- `tests/imageSize.test.ts` (criterion 6.9): a real committed icon; `encodePng` 1x1; JPEG with an APP0 and a DQT before SOF0; progressive SOF2; fill bytes; truncated IHDR; JPEG ending at SOS before any SOF; zero width; empty input; GIF and WebP signatures give `unknown`.
- `tests/screenshotRules.test.ts` (criteria 6.1 to 6.7, 8.5): one passing set (four wide, three narrow), then one failing example per rule of the table, each asserting the subject and rule; `isBaseRelativeUrl` cases (`./a.png`, `a.png` pass; `/a.png`, `//cdn/a.png`, `https://x/a.png`, `../a.png`, `./a/../../b.png`, `a\b.png`, `a.png?x` fail); `parseSizes` cases (`1280x720`, `0x1`, `1280x720 640x360`, `12.5x3`); `checkDescription` with `undefined`, `''`, `'  '`, 324 and 325 code points.
- `tests/checkPwaBuild.test.ts` (changed, criteria 7.3 to 7.7, 8.5): the `passingBuild()` fixture gains a 297-character `description`, two wide and one narrow screenshot entries, and matching header-only PNG files under `screenshots/` (built with `encodePngHeader`) that are not in `sw.js`; the `builtManifestUrls` expectation follows the fixture. New cases: a precached `screenshots/wide-1.png` (with and without `./`), a precached `og-image.png`, a missing screenshot file, an IHDR size mismatch, a description of 325 characters, a missing description, a `screenshots` value that is a string. Every existing case keeps its expected output.
- `tests/composition.test.ts` (criteria 3.2 to 3.7, 5.11): `checkComposition` returns `[]` for every entry of `LAYOUTS` with nominal capture sizes (frame 2560x1600 or 780x1688, stage 856x482, surface 2560x1600); one failing example per composition rule; `placeImage` for each anchor; `buildShowcaseHtml` escapes `<script>&"'` in a Headline, embeds `data:image/png;base64,`, inserts exactly one `.capture` per slot, and throws for zero or two markers; equal inputs give equal HTML (criterion 5.14); `checkTextFit` for 1, 2, and 3 lines, overflow, and a computed font below the minimum.
- `tests/appStates.test.ts` (criteria 2.3, 5.6 to 5.9): `planCapture` for each `SHOWCASE` App_State matches the capture plan table; every plan starts with `viewport`, `reset-and-open`, and the layout wait, and ends with `settle`, `clean-check`, `capture`, with no interactive step after `settle`; step kinds are only the user-equivalent kinds listed in the `Step` type; `SETTLE_WAIT_MS ≥ 1500`. `CLEAN_CHECK_SOURCE` run with `new Function('expect', source)` against jsdom documents built with `document.body.innerHTML` reports: Fallback_View, no canvas, playing, notice child, install UI, Replace_Confirmation, focused textarea, wrong tab, wrong ratio, hidden Presenter_Controls, list scrolled; and `[]` for a clean document. (jsdom lacks `:focus-visible` support in some versions; that clause is guarded with `try` and is checked in Chrome only.)
- `tests/cdpClient.test.ts`: with a fake socket: commands get increasing ids and resolve by id out of order; `sessionId` is sent and routed; an `error` response rejects with `CdpError` naming the method; events reach subscribers and unsubscribe works; `waitForEvent` times out (fake timers); a socket close rejects all pending commands.
- `tests/chromeLaunch.test.ts` (criteria 5.4, 5.5): `parseDevToolsActivePort` with valid text, CRLF line ends, port 0, a missing second line, and a non-numeric port; `chromeArgs(dir)` contains `--headless=new`, `--remote-debugging-port=0`, and `--user-data-dir=<dir>`; `findChrome` prefers `CHROME_PATH`, falls back in candidate order, and returns null when nothing exists.
- `tests/captureServer.test.ts` (criteria 5.3, 8.6): `resolveRequestPath` for `/assets/index-abc.js` (inside), `/` (index.html), `/../secret`, `/assets/%2e%2e/%2e%2e/secret`, `/%2Fetc%2Fpasswd`, `/C:/Windows/win.ini`, `/a%5cb`, `/a%00b`, `/%E0%A4%A` (bad encoding), all but the first two `not-found`; `handleRequest` with a fake `FileAccess`: 200 with content types for `.html`, `.js`, `.webmanifest`, `.png`; 404 for `sw.js` when blocked, for a directory, for `POST`, and for a read error.
- `tests/writeSet.test.ts` (criteria 1.6, 5.12): in a temp dir: a target with `wide.png` and `narrow.png` is replaced by the new set and the old files are gone; a failing `writeFile` leaves the target byte-identical and no old directory behind; a failing second `rename` restores the target; a missing target is created.
- `tests/renderScreenshotsCli.test.ts` (criterion 5.2): `main` with a temp root that has no `dist/index.html` returns 1, prints "pnpm build", and leaves a sentinel file in the temp `public/screenshots/` untouched (`main([], { root: tempDir })`; no Chrome lookup happens before the dist check).
- `tests/showcaseRepo.test.ts` (smoke; criteria 3.1, 5.1, 5.15, 5.16, 7.8, 8.1, 8.2): `package.json` has `render:screenshots` = `tsx scripts/render-screenshots.ts`, `build` and `test` do not mention it, `ci.yml` and `deploy.yml` do not mention it; `dependencies` is still `react` and `react-dom` and `devDependencies` gains nothing; no file under `scripts/` imports `puppeteer`, `playwright`, or `ws`; no file under `src/` imports from `scripts/`; `ASSETS` of `generate-pwa-assets.ts` has no path under `screenshots/`; among `scripts/**/*.ts`, only `render-screenshots.ts` mentions `public/screenshots`; both templates exist, contain `#121110` and the play-mark path `M12 9.5v13l10-6.5z`, and contain no `http:`, `https:`, `@font-face`, or `@import`.
- `tests/png.test.ts` (changed): `encodePngHeader(w, h)` equals the first 33 bytes of `encodePng(w, h, …)`.
- `tests/pwaAssets.test.ts` (changed): screenshots leave the IHDR loop (they may be JPEG); `tests/showcase.test.ts` covers them with the Screenshot_Checker. Icon and favicon cases unchanged.

### What the tests cannot verify

The real capture states in Chrome, the settled canvas frame, headless fullscreen behaviour, font fallback and line breaks on a given machine, the visual quality of the compositions, the contrast of the actual pixels behind the text, how Chrome's install dialog crops and orders the images, and DevTools manifest warnings. The Render_Script's run-time checks and the manual checklist cover these.

### Manual checklist (criterion 8.9)

1. `pnpm build && pnpm render:screenshots` on macOS with Chrome: exit 0, seven files listed with 1280x720 or 750x1334 and sizes under 1024 KB; open each file and confirm the Headline and Subline are readable, the App_Capture shows the intended App_State with no notice, install button, dialog, caret, or focus ring, and the canvas stage (not the plain text Fallback_View) is visible.
2. Run it a second time: `git diff --stat public/screenshots` may show byte changes, but the images look the same.
3. `pnpm build && pnpm check:pwa` passes; `pnpm preview`, then desktop Chrome or Edge: open the install dialog from the address bar; the Richer_Install_Dialog shows the four wide images in order W1 to W4 and the full App_Description without truncation.
4. Chrome on Android (same build served over HTTPS or through `chrome://inspect` port forwarding): the install sheet shows the three narrow images in order N1 to N3.
5. DevTools **Application > Manifest**: no warning about screenshots, `form_factor`, sizes, or description; all seven screenshots listed with their labels.
6. DevTools **Application > Cache Storage**: the `workbox-precache-v2-…` cache has no `screenshots/` entry and no `og-image.png`.
7. Share the site URL in a chat app or a link preview debugger: the description shown starts with the first sentence of the App_Description.

## Migration plan

1. **Pure checks.** Add `encodePngHeader`, `imageSize.ts`, `screenshotRules.ts` (with `checkDescription`), and the new `checkBuild` rules; update the `checkPwaBuild` fixture; add P100 to P102 and their unit tests. `pnpm check:pwa` on the current build now fails on the precached placeholders; that is expected until step 5.
2. **Definition and manifest.** Add `src/pwa/showcase.ts`; switch `manifest.ts` to `showcaseScreenshots()` and the new `APP_DESCRIPTION`; update the three meta tags in `index.html`; add `screenshots/**` to `globIgnores`; update `manifest.test.ts` and `ogImage.test.ts`. `tests/showcase.test.ts` (committed-file part) fails until step 5.
3. **Render_Script modules.** Add `chromePath.ts` (and switch `render-og-image.ts` to it), `screenshots/server.ts`, `chrome.ts`, `cdp.ts`, `page.ts`, `appStates.ts`, `layouts.ts`, `composition.ts`, `writeSet.ts`, the two templates, `render-screenshots.ts`, the `render:screenshots` script, the `.gitignore` entry, P103, P104, and their unit tests.
4. **Asset ownership.** Narrow `generate-pwa-assets.ts` (export `ASSETS`, guard `main`), add `showcaseRepo.test.ts`.
5. **Render and commit.** `pnpm build && pnpm render:screenshots` with Chrome on the implementer's machine; this deletes `wide.png` and `narrow.png` and writes the seven files. If a PNG exceeds 1 MiB, set `SHOWCASE_FORMAT` to `'jpeg'` and run again. Then `pnpm build && pnpm check:pwa` and `pnpm test` pass. If Chrome is not available, stop here and ask the owner to run this step.
6. **Docs and steering.** README screenshot paragraph and command comment. `tech.md`: a `pnpm render:screenshots` row ("Capture the built app in headless Chrome over the DevTools Protocol and write the Showcase_Set to `public/screenshots/`; run by hand after `pnpm build`; outputs are committed"), the `generate:pwa-assets` row without screenshots, the `check:pwa` row with screenshot rules, precache exclusion, and description length, the precache exclusion of `screenshots/` next to `og-image.png`, and P100 to P104 with the next free number P105. `structure.md`: the spec directory (Properties 100 to 104), `src/pwa/showcase.ts`, `scripts/render-screenshots.ts`, `scripts/chromePath.ts`, `scripts/imageSize.ts`, `scripts/screenshotRules.ts`, `scripts/screenshots/` and its modules and templates, the seven file names under `public/screenshots/`, the new tests, and the property range p01 to p104. `product.md`: under item 8 Install, the Richer_Install_Dialog with seven screenshots and the longer description, plus a scope line for this spec and its exclusions (criterion 9.5). The pwa spec files are not edited; this spec records the replaced criterion 2.4 and the narrowed App_Shell (criteria 9.1, 9.2).

Each step keeps `pnpm test` green except for the committed-file tests named in steps 1 and 2, which turn green in step 5; the tasks will order the work so that the commit that changes the manifest also contains the rendered files.

## Risks

- **Fonts differ by machine.** The templates use system fonts, so line breaks differ between macOS, Windows, and Linux, and a Linux machine without CJK fonts shows boxes for the Chinese sample rows in N2 and the scene list. The script fails on overflow or extra lines, but not on missing glyphs. Mitigation: render on macOS (the maintainer's platform) and check the images (manual step 1).
- **Strict sharpness rule shapes the layouts.** Criterion 3.7 (at most 2× downscale from dpr 2) means app UI is shown at no less than its CSS size, so App_Captures are crops (an app window running off the edge) rather than whole-window miniatures, and W2's four 428 px Stage_Frames only just reach the 45% area rule (48.8% at `k = 1.06`). A CSS change that narrows the centre column below about 423 px makes `slot-fill` fail; the fix is a smaller `k` floor or box, or a different W2 arrangement.
- **Headless differences.** Headless Chrome may refuse fullscreen, fire or not fire `beforeinstallprompt`, or lack H.264 `MediaRecorder` support (which would show the "Video export isn't supported" line in W4 and N3). The surface kind does not matter; install UI is dismissed; the unsupported message fails the clean check with a clear reason. If H.264 is missing, the Download panel still offers WebM as long as WebM recording works; if no recording works in headless, the run fails and the owner decides.
- **CDP drift.** Methods used are stable for years, but a Chrome update can change `captureScreenshot` encoding (sizes grow past 1 MiB) or `DevToolsActivePort` timing. The errors name the method, and the JPEG switch handles size growth.
- **Large CDP messages.** A 2560x1600 PNG is a few MB of base64 per capture, and the W2 composition document embeds four captures. Node's WebSocket client and Chrome handle messages of this size; peak memory stays below 200 MB.
- **Service worker blocked during capture.** The captured app runs without its worker, which matches a first visit before the worker activates; nothing visible depends on it except the Offline_Ready_Notice, which is meant to be absent.
- **Precache rule change for existing installs.** Devices that installed the current version keep the old screenshots in their precache until the next update, when `cleanupOutdatedCaches` and the new precache manifest drop them. No user-visible effect.
- **Commit ordering.** Tests that read committed files fail between the manifest change and the first render. The tasks keep these in one commit; CI never sees the gap.
