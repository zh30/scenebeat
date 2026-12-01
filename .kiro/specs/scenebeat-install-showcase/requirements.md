# Requirements Document

## Introduction

This feature turns Chrome's install dialog for SceneBeat into a small store page. Today the Richer_Install_Dialog shows little more than the logo, because `public/screenshots/wide.png` (1280x720) and `public/screenshots/narrow.png` (750x1334) are placeholders written by `pnpm generate:pwa-assets` and the manifest `description` is one short sentence. This spec replaces them with a Showcase_Set of store-style screenshots (a headline, a short subline, and a real capture of the app) and a richer App_Description, adds a hand-run Render_Script that produces the screenshots from the real app, and adds checks that keep the screenshots within Chrome's rules. It builds on `.kiro/specs/scenebeat-pwa/` and the later specs; all their requirements remain in force except the criteria this spec replaces (Requirement 9).

**Current state (the starting point).** `src/pwa/manifest.ts` declares two screenshots (`./screenshots/wide.png`, `./screenshots/narrow.png`) and `APP_DESCRIPTION` ("Paste a transcript and SceneBeat turns it into an animated storyboard you can preview and download.", 101 characters), which equals `<meta name="description">`, `og:description`, and `twitter:description` in `index.html` (pwa criterion 1.2; `tests/manifest.test.ts`, `tests/ogImage.test.ts`). `scripts/generate-pwa-assets.ts` writes the placeholder screenshots only when they are missing. The Workbox `globPatterns` include `png`, so the screenshots are precached today; only `og-image.png` is in `globIgnores`. `pnpm check:pwa` (`scripts/check-pwa-build.ts`) checks required files, precache coverage of HTML, JS, CSS, and `icons/`, and root-absolute URLs, but no screenshot rule. `pnpm render:og-image` renders `scripts/og/og-image.html` with headless Chrome (`--headless=new --screenshot`, `CHROME_PATH` override) and checks the PNG size.

**Research basis.** web.dev, "How to add Richer Install UI to your web app" (https://web.dev/articles/web-apps/richer-install-ui): the dialog is built from the manifest `description` and `screenshots`; Chrome shows up to 8 screenshots per form factor; `form_factor` `wide` is used on desktop and `narrow` on mobile; each side must be 320 to 3840 px; the long side must be at most 2.3 times the short side; screenshots of the same form factor must have the same aspect ratio; only PNG and JPEG are supported; each entry should give `sizes`, `type`, and `label`; the description is truncated after about 7 lines (about 324 characters).

**What changes.**

1. **Showcase_Set.** Four wide (1280x720) and three narrow (750x1334) Showcase_Screenshots, each selling one point, in a fixed order with the strongest pitch first, each with a descriptive label.
2. **App_Description.** A description of 250 to 310 characters (at most 324) covering transcript to animated scenes, the scene types, presenting full screen, the exports, and offline and private use.
3. **Render_Script.** `pnpm render:screenshots` captures the real Production_Build in headless Chrome in fixed app states, composes each capture into a Showcase_Template, and writes the files under `public/screenshots/`. It runs by hand, never in `pnpm build` or CI.
4. **Precache exclusion.** Screenshots leave the Service_Worker Precache, as `og-image.png` already does.
5. **Rule checks.** `pnpm check:pwa` and the test suite enforce the Screenshot_Rules and the App_Description length.

**What does not change.** The app UI and behaviour, the Storyboard JSON, Saved_Work, the exports, the layout, Presenter_Mode, the icons, the favicon, the OG image, the shortcuts, the share target, and the launch handler. No runtime dependency and no network request in app code are added.

**Testable pure logic.** The Screenshot_Checker and the Image_Size_Reader are pure functions over manifest data and file bytes, and the precache exclusion rule is part of the pure `checkBuild`. Criteria marked "(candidate property)" are proposed for property tests. Property numbering continues from P100.

**Decisions.** Choices made by the project owner are recorded in the Decisions section, including the answers to the former Open Questions (Decisions 11 to 13); choices this document makes where the request was silent are listed after them. No question is open.

## Glossary

- **SceneBeat**, **Scene**, **Storyboard**, **Player**: As defined in the `scenebeat-mvp` glossary.
- **Aspect_Ratio**: As defined in the `scenebeat-edit-export` glossary.
- **Web_App_Manifest**, **Service_Worker**, **App_Shell**, **Precache**, **Base_Relative_URL**, **Production_Build**, **Dev_Server**, **Install_UI**, **Update_Prompt**, **Offline_Ready_Notice**, **Notice_Area**, **Replace_Confirmation**, **Launch_Intent**: As defined in the `scenebeat-pwa` glossary.
- **Wide_Layout**, **Compact_Layout**, **Tab_Bar**, **Stage_Frame**, **Preview_Panel**, **Scenes_Panel**, **Download_Panel**: As defined in the `scenebeat-app-layout` glossary.
- **Template_Chip**: As defined in the `scenebeat-scene-list` glossary.
- **Settled_Frame**, **Fallback_View**: As defined in the `scenebeat-scene-visuals` glossary.
- **Presenter_Mode**, **Presentation_Surface**, **Presenter_Controls**: As defined in the `scenebeat-presenter-mode` glossary.
- **Project_Repository**: The SceneBeat source repository, including `src/`, `tests/`, `scripts/`, `public/`, and `.kiro/`.
- **Richer_Install_Dialog**: Chrome's install dialog that shows the Web_App_Manifest `description` and `screenshots` next to the app name and icon (desktop: `wide` screenshots; Android: `narrow` screenshots).
- **Form_Factor**: The manifest screenshot field `form_factor`, `wide` or `narrow`.
- **Showcase_Screenshot**: One committed image under `public/screenshots/` declared in the Web_App_Manifest: a store-style composition of a Headline, a Subline, the SceneBeat brand mark, and one or more App_Captures.
- **Showcase_Set**: The ordered list of all Showcase_Screenshots: the Wide_Set followed by the Narrow_Set.
- **Wide_Set**: The Showcase_Screenshots with Form_Factor `wide`, each 1280x720 pixels.
- **Narrow_Set**: The Showcase_Screenshots with Form_Factor `narrow`, each 750x1334 pixels.
- **Headline**: The large line of marketing text of a Showcase_Screenshot that states its selling point.
- **Subline**: The short supporting sentence under the Headline.
- **App_Capture**: A pixel capture of the real SceneBeat Production_Build (the whole App_Frame, the Stage_Frame, or the Presentation_Surface) taken by the Render_Script in an App_State.
- **App_State**: The state SceneBeat is put in before an App_Capture: the Layout_Mode, Aspect_Ratio, active Panel or Presenter_Mode, and selected Scene.
- **Showcase_Template**: An HTML file under `scripts/screenshots/` that lays out a Headline, a Subline, the brand mark, and App_Captures at the exact pixel size of its Form_Factor.
- **Showcase_Definition**: The single list in the Project_Repository that names, for each Showcase_Screenshot, its file name, Form_Factor, label, Headline, Subline, Showcase_Template, and App_States.
- **Render_Script**: The Node-only script run by `pnpm render:screenshots` that produces the Showcase_Set.
- **Capture_Server**: The local static file server that the Render_Script starts to serve `dist/` to headless Chrome.
- **Capture_Profile**: The temporary, empty Chrome user data directory that the Render_Script creates for one run and deletes afterwards.
- **App_Description**: The text of `APP_DESCRIPTION` in `src/pwa/manifest.ts`, used as the Web_App_Manifest `description`.
- **Description_Limit**: 324 characters, the length after which the Richer_Install_Dialog truncates the description.
- **Screenshot_Rules**: The rules of Requirement 6 that every manifest screenshot entry and its file must meet.
- **Screenshot_Checker**: The pure function that takes the manifest screenshot entries and the bytes of each referenced file and returns one problem message per broken Screenshot_Rule (an empty list means the screenshots pass).
- **Image_Size_Reader**: The pure function that reads the format (PNG or JPEG) and the pixel width and height from the header bytes of an image file, or reports that the bytes are neither.
- **Build_Checker**: `checkBuild` in `scripts/check-pwa-build.ts` and its CLI `pnpm check:pwa`.

## Requirements

### Requirement 1: Manifest Screenshot Entries

**User Story:** As a visitor deciding whether to install SceneBeat, I want the install dialog to show several pictures of the app, so that I understand what it does before I install it.

#### Acceptance Criteria

1. THE Web_App_Manifest SHALL list the Showcase_Set as its `screenshots`: the four Wide_Set entries first, then the three Narrow_Set entries, each in the order of Requirement 2.
2. THE Web_App_Manifest SHALL give every screenshot entry the fields `src`, `sizes`, `type`, `form_factor`, and `label`, with `sizes` `1280x720` for the Wide_Set and `750x1334` for the Narrow_Set.
3. THE Web_App_Manifest SHALL express every screenshot `src` as a Base_Relative_URL of the form `./screenshots/<file name>`.
4. THE Web_App_Manifest SHALL give every screenshot a `label` that describes what the image shows (the selling point and the visible app state) in one English sentence of at most 120 characters, unique within the Showcase_Set.
5. THE Project_Repository SHALL derive the manifest screenshot entries and the Render_Script outputs from the same Showcase_Definition, so that file names, Form_Factors, sizes, labels, and order agree.
6. THE Project_Repository SHALL contain no file under `public/screenshots/` other than the files of the Showcase_Set, so that the placeholders `wide.png` and `narrow.png` are removed.

### Requirement 2: Showcase Content and Order

**User Story:** As the project owner, I want each screenshot to sell one point and the first one to carry the strongest pitch, so that a visitor who sees only the first image still gets why SceneBeat is useful.

#### Acceptance Criteria

1. THE Showcase_Set SHALL contain these Wide_Set entries, in this order (Headline and Subline are the texts to render; the design may refine wording within criterion 2.4):

   | # | File | Selling point | Headline | Subline | App_State |
   |---|---|---|---|---|---|
   | W1 | `wide-1-instant.png` | Paste text, scenes appear at once | Paste a transcript. Get animated scenes. | SceneBeat splits it into scenes and picks a style for each sentence. | Wide_Layout, 16:9, sample transcript, the first big-number Scene selected, Settled_Frame on the stage |
   | W2 | `wide-2-styles.png` | Four scene styles | Four scene styles, chosen for you | Big numbers, quotes, timelines, and keyword highlights. | Four Stage_Frame captures at 16:9, one Settled_Frame each of the first big-number, quote, timeline, and keyword-highlight Scene of the sample |
   | W3 | `wide-3-present.png` | Present full screen | Present full screen | Step through scenes with arrow keys or a clicker. | Presentation_Surface at 16:9 on a quote Scene, Settled_Frame, Presenter_Controls shown |
   | W4 | `wide-4-export.png` | Export video, subtitles, JSON | Export video, subtitles, and JSON | MP4 or WebM, SRT or WebVTT, and the storyboard. Made on your device. | Wide_Layout, Download_Panel in view, sample transcript, 16:9 |

2. THE Showcase_Set SHALL contain these Narrow_Set entries, in this order:

   | # | File | Selling point | Headline | Subline | App_State |
   |---|---|---|---|---|---|
   | N1 | `narrow-1-instant.png` | Paste text, scenes appear at once | Paste text. Get scenes. | Animated scenes for Reels, Shorts, and TikTok. | Compact_Layout, Preview tab, 9:16, sample transcript, the first big-number Scene selected, Settled_Frame |
   | N2 | `narrow-2-styles.png` | Four scene styles | Four scene styles | Each sentence gets a big number, quote, timeline, or keyword scene. | Compact_Layout, Scenes tab, sample transcript, list scrolled to the top showing Template_Chips of all four templates |
   | N3 | `narrow-3-offline.png` | Works offline, nothing uploaded | Works offline. Nothing uploaded. | Install it, and your transcript never leaves your phone. | Compact_Layout, Download tab, sample transcript, 9:16 |

3. THE Showcase_Screenshot SHALL show at least one App_Capture of the unmodified Production_Build; the Render_Script SHALL change the app only through user-equivalent interactions (launch URL, clicks, key presses, viewport size), and the Showcase_Template SHALL add only the Headline, the Subline, the brand mark, a frame, and shadows.
4. THE Headline of every Showcase_Screenshot SHALL have at most 40 characters and the Subline at most 75 characters, in English.
5. THE App_Capture of every Showcase_Screenshot SHALL show SceneBeat's own UI and the built-in sample transcript only, with no Notice_Area notice, Update_Prompt, Offline_Ready_Notice, Install_UI button, Replace_Confirmation, text cursor, or browser UI visible.

### Requirement 3: Showcase Template Appearance

**User Story:** As a visitor, I want the screenshots to be readable at the small size of the install dialog and to look like SceneBeat, so that they inform me instead of looking like noise.

#### Acceptance Criteria

1. THE Showcase_Template SHALL use the SceneBeat dark theme (`#121110` base with the brand gradients of `scripts/og/og-image.html`), the orange play-mark, and the system sans font stack, with no downloaded or bundled font and no network request.
2. THE Showcase_Template SHALL render the Headline at a font size of at least 48 px in the Wide_Set and at least 64 px in the Narrow_Set, and the Subline at least 24 px and 32 px respectively, measured in output pixels.
3. THE Showcase_Template SHALL render the Headline and the Subline with a contrast ratio of at least 4.5:1 against the background behind them.
4. THE Showcase_Template SHALL fit the Headline in at most 2 lines and the Subline in at most 2 lines, with no text clipped or overflowing the image.
5. THE Showcase_Template SHALL keep all text and the brand mark at least 48 px (Wide_Set) or 56 px (Narrow_Set) from the image edges.
6. THE Showcase_Template SHALL give the App_Captures at least 45% of the image area.
7. THE Showcase_Template SHALL scale every App_Capture without distortion (equal horizontal and vertical scale) and with a downscale factor of at most 2 from the captured device pixels, so that the app UI stays sharp.

### Requirement 4: App Description

**User Story:** As a visitor reading the install dialog, I want a short paragraph that says what SceneBeat does and why it is safe to try, so that I can decide in a few seconds.

#### Acceptance Criteria

1. THE App_Description SHALL have between 250 and 310 characters, and at most the Description_Limit of 324 characters.
2. THE App_Description SHALL mention: turning a transcript into animated scenes; the four scene types (big numbers, quotes, timelines, keyword highlights); presenting full screen; the exports (video, subtitles, storyboard JSON); and that SceneBeat runs in the browser, works offline, and uploads nothing.
3. THE App_Description SHALL state the core pitch (transcript to animated scenes) in its first sentence, and that first sentence SHALL have at most 160 characters, so that search results and link previews that cut the text still carry it.
4. THE App_Description SHALL be this text, unless the design refines its wording within criteria 4.1 to 4.3: "Paste a podcast or video transcript and SceneBeat turns it into animated scenes: big numbers, quotes, timelines, and keyword highlights. Present them full screen or export a silent video, SRT or WebVTT subtitles, and storyboard JSON. It runs in your browser and works offline; nothing is uploaded." (297 characters).
5. THE HTML entry page SHALL set `<meta name="description">`, `og:description`, and `twitter:description` to the App_Description, as pwa criterion 1.2 requires (see Decision 11).
6. THE Project_Repository SHALL leave `og:title`, `twitter:title`, `og:image:alt`, `twitter:image:alt`, and the `<title>` element unchanged.

### Requirement 5: Render Script

**User Story:** As the maintainer, I want one command that regenerates every screenshot from the real app, so that the install dialog stays truthful when the UI changes.

#### Acceptance Criteria

1. THE Project_Repository SHALL provide `pnpm render:screenshots`, which runs the Render_Script with `tsx`, and SHALL NOT run the Render_Script from `pnpm build`, `pnpm test`, or the CI and deploy workflows.
2. IF `dist/index.html` is missing, THEN THE Render_Script SHALL exit with code 1 and a message telling the user to run `pnpm build` first, and SHALL leave `public/screenshots/` unchanged.
3. WHEN the Render_Script runs, THE Render_Script SHALL serve `dist/` through a Capture_Server bound to `127.0.0.1` on a free port, serving only files inside `dist/` (requests that resolve outside `dist/` get status 404), and SHALL stop the Capture_Server before it exits.
4. THE Render_Script SHALL locate Chrome as `render:og-image` does (`CHROME_PATH` first, then the default install paths of macOS, Linux, and Windows), and IF no Chrome executable is found, THEN THE Render_Script SHALL exit with code 1 and a message naming `CHROME_PATH`.
5. THE Render_Script SHALL run headless Chrome with a new Capture_Profile, so that no Saved_Work, install flag, offline-ready flag, or Service_Worker from an earlier session affects the captures, and SHALL delete the Capture_Profile before it exits.
6. THE Render_Script SHALL open SceneBeat at `./?action=sample` on the Capture_Server, so that the sample transcript is loaded through the existing Launch_Intent with no Replace_Confirmation.
7. THE Render_Script SHALL capture Wide_Set App_States at a 1280x800 CSS px viewport (the Presenter_Mode App_State of W3 at 1280x720, a 16:9 screen, so the full-screen stage has no letterbox) and Narrow_Set App_States at a 390x844 CSS px viewport, all at device pixel ratio 2, with the reduced-motion preference emulated as off.
8. WHEN the Render_Script has put SceneBeat into an App_State, THE Render_Script SHALL take the App_Capture at least 1500 ms after the last interaction, with playback paused, so that the stage shows the Settled_Frame.
9. IF an App_Capture shows the Fallback_View instead of the canvas stage, or a required element of its App_State (Scene row, tab, Present button, Presentation_Surface, Download_Panel) is not found within 10 s, THEN THE Render_Script SHALL exit with code 1 naming the Showcase_Screenshot and the missing element.
10. WHEN all App_Captures are taken, THE Render_Script SHALL render each Showcase_Template in headless Chrome at the exact output size of its Form_Factor and SHALL verify with the Image_Size_Reader that each output has that size.
11. IF a Headline or Subline overflows its box or exceeds 2 lines in the rendered Showcase_Template, THEN THE Render_Script SHALL exit with code 1 naming the Showcase_Screenshot.
12. THE Render_Script SHALL write the Showcase_Set to `public/screenshots/` only after every Showcase_Screenshot has rendered and passed the Screenshot_Checker, and IF any step fails, THEN THE Render_Script SHALL leave every existing file under `public/screenshots/` unchanged.
13. WHEN the Render_Script succeeds, THE Render_Script SHALL print each written file with its pixel size and file size, and exit with code 0.
14. WHEN the Render_Script runs twice on the same Production_Build and Chrome version, THE Render_Script SHALL produce Showcase_Screenshots with the same layout and content (byte-identical output is not required).
15. THE Render_Script SHALL drive Chrome with Node built-ins only (child process, `fetch`, and `WebSocket` over the Chrome DevTools Protocol), adding no runtime dependency and no devDependency (see Decision 12).
16. THE Render_Script SHALL live in `scripts/`, with its Showcase_Templates under `scripts/screenshots/`, and SHALL never be imported by `src/`.

### Requirement 6: Screenshot Rules

**User Story:** As the maintainer, I want the screenshots checked against Chrome's rules, so that a wrong size or ratio never silently drops them from the install dialog.

#### Acceptance Criteria

1. THE Screenshot_Checker SHALL report a problem for every screenshot entry whose `form_factor` is not `wide` or `narrow`, whose `type` is not `image/png` or `image/jpeg`, or whose `label` is empty or only whitespace.
2. THE Screenshot_Checker SHALL report a problem for every screenshot entry whose file is missing, whose file bytes the Image_Size_Reader identifies as a format other than the declared `type`, or whose pixel width and height differ from the declared `sizes`.
3. THE Screenshot_Checker SHALL report a problem for every screenshot whose width or height is below 320 px or above 3840 px, or whose long side exceeds 2.3 times its short side.
4. THE Screenshot_Checker SHALL report a problem when two screenshots of the same Form_Factor have different aspect ratios, comparing width and height exactly (`w1 × h2 = w2 × h1`).
5. THE Screenshot_Checker SHALL report a problem when a Form_Factor has more than 8 screenshots, when the `wide` or `narrow` Form_Factor has no screenshot, or when two entries share a `label` or a `src`.
6. THE Screenshot_Checker SHALL report a problem for every screenshot `src` that is not a Base_Relative_URL.
7. THE Screenshot_Checker SHALL report a problem for every screenshot file larger than 1 MiB (1,048,576 bytes).
8. FOR ALL lists of screenshot entries and file contents, THE Screenshot_Checker SHALL return an empty list exactly when every rule of criteria 6.1 to 6.7 holds, and at least one problem naming the entry's `src` for each broken rule (candidate property).
9. FOR ALL widths and heights from 1 to 3840 px, THE Image_Size_Reader SHALL return the same width, height, and format for a PNG encoded by `scripts/png.ts` and for a JPEG start-of-frame header built with that size, and SHALL report "unknown format" for byte strings that start with neither signature (candidate property).
10. THE Screenshot_Checker and the Image_Size_Reader SHALL be pure and deterministic: no file system access, no clock, and no exceptions for any input.

### Requirement 7: Build and Precache Checks

**User Story:** As the maintainer, I want `pnpm check:pwa` to catch screenshot and description mistakes in the built app, so that CI fails before a bad install dialog ships.

#### Acceptance Criteria

1. THE Production_Build SHALL exclude every file under `screenshots/` from the Service_Worker Precache, in addition to `og-image.png`, so that an install downloads no screenshot.
2. THE Production_Build SHALL keep the Showcase_Set files in `dist/screenshots/`, copied from `public/screenshots/`, so that the Richer_Install_Dialog can fetch them.
3. WHEN the Build_Checker checks a build directory, THE Build_Checker SHALL run the Screenshot_Checker on the screenshot entries of the built `manifest.webmanifest` and the files of the build directory, and SHALL report each problem.
4. THE Build_Checker SHALL report a problem for every Precache URL that names a file under `screenshots/` or the file `og-image.png`.
5. THE Build_Checker SHALL report a problem when the built manifest `description` is missing, empty, or longer than the Description_Limit.
6. FOR ALL build file maps, THE Build_Checker SHALL report exactly one precache-exclusion problem for each Precache URL under `screenshots/` or equal to `og-image.png`, and none for other Precache URLs (candidate property).
7. THE Build_Checker SHALL keep every check of pwa criterion 17.7 (required files, precache coverage of HTML, JS, CSS, and `icons/`, and no root-absolute URLs) and its exit codes 0 and 1.
8. WHEN `pnpm build` runs, THE Production_Build SHALL use only the committed Showcase_Set files, with no Chrome, image generation, or network access (pwa criterion 2.6).

### Requirement 8: Asset Ownership and Tests

**User Story:** As the maintainer, I want one owner for each committed image and tests that pin the result, so that a later script run or edit cannot bring the placeholders back.

#### Acceptance Criteria

1. THE `pnpm generate:pwa-assets` script SHALL write no file under `public/screenshots/`, and SHALL keep regenerating the favicon and icons as before.
2. THE Render_Script SHALL be the only script that writes files under `public/screenshots/`.
3. THE Project_Repository SHALL contain tests that check the manifest `screenshots` against the Showcase_Definition (order, file names, Form_Factors, sizes, types, labels) and run the Screenshot_Checker on the committed files under `public/screenshots/`, expecting no problem.
4. THE Project_Repository SHALL contain tests that check the App_Description length (criteria 4.1 and 4.3), its equality with the three description meta tags of `index.html`, and that the Workbox configuration ignores `og-image.png` and `screenshots/**`.
5. THE Project_Repository SHALL contain unit tests for the Screenshot_Checker covering one failing example for each rule of criteria 6.1 to 6.7, and for the Build_Checker covering a precached screenshot, a missing screenshot file, a size mismatch, and a description longer than 324 characters.
6. THE Project_Repository SHALL contain unit tests for the Capture_Server's path resolution covering a file inside `dist/`, `../` traversal, an encoded traversal (`%2e%2e/`), and an absolute path, with the last three resolving to 404.
7. THE Project_Repository SHALL implement each correctness property chosen in the design as one fast-check property test file `tests/properties/pNN-<name>.property.test.ts` with at least 100 runs, numbered from P100, each carrying the `Feature: scenebeat-install-showcase, Property N: <text>` comment and its `**Validates: Requirements X.Y**` line.
8. THE Project_Repository SHALL keep the test suite free of Chrome: no test SHALL start a browser, a Capture_Server on a real port, or the Render_Script.
9. THE Project_Repository SHALL document, in the design, a manual check covering: the Richer_Install_Dialog in desktop Chrome or Edge (Wide_Set shown, in order, with the full App_Description), Chrome on Android (Narrow_Set shown), DevTools Application > Manifest with no screenshot warning, and DevTools Application > Cache Storage with no screenshot entry.

### Requirement 9: Changes to Earlier Specs, Documentation, and Scope

**User Story:** As the project owner, I want the replaced rules and the scope stated exactly, so that nobody follows an outdated criterion.

#### Acceptance Criteria

1. THE SceneBeat specs SHALL treat pwa criterion 2.4 (two screenshots, one wide at 1280x720 and one narrow at 750x1334) as replaced by Requirement 1 and Requirement 2 of this spec; pwa criteria 1.2, 1.7, 2.5, 2.6, 17.2, and 17.7 remain in force and apply to the Showcase_Set.
2. THE SceneBeat specs SHALL treat the pwa App_Shell definition as narrowed: the Precache covers the App_Shell except `og-image.png` and the files under `screenshots/`, which stay in the Production_Build but are fetched only by crawlers and the Richer_Install_Dialog.
3. THE Project_Repository SHALL update the steering files: in `tech.md`, the `render:screenshots` script row, the narrowed `generate:pwa-assets` row, the `check:pwa` row, and the precache exclusion; in `structure.md`, the Render_Script, `scripts/screenshots/`, the Showcase_Definition, and the new file names under `public/screenshots/`; in `product.md`, the Richer_Install_Dialog under the Install item.
4. THE Project_Repository SHALL update the README section on screenshots to describe `pnpm build && pnpm render:screenshots` instead of the manual DevTools capture of placeholders.
5. THE SceneBeat scope of this spec SHALL exclude: changes to the app UI or behaviour; iOS-specific install UI (Safari ignores manifest screenshots); localized or bilingual manifests and screenshot sets; Play Store, TWA, or other store listings; animated screenshots or video previews; screenshots without `form_factor`; and running the Render_Script in CI.

## Candidate Correctness Properties

Numbering continues from P99 (`scenebeat-presenter-mode`). The design chooses the final list and the pure functions that carry them.

- **P100: Screenshot checker model.** For any list of screenshot entries (generated Form_Factors, types, sizes, labels, `src` values) and any map from `src` to file bytes (valid PNG and JPEG headers of generated sizes, wrong formats, missing files, oversized files), the Screenshot_Checker returns no problem exactly when a reference implementation of criteria 6.1 to 6.7 finds every rule satisfied, and for each broken rule returns at least one problem naming the entry's `src`. Validates 6.1 to 6.8.
- **P101: Image size round trip.** For any width and height in [1, 3840], the Image_Size_Reader returns that width, height, and `image/png` for `encodePng` output and `image/jpeg` for a synthetic JPEG with a start-of-frame segment of that size (after any number of preceding APPn segments); for any byte string with neither signature it reports an unknown format without throwing. Validates 6.9, 6.10.
- **P102: Precache exclusion.** For any build file map whose `sw.js` precache list mixes App_Shell files with files under `screenshots/` and `og-image.png`, the Build_Checker reports exactly one precache-exclusion problem per excluded URL and none for the others, while its existing problems are unchanged. Validates 7.4, 7.6.

Criteria 1.1 to 1.6, 2.1, 2.2, 4.1 to 4.6, 7.1, 7.2, 7.5, and 8.1 to 8.6 are example or smoke tests over fixed data. The template appearance (Requirement 3) and the Render_Script behaviour in Chrome (Requirement 5) are checked by the Render_Script itself at run time and by the manual check of criterion 8.9.

## Decisions

The following choices were confirmed by the project owner. The requirements above already follow them.

1. **Style.** Store-style marketing screenshots: a large Headline and a short Subline with a real App_Capture inside, rendered from HTML templates with headless Chrome, like `pnpm render:og-image` (criteria 2.3, 5.10).
2. **Language.** English only, matching the manifest `lang` `en` and the English UI; bilingual sets are out of scope (criteria 2.4, 9.5).
3. **Set size and order.** Four wide (1280x720) and three narrow (750x1334) screenshots, one selling point each, strongest pitch first, each with a descriptive label (Requirements 1 and 2).
4. **Selling points.** Paste text and scenes appear at once; four scene styles; present full screen; export video, subtitles, and storyboard JSON; works offline and nothing is uploaded (criteria 2.1, 2.2).
5. **Description.** About 250 to 300 characters, at most 324, covering transcript to animated scenes, scene types, presenting, exports, and offline and private use (Requirement 4).
6. **Render command.** A hand-run `pnpm render:screenshots` that captures the real built app and composes the captures into templates; outputs are committed under `public/screenshots/`; never run by `pnpm build` (Requirement 5).
7. **Precache.** Screenshots are excluded from the Service_Worker Precache like `og-image.png`, and `pnpm check:pwa` keeps passing with updated rules (Requirement 7).
8. **Enforcement.** `pnpm check:pwa` and the tests enforce the Screenshot_Rules and the description length (Requirements 6, 7, and 8).
9. **Dependencies.** No runtime dependencies; dev tooling only if clearly needed, preferring the existing headless Chrome approach (criterion 5.15).
10. **Scope.** No app UI changes, no iOS-specific install UI, no localized manifests, no Play Store or TWA listings, no animated screenshots or video (criterion 9.5).
11. **Meta description** (former Open Question 1). `<meta name="description">`, `og:description`, and `twitter:description` stay identical to the longer App_Description, as pwa criterion 1.2, `tests/manifest.test.ts`, and `tests/ogImage.test.ts` already require. The first sentence fits in 160 characters (criterion 4.3), so search results and link previews that cut the text still show the pitch, and no earlier criterion or test changes (criterion 4.5).
12. **Chrome driver** (former Open Question 2). The Render_Script drives headless Chrome over the Chrome DevTools Protocol with Node built-ins only (child process, `fetch`, and the global `WebSocket` of Node 22 and later); no `puppeteer`, `puppeteer-core`, or other package is added (criterion 5.15).
13. **Image format** (former Open Question 3). The Showcase_Set is PNG. If any file of the set exceeds 1 MiB (criterion 6.7), the whole set switches to JPEG at quality 85 (Chrome's `Page.captureScreenshot` supports it), keeping one type per set and changing the `.png` names to `.jpg`.

### Choices made in this document

The request left these open; the criteria follow them, and the owner can change any of them during review.

1. **Capture source.** The Production_Build from `dist/`, served by the Render_Script's own Capture_Server, instead of the Dev_Server (which lacks the Service_Worker and differs from production) or `pnpm preview` (an extra process to manage). A fresh Capture_Profile keeps notices and saved work out of the captures (criteria 5.2, 5.3, 5.5).
2. **Viewports.** 1280x800 CSS px (Wide_Layout; 1280x720 for the W3 presentation, approved by the project owner after the first render showed a letterbox bar under the stage) and 390x844 CSS px (Compact_Layout, a common phone size), both at device pixel ratio 2, so that downscaled captures stay sharp (criteria 3.7, 5.7).
3. **App states per screenshot.** As in the tables of criteria 2.1 and 2.2: the big-number Scene leads (the most visual template), the narrow set uses 9:16 (the phone video shape), and the presenter capture shows the Presenter_Controls so the image reads as "presenting" rather than "a video".
4. **File names.** `wide-<n>-<point>.png` and `narrow-<n>-<point>.png`; the placeholders `wide.png` and `narrow.png` are deleted (criterion 1.6).
5. **Placeholder ownership.** `generate:pwa-assets` stops writing screenshots altogether, instead of writing placeholders when files are missing, because the new file names would otherwise bring placeholders back next to the real set (criteria 8.1, 8.2).
6. **File size limit.** At most 1 MiB per file, the limit `tests/ogImage.test.ts` already uses for the OG image (criterion 6.7).
