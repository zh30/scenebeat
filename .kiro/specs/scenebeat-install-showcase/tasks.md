# Implementation Plan: scenebeat-install-showcase

## Overview

The plan replaces the two placeholder screenshots and the one-sentence manifest description with the seven-image Showcase_Set and the 297-character App_Description, in TypeScript, following the migration plan of `design.md`. It starts with the pure modules (the Showcase_Definition in `src/pwa/showcase.ts`, `encodePngHeader`, the Image_Size_Reader, the Screenshot_Checker, the template layouts and `checkComposition`, and the Capture_Server's path resolver) with their property tests P100, P101, P103, and P104. Then come the new `checkBuild` rules (with P102) and the Workbox `globIgnores` entry, the narrowed `generate:pwa-assets`, and the Render_Script pieces (Chrome lookup, Capture_Server, Chrome launch, CDP client, page helpers, capture planner, templates and composition, atomic directory swap, and the CLI with its `package.json` script). The manifest switch, the new description in `index.html`, and the rendered files land together in task 8, which runs `pnpm build && pnpm render:screenshots` locally with Chrome on macOS. The steering files, the README, and the final checkpoint follow. The app UI, the Storyboard JSON, Saved_Work, the exports, the layout, Presenter_Mode, the icons, and the OG image do not change, and no dependency or devDependency is added. All commands use pnpm.

## Tasks

- [x] 1. Add the pure modules
  - [x] 1.1 Add `encodePngHeader` to `scripts/png.ts`
    - Export `encodePngHeader(width, height): Buffer` (PNG signature plus the IHDR chunk, 8-bit RGBA, no interlace) and build `encodePng` as `encodePngHeader(...)` + IDAT + IEND, byte-identical to today, so the committed icons and existing `png.test.ts` cases stay valid
    - _Requirements: 6.9_

  - [x] 1.2 Implement the Image_Size_Reader in `scripts/imageSize.ts`
    - Export `ImageType`, `ImageInfo`, and `readImageSize(bytes)`; PNG: signature, `IHDR` at bytes 12 to 15, big-endian width and height at 16 and 20; JPEG: `FF D8`, then the segment walk of the design (fill bytes, length-less markers `D0` to `D7`, `01`, `D8`, the first start-of-frame marker gives height at +5 and width at +7); fewer bytes than needed, a different first chunk, `D9` or `DA` before a frame header, a length past the end, or a zero side gives `{ format: 'unknown' }`
    - Pure: no file system, no clock, never throws
    - _Requirements: 6.9, 6.10_

  - [x] 1.3 Implement the Screenshot_Checker in `scripts/screenshotRules.ts`
    - Export `MIN_SIDE`, `MAX_SIDE`, `MAX_SIDE_RATIO_TENTHS`, `MAX_PER_FORM_FACTOR`, `MAX_SCREENSHOT_BYTES`, `DESCRIPTION_LIMIT = 324`, `ScreenshotRule`, `ScreenshotProblem`, `isBaseRelativeUrl`, `filePathOf`, `parseSizes`, `checkScreenshots(entries, files)`, `formatScreenshotProblem`, and `checkDescription(description)` (missing, empty or whitespace, or more than 324 code points)
    - Apply the rule table of the design (`not-a-list`, `entry`, `form-factor`, `type`, `label`, `src`, `missing-file`, `format`, `sizes`, `size-range`, `side-ratio`, `same-ratio` with exact `w1 × h2 = w2 × h1`, `count`, `form-factor-missing`, `duplicate-label`, `duplicate-src`, `file-size`) with its subjects and ordering; read every field through `typeof` checks so nothing throws
    - Pure: no file system, no clock; uses `readImageSize`
    - _Requirements: 4.1, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.10_

  - [x] 1.4 Implement the Showcase_Definition in `src/pwa/showcase.ts`
    - Export `FormFactor`, `ShowcaseFormat`, `SHOWCASE_FORMAT = 'png'`, `FORM_FACTOR_SIZE` (wide 1280x720, narrow 750x1334), `CAPTURE_VIEWPORT` (wide 1280x800, narrow 390x844, dpr 2), `ShowcaseLayoutId`, `CaptureTarget`, `AppState`, `ShowcaseEntry`, `SHOWCASE` (W1 to W4, then N1 to N3, with the names, Headlines, Sublines, templates, layouts, App_States, and labels of the design's Showcase_Definition table), `showcaseFileName(entry, format?)`, and `showcaseScreenshots(format?)` (src `./screenshots/<file>`, `sizes`, `type`, `form_factor`, `label`)
    - `import type` only from `src/core/` and `./manifest.ts`; no `node:` import, so `vite.config.ts` and jsdom tests can load it; nothing in app code imports it
    - `manifest.ts` is not changed yet (task 8.1 switches it)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.4, 5.7_

  - [x] 1.5 Implement the template layouts and the composition checker
    - `scripts/screenshots/layouts.ts`: `Rect`, `Anchor`, `TextStyle`, `CaptureSlot`, `CompositionLayout`, `TEXT_BACKDROP = '#412919'`, `MIN_CAPTURE_AREA = 0.45`, `MIN_FONT` (48/24 wide, 64/32 narrow), and `LAYOUTS: Record<ShowcaseLayoutId, CompositionLayout>` with the initial geometry of the design (`wide-hero`, `wide-grid`, `wide-present`, `narrow-phone`)
    - `scripts/screenshots/composition.ts`: `CaptureSize`, `CompositionRule`, `CompositionProblem`, and `checkComposition(layout, captures)` implementing the composition rule table (`margin`, `font-size`, `contrast` through `contrastRatio` from `src/core/contrast.ts`, `slot-count`, `slot-bounds`, `slot-fill`, `scale` with `1 ≤ dpr / k ≤ 2`, `overlap`, `area`); pure
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 1.6 Implement the Capture_Server's path resolver in `scripts/screenshots/server.ts`
    - Export `Resolution`, `resolveRequestPath(root, target)` with the steps of the design (drop query and fragment, percent-decode with failure as `not-found`, reject a path not starting with `/`, starting with `//`, or containing `\`, NUL, or `:`, reject `.` and `..` segments, `/` → `index.html`, containment through `relative`), using `node:path` string functions only
    - Export `ServedFile`, `FileAccess`, and `handleRequest(root, method, target, access, blocked)`: GET and HEAD only, blocked names 404, directories, missing files, and read errors 404 with an empty body, content types by extension as listed in the design
    - `startCaptureServer` is added in task 6.2
    - _Requirements: 5.3_

  - [x] 1.7 Add the `encodePngHeader` case to `tests/png.test.ts`
    - Not optional: this edits an existing test file; existing cases stay unchanged
    - `encodePngHeader(w, h)` equals the first 33 bytes of `encodePng(w, h, …)` for a few sizes
    - _Requirements: 6.9_

  - [x] 1.8 Add the showcase generators to `tests/properties/arbitraries.ts`
    - Screenshot entries (valid and broken `form_factor`, `type`, `label`, `sizes`, and `src` values, duplicates, non-object entries, non-array values); screenshot file maps (header-only PNGs from `encodePngHeader`, synthetic JPEGs, unknown bytes, missing files, about 1 in 20 files padded past 1 048 576 bytes); JPEG segment lists (0 to 4 APPn or DQT segments, fill bytes, SOF `C0`, `C1`, or `C2`); precache URL lists mixing App_Shell URLs with `screenshots/…` and `og-image.png`, with or without `./`, possibly repeated; composition layouts (brand and text rectangles, font sizes and colours, backdrop, 1 to 4 slots with boxes, scales in (0, 4], anchors) and capture size lists at dpr 2 of equal or different length; request targets from 0 to 6 hostile segments (names, `.`, `..`, `%2e%2e`, `%2f`, `%5c`, `%00`, backslashes, drive letters, empty segments, optional query or fragment)
    - Only this task edits `arbitraries.ts`; every property test of this spec imports from it
    - _Requirements: 8.7_

  - [x]* 1.9 Write unit tests in `tests/imageSize.test.ts`
    - A committed icon; `encodePng` 1x1; JPEG with APP0 and DQT before SOF0; progressive SOF2; fill bytes; truncated IHDR; a JPEG reaching SOS before any SOF; zero width; empty input; GIF and WebP signatures give `unknown`
    - _Requirements: 6.9, 6.10_

  - [x]* 1.10 Write unit tests in `tests/screenshotRules.test.ts`
    - One passing set (four wide, three narrow), then one failing example per rule of the table asserting subject and rule; `isBaseRelativeUrl` cases (`./a.png`, `a.png` pass; `/a.png`, `//cdn/a.png`, `https://x/a.png`, `../a.png`, `./a/../../b.png`, `a\b.png`, `a.png?x` fail); `parseSizes` cases (`1280x720`, `0x1`, `1280x720 640x360`, `12.5x3`); `checkDescription` with `undefined`, `''`, `'  '`, 324 and 325 code points
    - _Requirements: 4.1, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.5_

  - [x]* 1.11 Write unit tests in `tests/captureServer.test.ts`
    - `resolveRequestPath` for `/assets/index-abc.js` (inside `dist/`), `/` (`index.html`), `/../secret`, `/assets/%2e%2e/%2e%2e/secret`, `/%2Fetc%2Fpasswd`, `/C:/Windows/win.ini`, `/a%5cb`, `/a%00b`, and `/%E0%A4%A`, all but the first two `not-found`; `handleRequest` with a fake `FileAccess`: 200 with the content types of `.html`, `.js`, `.webmanifest`, `.png`; 404 for a blocked `sw.js`, a directory, `POST`, and a read error
    - _Requirements: 5.3, 8.6_

  - [x]* 1.12 Write property test for the Screenshot_Checker in `tests/properties/p100-screenshot-checker.property.test.ts`
    - **Property 100: Screenshot checker model**
    - The reference model of the rule table lives in the test file
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.10**

  - [x]* 1.13 Write property test for the Image_Size_Reader in `tests/properties/p101-image-size.property.test.ts`
    - **Property 101: Image size round trip**
    - **Validates: Requirements 6.9, 6.10**

  - [x]* 1.14 Write property test for the composition checker in `tests/properties/p103-composition-checker.property.test.ts`
    - **Property 103: Composition checker model**
    - **Validates: Requirements 3.2, 3.3, 3.5, 3.6, 3.7**

  - [x]* 1.15 Write property test for the path resolver in `tests/properties/p104-path-containment.property.test.ts`
    - **Property 104: Capture server path containment**
    - **Validates: Requirements 5.3, 8.6**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Extend the Build_Checker and the precache configuration
  - [x] 3.1 Add the new rules to `checkBuild` in `scripts/check-pwa-build.ts`
    - Keep every existing check, message, order, and the exit codes 0 and 1; append in order: the precache exclusion (`sw.js: precached but excluded from the App_Shell: <url>` once per distinct normalised URL under `screenshots/` or equal to `og-image.png`), the description (`manifest.webmanifest: ` + each `checkDescription` message), and the screenshots (`manifest.webmanifest: ` + `formatScreenshotProblem` for each `checkScreenshots` problem over the build files as bytes); rules 2 and 3 run only when the manifest parsed as a JSON object; update the module comment
    - _Requirements: 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x] 3.2 Update `tests/checkPwaBuild.test.ts`
    - Not optional: this edits an existing test file and its `passingBuild()` fixture
    - The fixture gains a 297-character `description`, two wide and one narrow screenshot entries with labels, and matching header-only PNG files under `screenshots/` built with `encodePngHeader` and not listed in `sw.js`; the `builtManifestUrls` expectation follows the fixture; every existing case keeps its expected output
    - New cases: a precached `screenshots/wide-1.png` (with and without `./`), a precached `og-image.png`, a missing screenshot file, an IHDR size mismatch, a description of 325 characters, a missing description, and a `screenshots` value that is a string
    - _Requirements: 7.3, 7.4, 7.5, 7.7, 8.5_

  - [x] 3.3 Exclude screenshots from the precache in `vite.config.ts` and update `tests/ogImage.test.ts`
    - `globIgnores: ['og-image.png', 'screenshots/**']` with the comment "Only crawlers and the install dialog fetch these; keep them out of the offline cache."; `public/screenshots/` is still copied to `dist/screenshots/`
    - Not optional: the `ogImage.test.ts` regex becomes `globIgnores:\s*\[\s*'og-image\.png',\s*'screenshots\/\*\*'\s*\]`; other cases unchanged
    - _Requirements: 7.1, 7.2, 8.4, 9.2_

  - [x]* 3.4 Write property test for the precache exclusion in `tests/properties/p102-precache-exclusion.property.test.ts`
    - **Property 102: Precache exclusion**
    - Uses the precache URL generator from task 1.8 and a passing fixture of its own
    - **Validates: Requirements 7.4, 7.6, 7.7**

- [x] 4. Narrow `generate:pwa-assets` to icons and the favicon
  - [x] 4.1 Update `scripts/generate-pwa-assets.ts`
    - Remove the two screenshot assets, the `keepExisting` field, and its branch; update the header comment to "favicon, app icons, and Apple touch icon"; `export const ASSETS`; wrap `main()` in the `invokedDirectly` guard of `check-pwa-build.ts`, so importing the module in a test writes nothing; favicon and icon output unchanged
    - _Requirements: 8.1, 8.2_

  - [x] 4.2 Update `tests/pwaAssets.test.ts`
    - Not optional: this edits an existing test file; screenshots leave the IHDR loop (they may become JPEG and are covered by the Screenshot_Checker in task 8.3); icon, Apple touch icon, and favicon cases unchanged
    - _Requirements: 8.1, 8.3_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`, then `pnpm check:pwa` on the new build (the placeholders are no longer precached and still meet the Screenshot_Rules). Ensure all tests pass, ask the user if questions arise.

- [x] 6. Build the Render_Script
  - [x] 6.1 Share the Chrome lookup in `scripts/chromePath.ts`
    - Export `CHROME_CANDIDATES` (macOS, `/usr/bin/google-chrome`, `/usr/bin/chromium`, Windows paths) and `findChrome(env, exists)` (`CHROME_PATH` first, then the candidates in order, else `null`); `scripts/render-og-image.ts` calls `findChrome(process.env, existsSync)` and keeps its message and exit behaviour
    - _Requirements: 5.4_

  - [x] 6.2 Add `startCaptureServer` to `scripts/screenshots/server.ts`
    - `node:http` bound to `127.0.0.1` on port 0, every request answered through `handleRequest` with `node:fs/promises` access and the `blocked` names (`sw.js`), `Cache-Control: no-store`; returns `{ origin, close() }`, and `close()` also ends open connections
    - _Requirements: 2.5, 5.3_

  - [x] 6.3 Implement `scripts/screenshots/chrome.ts`
    - `parseDevToolsActivePort(text)` (port 1 to 65535 on line 1, `/devtools/browser/<id>` on line 2, CRLF accepted, else `null`); `chromeArgs(profileDir)` with the fixed flags of the design ending in `about:blank`; `launchChrome(executable)` creates the Capture_Profile with `mkdtemp` in `os.tmpdir()`, spawns Chrome, polls `DevToolsActivePort` every 50 ms for 15 s (failure reports the last 20 stderr lines), and `close()` waits up to 5 s for exit, kills, and removes the profile (recursive, force, 5 retries)
    - _Requirements: 5.5, 5.15_

  - [x] 6.4 Implement the CDP client in `scripts/screenshots/cdp.ts`
    - `WebSocketLike`, `WebSocketFactory`, `CdpError(method, message)`, `CdpClient` (`send`, `on`, `waitForEvent`, `close`), and `connectCdp(url, { createSocket?, commandTimeoutMs? })`: increasing ids, responses matched by id, `{ error }` rejects with `CdpError`, events routed with their `sessionId`, a 30 s default command timeout, a socket close or error rejects every pending command with "Chrome closed the DevTools connection"; the default factory uses Node's global `WebSocket`
    - _Requirements: 5.15_

  - [x] 6.5 Implement the page helpers in `scripts/screenshots/page.ts`
    - `Rect`, `CapturePage`, and `createPage(cdp, sessionId)` with the CDP commands of the design: `setViewport` (`Emulation.setDeviceMetricsOverride` with `screenWidth` and `screenHeight` equal to the viewport, and `Emulation.setEmulatedMedia` with `prefers-reduced-motion: no-preference`), `clearLocalStorage` (`Storage.clearDataForOrigin`), `navigate` (resolves on `Page.loadEventFired`), `evaluate`, `waitFor` (10 000 ms, polled every 100 ms, failing with the label), `rect`, `click`, `hover`, and `wheel` through `Input.dispatchMouseEvent` at element centres, `capture` (clip rounded outward to half CSS pixels, `scale: 1`), and `setContent` (`Page.setDocumentContent`)
    - _Requirements: 2.3, 5.7, 5.9, 5.15_

  - [x] 6.6 Implement the capture planner in `scripts/screenshots/appStates.ts`
    - `Step`, `CleanExpectation`, `SETTLE_WAIT_MS = 1600`, `STABLE_GAP_MS = 300`, `STABLE_ATTEMPTS = 3`, `CAPTURE_SELECTOR`, and `planCapture(state, form)`: the prefix `viewport`, `reset-and-open` (clear local storage, navigate to `./?action=sample`), the layout wait, the `.sb-list__item` wait, and the optional install dismissal, then the per-state steps of the design's capture plan table, then `settle`, `clean-check`, and `capture`; every interactive step carries a label naming the element
    - `CLEAN_CHECK_SOURCE` (plain JavaScript run as `new Function('expect', source)`) reports the violations listed in the design (Fallback_View, no canvas, empty stage, playing, install UI, notices, toast, Replace_Confirmation, unsupported video line, `:focus-visible` guarded with `try`, a focused text field, wrong layout, ratio, or tab, hidden Presenter_Controls, list not at the top); `TEXT_MEASURE_SOURCE` returns `TextMeasure[]` for `.headline` and `.subline`
    - _Requirements: 2.3, 2.5, 5.6, 5.8, 5.9, 5.11_

  - [x] 6.7 Add the Showcase_Templates and the composition builder
    - `scripts/screenshots/wide.html` (1280x720) and `narrow.html` (750x1334): `overflow: hidden`, `--bg #121110`, ink `#f4f0e8`, muted `#a8a196`, accent `#ff8a3d`, the faint 48 px grid, the orange and blue radial glows behind the capture area, the system sans stack of the design (no `Inter`, `@font-face`, `@import`, or `http:`/`https:` URL), the `window` and `phone` frame styles, Headline weight 800 and Subline 400, and exactly one `<!--showcase-->` marker
    - Add to `scripts/screenshots/composition.ts`: `placeImage(slot, capture)`, `CompositionInput`, `buildShowcaseHtml(template, input)` (brand box with the inline play-mark SVG `M12 9.5v13l10-6.5z` and "SceneBeat", the text box with `<h1 class="headline">` and `<p class="subline">`, one `.capture` box per slot with an `<img>` from a `data:image/png;base64,` URL sized and offset by `placeImage`; escapes `& < > " '`; throws when the marker count is not 1; deterministic), `TextMeasure`, and `checkTextFit(form, measures)` (more than 2 lines, overflow, computed font below `MIN_FONT`)
    - _Requirements: 2.3, 3.1, 3.4, 3.7, 5.10, 5.11, 5.14, 5.16_

  - [x] 6.8 Implement the atomic write in `scripts/screenshots/writeSet.ts`
    - `FsOps` and `replaceDirectory(target, files, { staging, old }, fs)`: write all files to `staging`, rename `target` → `old` when it exists, rename `staging` → `target`, remove `old`; if the second rename fails, rename `old` back and rethrow, so the target holds exactly its previous files on any failure and stale files (the placeholders) disappear on success
    - Add `.screenshots-*/` to `.gitignore`
    - _Requirements: 1.6, 5.12_

  - [x] 6.9 Implement the CLI in `scripts/render-screenshots.ts` and the `package.json` script
    - `RenderOptions` and `main(argv, options)` in the order of the design: `dist/index.html` missing → exit 1 "dist/index.html not found. Run `pnpm build` first." before any Chrome lookup; `findChrome` null → exit 1 naming `CHROME_PATH`; static `checkComposition` with nominal sizes; Capture_Server (`sw.js` blocked), `launchChrome`, CDP target and flat session; every App_State through `planCapture` with the settle wait and two captures 300 ms apart that must be byte-equal (up to three attempts), one re-dismissal retry for a late `.sb-install`; per entry `checkComposition` with the real sizes, `buildShowcaseHtml`, `setContent`, `document.fonts.ready` and `img.decode()`, `checkTextFit`, the final capture at the Form_Factor size and dpr 1 in `SHOWCASE_FORMAT` (JPEG quality 85), and `readImageSize` equal to the expected size and format; `checkScreenshots(showcaseScreenshots(), staged)` with the `SHOWCASE_FORMAT` hint when only `file-size` fails on PNG; `replaceDirectory` into `public/screenshots/`; print `public/screenshots/<file> <w>x<h> <n> KB` per file and return 0
    - Every failure prints one line naming the Showcase_Screenshot id, file, and element label where relevant, and returns 1; every exit path (success, failure, `SIGINT`, `SIGTERM` with 130 or 143) closes the CDP socket, closes Chrome (`Browser.close`, kill after 5 s), deletes the Capture_Profile, closes the Capture_Server, and deletes the staging directory; the file ends with the `invokedDirectly` guard
    - `package.json`: `"render:screenshots": "tsx scripts/render-screenshots.ts"`; no dependency changes; `build`, `test`, `ci.yml`, and `deploy.yml` do not run it
    - _Requirements: 1.5, 1.6, 2.5, 5.1, 5.2, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13, 5.15, 5.16, 6.7, 8.2_

  - [x]* 6.10 Write unit tests in `tests/cdpClient.test.ts`
    - With a fake socket: increasing ids resolved by id out of order; `sessionId` sent and routed; an `error` response rejects with `CdpError` naming the method; events reach subscribers and unsubscribe works; `waitForEvent` times out on fake timers; a socket close rejects all pending commands
    - _Requirements: 5.15, 8.8_

  - [x]* 6.11 Write unit tests in `tests/chromeLaunch.test.ts`
    - `parseDevToolsActivePort` with valid text, CRLF, port 0, a missing second line, and a non-numeric port; `chromeArgs(dir)` contains `--headless=new`, `--remote-debugging-port=0`, and `--user-data-dir=<dir>`; `findChrome` prefers `CHROME_PATH`, falls back in candidate order, and returns `null` when nothing exists
    - _Requirements: 5.4, 5.5_

  - [x]* 6.12 Write unit tests in `tests/appStates.test.ts`
    - `planCapture` for each `SHOWCASE` App_State matches the capture plan table; every plan starts with `viewport`, `reset-and-open`, and the layout wait and ends with `settle`, `clean-check`, `capture`, with no interactive step after `settle`; only the user-equivalent step kinds occur; `SETTLE_WAIT_MS ≥ 1500`
    - `CLEAN_CHECK_SOURCE` against jsdom documents reports the Fallback_View, no canvas, playing, a notice child, install UI, the Replace_Confirmation, a focused textarea, a wrong tab, a wrong ratio, hidden Presenter_Controls, and a scrolled list, and `[]` for a clean document
    - _Requirements: 2.3, 2.5, 5.6, 5.7, 5.8, 5.9_

  - [x]* 6.13 Write unit tests in `tests/composition.test.ts`
    - `checkComposition` returns `[]` for every entry of `LAYOUTS` with nominal capture sizes (frame 2560x1600 or 780x1688, stage 856x482, surface 2560x1600); one failing example per composition rule; `placeImage` for each anchor; `buildShowcaseHtml` escapes `<script>&"'` in a Headline, embeds `data:image/png;base64,`, inserts one `.capture` per slot, throws for zero or two markers, and gives equal HTML for equal inputs; `checkTextFit` for 1, 2, and 3 lines, overflow, and a font below the minimum
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 5.11, 5.14_

  - [x]* 6.14 Write unit tests in `tests/writeSet.test.ts`
    - In a temp directory: a target holding `wide.png` and `narrow.png` is replaced by the new set and the old files are gone; a failing `writeFile` leaves the target byte-identical and no old directory behind; a failing second `rename` restores the target; a missing target is created
    - _Requirements: 1.6, 5.12_

  - [x]* 6.15 Write the CLI test in `tests/renderScreenshotsCli.test.ts`
    - `main([], { root: tempDir })` with no `dist/index.html` returns 1, prints "pnpm build", and leaves a sentinel file in the temp `public/screenshots/` untouched; no Chrome lookup happens
    - _Requirements: 5.2, 8.8_

  - [x]* 6.16 Write the smoke test in `tests/showcaseRepo.test.ts`
    - `package.json` has `render:screenshots` = `tsx scripts/render-screenshots.ts`; `build`, `test`, `ci.yml`, and `deploy.yml` do not mention it; `dependencies` is `react` and `react-dom` and `devDependencies` gains nothing; no file under `scripts/` imports `puppeteer`, `playwright`, or `ws`; no file under `src/` imports from `scripts/`; `ASSETS` of `generate-pwa-assets.ts` has no path under `screenshots/`; among `scripts/**/*.ts` only `render-screenshots.ts` mentions `public/screenshots`; both templates exist, contain `#121110` and `M12 9.5v13l10-6.5z`, and contain no `http:`, `https:`, `@font-face`, or `@import`
    - _Requirements: 3.1, 5.1, 5.15, 5.16, 7.8, 8.1, 8.2_

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 8. Switch the manifest to the Showcase_Set and render it
  - [x] 8.1 Switch `src/pwa/manifest.ts` and `index.html`, and update `tests/manifest.test.ts`
    - `MANIFEST.screenshots = showcaseScreenshots()`; `APP_DESCRIPTION` becomes the 297-character text of criterion 4.4 (doc comment keeps "Identical to `<meta name="description">` in index.html"); `index.html` sets `<meta name="description">`, `og:description`, and `twitter:description` to the same text and leaves `og:title`, `twitter:title`, both `image:alt` tags, and `<title>` unchanged
    - Not optional: in `tests/manifest.test.ts` the screenshot case compares with `showcaseScreenshots()`; new cases: 250 to 310 code points; equal to the text of criterion 4.4; the first sentence is at most 160 characters and contains "transcript" and "animated scenes"; it mentions big numbers, quotes, timelines, keyword highlights, full screen, video, subtitles, storyboard JSON, browser, offline, and "nothing is uploaded"; `og:description` and `twitter:description` equal it; `og:title`, `twitter:title`, both `image:alt` values, and `<title>` keep their current text
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 8.4_

  - [x] 8.2 Render the Showcase_Set locally with `pnpm build && pnpm render:screenshots`
    - Run on macOS with the locally installed Chrome (set `CHROME_PATH` if it is not at the default path); the run must exit 0 and list seven files at 1280x720 or 750x1334, each under 1024 KB; `wide.png` and `narrow.png` are gone from `public/screenshots/`
    - If a PNG exceeds 1 MiB, set `SHOWCASE_FORMAT` to `'jpeg'` in `src/pwa/showcase.ts` and run again; if a composition or text-fit check fails, tune the values in `scripts/screenshots/layouts.ts` and run again; if Chrome cannot run, stop and ask the owner to run this step
    - Open each image and confirm the Headline and Subline are readable, the App_Capture shows the intended App_State with the canvas stage and no notice, install button, dialog, caret, or focus ring; run the script a second time and confirm the images look the same
    - Then run `pnpm build && pnpm check:pwa` and `pnpm test`; both pass. Leave the seven files commit-ready together with task 8.1's changes, so no commit has the new manifest without its files
    - _Requirements: 1.6, 2.1, 2.2, 2.3, 2.5, 3.1, 3.4, 5.10, 5.13, 5.14, 7.2, 7.8_

  - [x]* 8.3 Write tests in `tests/showcase.test.ts`
    - `SHOWCASE` ids, names, Form_Factors, Headlines, and Sublines equal the tables of criteria 2.1 and 2.2; Headline ≤ 40 and Subline ≤ 75 characters; labels non-blank, ≤ 120 characters, and unique; `MANIFEST.screenshots` deep-equals `showcaseScreenshots()`; every `src` matches `^\./screenshots/[a-z0-9-]+\.(png|jpg)$` with extension and `type` following `SHOWCASE_FORMAT`; each entry's `captures.length` equals its layout's slot count; `checkScreenshots(MANIFEST.screenshots, files of public/)` returns `[]`; the files under `public/screenshots/` are exactly the set's file names
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.4, 8.3_

- [x] 9. Update the steering files and the README
  - [x] 9.1 Update `.kiro/steering/tech.md`
    - Add the `pnpm render:screenshots` row (capture the built app in headless Chrome over the DevTools Protocol and write the Showcase_Set to `public/screenshots/`; run by hand after `pnpm build`; outputs are committed); narrow the `generate:pwa-assets` row to the favicon and icons; extend the `check:pwa` row with the screenshot rules, the precache exclusion, and the description length; add `screenshots/` next to `og-image.png` in the precache exclusion; add P100 to P104 as `scenebeat-install-showcase` and the next free number P105; keep the front matter
    - _Requirements: 9.3_

  - [x] 9.2 Update `.kiro/steering/structure.md`
    - Add the spec folder `scenebeat-install-showcase/` (Properties 100 to 104), `src/pwa/showcase.ts`, `scripts/render-screenshots.ts`, `scripts/chromePath.ts`, `scripts/imageSize.ts`, `scripts/screenshotRules.ts`, `scripts/screenshots/` with its modules and templates, the seven file names under `public/screenshots/` (replacing `wide.png` and `narrow.png`), the narrowed `generate-pwa-assets.ts` line, the new tests and generators, `p01 to p104`, and the next free property number P105 (also in "Where new code goes"); keep the front matter
    - _Requirements: 9.3_

  - [x] 9.3 Update `.kiro/steering/product.md`
    - Under item 8 Install: the Richer_Install_Dialog with the four wide and three narrow screenshots and the longer description; a scope line for `.kiro/specs/scenebeat-install-showcase/` noting the replaced pwa criterion 2.4 and the narrowed App_Shell (screenshots and `og-image.png` are not precached), with the exclusions of criterion 9.5; add the spec to the list of specs in the last scope bullet; keep the front matter
    - _Requirements: 9.1, 9.2, 9.3, 9.5_

  - [x] 9.4 Update `README.md`
    - Replace the screenshot paragraph with `pnpm build && pnpm render:screenshots` (headless Chrome, `CHROME_PATH` if needed, replaces `public/screenshots/`, commit the result; `generate:pwa-assets` no longer writes screenshots); drop "placeholder screenshots" from the `generate:pwa-assets` command comment; add the manual checklist of the design (items 1 to 7: render on macOS, second run, the desktop Richer_Install_Dialog with W1 to W4 and the full description, Android with N1 to N3, DevTools Manifest with no screenshot warning, Cache Storage with no `screenshots/` or `og-image.png` entry, a link preview); keep the content `tests/repo.test.ts` checks
    - _Requirements: 8.9, 9.4_

- [x] 10. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed; confirm `dependencies` in `package.json` still holds only `react` and `react-dom` and `devDependencies` gained nothing, and that `public/screenshots/` holds exactly the seven Showcase_Set files. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.6, 5.15, 7.7, 7.8_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. Tasks 1.7, 3.2, 3.3, 4.2, and 8.1 edit existing test files and are not optional.
- Requirement 8 criteria 8.3, 8.5, 8.6, and 8.7 are met only when the optional test tasks (1.9 to 1.15, 3.4, 6.10 to 6.16, and 8.3) are done; criterion 8.8 holds because every test here uses fakes or temp directories and none starts Chrome, binds a real port, or runs the Render_Script.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-install-showcase, Property N: <title>` and `// **Validates: Requirements X.Y**`. P102 sits under task 3 because it needs the new `checkBuild` rules. After this spec the next free property number is P105.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.8, so the property test tasks never edit the same file.
- Files edited by more than one task, always in different waves: `scripts/screenshots/server.ts` (1.6 and 6.2) and `scripts/screenshots/composition.ts` (1.5 and 6.7).
- Task 8.1 and task 8.2 belong in one commit: between them `pnpm test` stays green (no non-optional test reads the committed screenshot files), but `pnpm check:pwa` on a fresh build fails until the seven files exist. `tests/showcase.test.ts` (8.3) is written only after the render, because it reads the committed files.
- Task 8.2 needs Chrome; it is available on the maintainer's macOS machine. The visual quality, the real capture states, font fallback, and the install dialogs cannot be verified by the tests; the Render_Script's run-time checks and the README manual checklist (task 9.4) cover them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.4", "1.6"] },
    { "id": 1, "tasks": ["1.3", "1.5", "1.7", "1.9", "1.11"] },
    { "id": 2, "tasks": ["1.8", "1.10"] },
    { "id": 3, "tasks": ["1.12", "1.13", "1.14", "1.15"] },
    { "id": 4, "tasks": ["2"] },
    { "id": 5, "tasks": ["3.1", "3.3", "4.1"] },
    { "id": 6, "tasks": ["3.2", "3.4", "4.2"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6.1", "6.2", "6.3", "6.4", "6.6", "6.7", "6.8"] },
    { "id": 9, "tasks": ["6.5", "6.10", "6.11", "6.12", "6.13", "6.14"] },
    { "id": 10, "tasks": ["6.9"] },
    { "id": 11, "tasks": ["6.15", "6.16"] },
    { "id": 12, "tasks": ["7"] },
    { "id": 13, "tasks": ["8.1"] },
    { "id": 14, "tasks": ["8.2"] },
    { "id": 15, "tasks": ["8.3", "9.1", "9.2", "9.3", "9.4"] },
    { "id": 16, "tasks": ["10"] }
  ]
}
```
