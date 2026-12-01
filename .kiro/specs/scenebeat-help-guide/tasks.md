# Implementation Plan: scenebeat-help-guide

## Overview

The plan adds the in-app user guide in TypeScript, following the migration plan of `design.md`. It runs after `scenebeat-webmcp` is implemented, so the App wiring and the `ai-assistant` Guide_Section build on its result (the combined Replace_Confirmation state with its Agent_Confirmation, `start_presentation`, and `TOOL_NAMES` in `src/core/webmcpTools.ts`). It starts with the pure modules (the Guide_Checker and Table_Of_Contents derivation in `src/core/guide.ts`, the Help_Gate, the Article_Region scroll arithmetic, and the Guide_Image_Checker) with their property tests P115 to P118. Then come the content modules (the App_State additions in `src/pwa/showcase.ts`, the Guide_Image_Definition, and the full Guide_Content copy), the components and the CSS block, and the App and App_Bar wiring through the Help_Gate. The Render_Script gains the `--set` option, a keyboard step, the guide composition, and the two-directory atomic swap; task 9 renders the eight Guide_Images locally with Chrome on macOS and reviews them. The Build_Checker rules for `dist/guide/`, the component, CSS, content, image, and repo tests, the steering files, the README, and the final checkpoint follow. The scene pipeline, the Storyboard JSON, Saved_Work, the exports, the layout breakpoints, the Tab_Bar, the panels, the Player, Presenter_Mode behaviour, the Web_App_Manifest, the Showcase_Set and its rules, and the Service_Worker strategy do not change, `vite.config.ts` does not change, and no dependency or devDependency is added. All commands use pnpm.

## Tasks

- [x] 1. Add the pure modules
  - [x] 1.1 Implement the Guide_Content model, the Table_Of_Contents derivation, and the Guide_Checker in `src/core/guide.ts`
    - Export the types of the design (`Inline` with `strong`, `code`, `ui`, and `keys`; `RichText`; `NoteTone`; `GuideBlock` with `paragraph`, `subheading`, `list`, `table`, `note`, and `figure`; `GuideSection`; `GuideImageRef`; `KeyLabel`; `ContentsEntry`; `GuideRule`; `GuideProblem`)
    - Export `KEY_LABELS` (glyph and spoken name for `ArrowRight`, `ArrowLeft`, `ArrowUp`, `ArrowDown`, `PageDown`, `PageUp`, `' '`, `Enter`, `Backspace`, `Home`, `End`, `Escape`, `Tab`, `Alt`, `Shift`), `keyLabel` (falls back to the key itself), `NOTE_TITLES` (tip "Tip", limit "Browser support", privacy "Privacy"), `SECTION_ID_PATTERN`, `HEADING_ID_PREFIX = 'sb-guide-'`, `sectionHeadingId`, and `tableOfContents` (one entry per section in order; a non-array gives `[]`)
    - Export `MAX_ALT_LENGTH = 250` (code points), `checkGuide(sections: unknown, images: unknown)` implementing the Guide_Checker rule table of the design (`duplicate-id`, `id-format`, `empty-title`, `empty-subheading`, `empty-section`, `ragged-table`, `unknown-figure`, `empty-alt`, `long-alt`, `empty-caption`, `unused-image`) with section problems first in section order and image problems after in image order, and `formatGuideProblem` (`guide <subject>: [<rule>] <message>`)
    - Read every field through `typeof` and `Array.isArray` checks so nothing throws; no React, DOM, clock, or I/O
    - _Requirements: 5.1, 5.5, 5.6, 6.1, 6.6, 6.7, 6.8, 6.9_

  - [x] 1.2 Implement the Help_Gate in `src/core/helpGate.ts`
    - Export `HelpGateState`, `HelpGateEvent` (`open-help`, `close-help`, `confirm-opened`, `confirm-closed`, `presenter-opened`, `presenter-closed`, `sync`), `INITIAL_HELP_GATE`, `helpGateStep` with the event table of the design (returns the same object when nothing changes; `close-help` while open increments `userCloses`; `confirm-opened` and `presenter-opened` close the Help_Dialog without touching `userCloses`; `sync` applies the confirm event first, then the presenter event), `HelpGateView`, and `helpGateView` (`buttonShown = !presenting`, `buttonEnabled` true whenever shown, `dialogOpen = help && !confirm && !presenting`)
    - _Requirements: 1.7, 3.1, 3.5, 3.6, 3.9_

  - [x] 1.3 Implement the Article_Region scroll arithmetic in `src/core/guideScroll.ts`
    - Export `RegionMetrics`, `sectionScrollTop` (heading offset minus gap, clamped to `[0, scrollHeight − clientHeight]`), `activeSectionIndex` (last heading at or above `scrollTop + threshold`; 0 when none; -1 for an empty list), `ScrollKey`, and `scrollKeyTarget` (ArrowDown/ArrowUp ± 40, PageDown/PageUp and Space/Shift+Space ± (clientHeight − 40), Home 0, End the maximum; `null` for other keys and with Alt, Ctrl, or Meta; clamped)
    - _Requirements: 3.3, 5.2_

  - [x] 1.4 Implement the Guide_Image_Checker in `scripts/guideImageRules.ts`
    - Export `MAX_GUIDE_IMAGE_BYTES = 524_288`, `MAX_GUIDE_SET_BYTES = 2_097_152`, `MAX_GUIDE_SIDE = 1600`, `GuideImageRule`, `GuideImageProblem`, `GuideImageSpec`, `checkGuideImages(specs: unknown, files)` implementing the Guide_Image rule table of the design (`missing-file`, `format`, `size`, `odd-side`, `max-side`, `file-size`, `duplicate-file`, `extra-file`, `total-size`) with its subjects and ordering (spec index, then `extra-file` in sorted name order, then `total-size`), `formatGuideImageProblem` (`guide/<subject>: [<rule>] <message>`), and `DEFINITION_RULES` (`odd-side`, `max-side`, `duplicate-file`)
    - Reads image headers with `readImageSize` from `scripts/imageSize.ts`; a non-array `specs` or an entry without a string `file` gives one `missing-file` problem with subject `#<index>`; pure, no file system, never throws
    - _Requirements: 11.1, 11.2, 11.8_

  - [x] 1.5 Add the help guide generators to `tests/properties/arbitraries.ts`
    - Guide inline text (plain strings and the four marked kinds, with astral characters); guide blocks of every kind with broken variants (empty or whitespace subheadings, tables whose rows have matching and differing cell counts, figures naming known and unknown files); guide sections and section lists (0 to 14 sections; ids valid kebab-case, invalid strings, non-strings, or repeats drawn from a small pool; titles that are text, empty, or whitespace; empty and non-empty block lists); guide image refs (used or unused files, alt texts empty, whitespace, at most or more than 250 code points, captions empty or not)
    - Guide_Image specs (0 to 10, file names from a small pool so duplicates occur, sides even, odd, zero, around 1600, up to 2000) and guide file maps reusing the header-only PNG and synthetic JPEG builders of P100 (declared or other sizes, unknown bytes, missing and extra files, about 1 in 20 files padded near 524 288 bytes and totals near 2 097 152 bytes with one `Uint8Array` allocation each)
    - Help_Gate event sequences (0 to 40 events, `sync` with generated flags)
    - Only this task edits `arbitraries.ts` in this spec; every property test of this spec imports from it
    - _Requirements: 12.6_

  - [x]* 1.6 Write unit tests in `tests/guideCheck.test.ts`
    - One failing example per Guide_Checker rule asserting subject and rule; a passing two-section fixture; malformed inputs (`null`, a number, sections that are strings, a block without `kind`) return problems without throwing; `formatGuideProblem` text; `tableOfContents` and `sectionHeadingId` examples; `keyLabel` for a known and an unknown key
    - _Requirements: 5.5, 6.6, 6.7, 6.9_

  - [x]* 1.7 Write unit tests in `tests/helpGate.test.ts`
    - Each rule of the event table by example; `sync` ordering (confirm before presenter); `helpGateView` for every combination of flags
    - _Requirements: 1.7, 3.1, 3.5, 3.6, 3.9_

  - [x]* 1.8 Write unit tests in `tests/guideScroll.test.ts`
    - `sectionScrollTop` clamps at 0 and at `scrollHeight − clientHeight`; `activeSectionIndex` for an empty list, before the first heading, between headings, and after the last; `scrollKeyTarget` for every key, Shift+Space, each modifier, an unrelated key, and clamping at both ends
    - _Requirements: 3.3, 5.2_

  - [x]* 1.9 Write unit tests in `tests/guideRules.test.ts`
    - A passing set, then one failing example per Guide_Image rule asserting subject and rule; a JPEG named `.png`; `specs` as a string; an entry without `file`; `formatGuideImageProblem` text
    - _Requirements: 11.1, 11.2, 11.8_

  - [x]* 1.10 Write property test for the Guide_Checker in `tests/properties/p115-guide-checker.property.test.ts`
    - **Property 115: Guide checker model**
    - The reference model of the Guide_Checker rule table lives in the test file
    - **Validates: Requirements 6.6, 6.7, 6.8, 6.9**

  - [x]* 1.11 Write property test for the Table_Of_Contents derivation in `tests/properties/p116-guide-contents.property.test.ts`
    - **Property 116: Table of contents derivation**
    - The fixed set of other page ids is `sb-step-1`, `sb-step-2`, `sb-step-3`, `sb-scenes`, and `sb-tab-<panel>` for every Panel
    - **Validates: Requirements 5.1, 5.5, 5.6**

  - [x]* 1.12 Write property test for the Guide_Image_Checker in `tests/properties/p117-guide-image-checker.property.test.ts`
    - **Property 117: Guide image checker model**
    - The reference model of the Guide_Image rule table lives in the test file; padded buffers stay rare so 100 runs finish well under the test timeout
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.8**

  - [x]* 1.13 Write property test for the Help_Gate in `tests/properties/p118-help-gate.property.test.ts`
    - **Property 118: Help gate**
    - **Validates: Requirements 3.1, 3.5, 3.6, 3.9**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Add the content modules
  - [x] 3.1 Extend the App_State in `src/pwa/showcase.ts`
    - `CaptureTarget` gains `'panel'` (crops `[data-panel="<panel>"]`, `panel` required) and `'player'` (crops `.sb-player`); `AppState` gains `retemplate?: SceneTemplate` (after `select`: Tab from the row to its Template_Chip and type the first letter of that template's label)
    - `SHOWCASE` entries do not change and `showcaseScreenshots()` output stays byte-identical; the existing `tests/showcase.test.ts` passes unchanged
    - _Requirements: 10.4, 10.8, 10.9_

  - [x] 3.2 Implement the Guide_Image_Definition in `src/content/guideImages.ts`
    - Export `GuideImageId`, `GuideImage`, `GUIDE_IMAGES` (the eight entries of the design's Data Models table in figure order: `transcript-panel`, `scene-styles`, `scene-editing`, `video-shapes`, `preview-desktop`, `preview-phone`, `presenting`, `download-panel`, each with its file, pixel size, App_States in tile order, and the alt text and caption of the design's table, word for word), `GUIDE_IMAGE_DIR = 'guide'`, `guideImageUrl` (`./guide/<file>`), `displaySize` (half of each side), and `guideImageByFile`
    - `scene-editing` selects the `keyword-highlight` scene 2, sets `retemplate: 'quote'`, and captures panel `scenes`; `preview-phone` uses layout `compact` at 9:16 with panel `preview`; `presenting` uses `present` with capture `surface`
    - `import type` only (`AppState` from `src/pwa/showcase.ts`, `SceneTemplate` from `src/core/types.ts`); no `node:` import and no React, so the app, the Render_Script, `pnpm check:pwa`, and jsdom tests can load it
    - _Requirements: 9.1, 9.2, 9.4, 9.5, 10.3, 10.9_

  - [x] 3.3 Write the Guide_Content in `src/content/guide.ts`
    - Export `GUIDE_SECTIONS: readonly GuideSection[]`: the twelve sections of criterion 7.1 in order with their Section_Ids and titles, written as final English copy in the plain style of `README.md` from every fact of the design's "Guide content outline" (lead paragraphs, `steps` and `bullets` lists, `subheading` blocks, tables, notes, and figures exactly where the outline places them)
    - `getting-started`: the four steps (with the 300 ms rebuild), the `transcript-panel.png` figure, "How text becomes scenes" (terminators, line breaks, runs counted once, closing quotes, decimals), "The four panels" (three, two, or one column with the Tab_Bar; each panel scrolls on its own), and the tip note on the "Help" button
    - `scene-styles`: the `style-rules` table in the order quote, timeline, big number, keyword highlight with the first-match rule, the `scene-styles.png` figure, and one subheading per template with every Scene_Variant of the product steering file
    - `editing-scenes`: the `scene-editing.png` figure, "Choose a style" (chip, keyboard Space, Enter, Alt+Down), "Edit the text" (Save or Enter, Cancel or Escape, line breaks become spaces, one scene, "Scene text can't be empty."), "Undo edits" ("Reset to automatic"), "What keeps an edit" ("Edited", occurrence rank, and what drops an edit), and the render-lock tip
    - `video-shapes`: the `aspect-ratios` table with the label, `width × height`, and hint of each `ASPECT_RATIOS` entry in order, the `video-shapes.png` figure, and the bullets including the 12% and 20% safe area
    - `preview-playback`: the `preview-desktop.png` figure, the playback bullets (Play, Pause, Previous, Next, the position label, row selection, the 2 to 8 second reading time, the 240 ms exit, same frames as the video), the `preview-phone.png` figure with its Tab_Bar sentence, the "Reduced motion" tip, and the Fallback_View paragraph
    - `presenting`: the steps, the `presenting.png` figure, the `presenter-keys` table whose `keys` inlines hold exactly `NEXT_KEYS`, `PREVIOUS_KEYS`, `Home`, `End`, and `Escape`, the bullets (disabled states, Manual_Advance, held keys, modifiers, F5, "Auto-advance" and when it turns off, 2-second auto-hide, focus back on "Present"), and the limit note (overlay on iPhone, screen kept on where allowed)
    - `exporting`: the `download-panel.png` figure, the `export-files` table with the names `src/core/exportFilename.ts` forms for 20:30:00 on 31 October 2026 and the `YYYYMMDD-HHmmss` paragraph, the "Video" subheading (MP4 or WebM, no sound, real time, progress, "Cancel", keep the tab visible, Download tab percentage and marker), the limit note on unsupported recording, "Subtitles" (SRT default, WebVTT, one cue per scene, UTF-8), the `subtitle-imports` table (CapCut / 剪映, Premiere Pro, DaVinci Resolve, YouTube), the timeline tip, and "Storyboard (JSON)"
    - `install-offline`: "Install the app" (the "Install app" button and the iOS Safari Add to Home Screen steps), "Offline" (the guide and its pictures included, "Ready to work offline"), "Updates" ("New version available", "Reload", "Later", when Reload is disabled), "Shortcuts and sharing" (with "Replace your current transcript?", "Replace", "Keep current"), and the limit note
    - `saved-work-privacy`: the bullets (in the browser, nothing uploaded, local storage on this device only, "Clear" removes the saved copy, very large transcripts not saved, blocked storage notice, last change wins) and the privacy note
    - `ai-assistant`: the lead naming WebMCP, the `assistant-tools` table grouping the tool names in the order of `TOOL_NAMES` in `src/core/webmcpTools.ts` (as implemented by `scenebeat-webmcp`), the bullets on the Tool_Gate blocks and the replace confirmation as implemented, the limit note ("works exactly the same", nothing to turn on or off), and the privacy note (nothing sent by SceneBeat, the provider's terms); no browser, product, version, or date named
    - `keyboard-shortcuts`: the `keyboard-shortcuts` table with row headers (presenting, scene text editor, Template_Chip, Tab_Bar, dialogs) and the paragraph on scroll keys in this guide
    - `faq`: one `subheading` per question with one or two paragraphs each, covering the eight questions of the outline, including the six of criterion 7.12
    - Every UI name is a `ui` inline written exactly as the app shows it; before writing, check the actual labels in `src/components/` (and the WebMCP behaviour in `src/webmcp/` and `src/core/webmcp*.ts`) and follow the code where the outline differs; no URL, no `http:`, `https:`, or `www.`; no Markdown or HTML in strings
    - _Requirements: 6.1, 6.4, 6.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13, 7.14, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1_

- [x] 4. Build the components and the styles
  - [x] 4.1 Add the icons to `src/components/icons.tsx`
    - `QuestionIcon` (circle, question hook, dot), `CloseIcon` (two strokes), `TipIcon` (light bulb), `InfoIcon` (circled i), and `LockIcon`, in the existing 24-unit, `aria-hidden`, `currentColor` style; existing icons unchanged
    - _Requirements: 1.2_

  - [x] 4.2 Implement `src/components/HelpButton.tsx`
    - `forwardRef` `<button type="button" class="sb-help-button" aria-label="Help" title="Help">` with `QuestionIcon`; `onClick` calls `onOpen`, so pointer, Enter, and Space all open; never disabled
    - _Requirements: 1.2, 1.6, 1.7_

  - [x] 4.3 Implement `src/components/GuideFigure.tsx`
    - `figure.sb-guide__figure` with the mat and the frame (inline `aspect-ratio` and `max-width` from the Display_Size, `data-state` `loading`, `loaded`, or `error`), an `img` with `src={guideImageUrl(file)}`, `width` and `height` equal to the Display_Size, the definition's alt text, `loading="lazy"`, and `decoding="async"`, and `figcaption` with the caption
    - On `error`, the frame keeps its box and shows the alt text in `.sb-guide__fallback`; the caption stays; an unknown file renders the box with "Image not available"
    - _Requirements: 4.10, 9.2, 9.3, 9.4, 9.5, 9.7_

  - [x] 4.4 Implement `src/components/GuideArticle.tsx`
    - `<article class="sb-guide">` of `<section aria-labelledby>` blocks, each with the eyebrow number and an `h3` whose `id` is `sectionHeadingId(id)` and `tabIndex={-1}`; blocks rendered as in the design's rendering table (`p`, `h4`, `ul`, `ol`, the table wrapper with `caption`, `th scope="col"` and `th scope="row"`, `aside` notes labelled by their title with the tone icon, `GuideFigure`, `strong`, `code`, `strong.sb-guide__ui`, and `kbd.sb-key-combo` of `kbd.sb-key` with the glyph `aria-hidden` and the spoken name visually hidden, joined by `+`)
    - Every string is a React text child: no `dangerouslySetInnerHTML`, no `innerHTML`, and no `href` in the article
    - _Requirements: 5.4, 5.5, 6.2, 6.3, 6.5_

  - [x] 4.5 Implement `src/components/GuideContents.tsx`
    - `<nav class="sb-help__toc" aria-label="Guide contents">` with the "Contents" label and an `ol` of `<a href="#sb-guide-<id>">` with a number span and the section title; `aria-current="location"` on the link at `activeIndex`; a plain primary click calls `preventDefault()` and `onNavigate(entry)`, a click with a modifier key or a middle button keeps the browser default
    - _Requirements: 5.1, 5.3_

  - [x] 4.6 Implement `src/components/HelpDialog.tsx`
    - Export `HELP_TITLE = 'SceneBeat guide'`, `CLOSE_LABEL = 'Close guide'`, `HelpDialogProps`, and `HelpDialog`, which renders nothing while `open` is false and otherwise the DOM of the design: native `<dialog class="sb-help" data-layout aria-labelledby>` when `showModal` exists (decided once per opening as `ConfirmReplaceDialog` does), else `.sb-help-backdrop > .sb-help.sb-help--fallback[role=dialog][aria-modal=true]`; the header with the mark, the `h2` title (`tabIndex={-1}`), and the "Close guide" button; the Article_Region (`tabIndex={0}`, `role="region"`, `aria-label="Guide article"`) holding `GuideContents` first and then `GuideArticle`
    - Open in a `useLayoutEffect`: `showModal()` with errors caught (fall back to the `open` attribute), `region.scrollTop = scrollMemory.current`, `title.focus({ preventScroll: true })`; cleanup stores `region.scrollTop` in `scrollMemory` and calls `dialog.close()`
    - Close: native `cancel` (default prevented) and an unrequested `close` event call `onClose`; the fallback handles Escape in `onKeyDown`
    - Focus trap on both paths over `button:not([disabled]), a[href], [tabindex="0"]` in DOM order; Shift+Tab on the first element or the title moves to the last
    - Contents_Link: `region.scrollTop = sectionScrollTop(offset, 16, metrics)`, then focus the `h3` with `preventScroll: true`; no `scrollIntoView`, no URL or history change; a missing heading does nothing
    - Scroll keys on the title or the dialog element go through `scrollKeyTarget`; other targets keep native behaviour; a passive `scroll` listener sets the active index with `activeSectionIndex(offsets, scrollTop, 24)`
    - Receives no app state and calls nothing but `onClose`; defaults `sections = GUIDE_SECTIONS`, `images = GUIDE_IMAGES`
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 2.9, 2.10, 2.11, 3.3, 4.3, 4.5, 5.2, 5.3, 5.4_

  - [x] 4.7 Add the App_Bar changes and the "Help guide" block to `src/styles/app.css`
    - Every rule of the design's visual specification table: `.sb-appbar` as the `sb-appbar` inline-size container, `.sb-help-button` (40x40, 44x44 under `pointer: coarse`, 32x32 in the Window_Controls_Overlay, `margin-left: auto`, `.sb-install + .sb-help-button { margin-left: 0 }`, muted icon, hover), the narrow bar rule (`@container sb-appbar (width < 23rem)` hides `.sb-brand__name` visually and sets gap 8 px when the Install_UI is shown)
    - The dialog panel (`min(960px, 100vw - 48px)` by `min(100dvh - 48px, 60rem)`), the backdrops, the compact full-screen sheet with Safe_Area_Insets, the header, the title, the close button, the Article_Region (`overflow-y: auto`, `overflow-x: hidden`, `overscroll-behavior: contain`, smooth scrolling only under `prefers-reduced-motion: no-preference`), the layout and the TOC column through `@container sb-help (min-width: 720px)` outside compact, the TOC card, the sections, eyebrow, headings, paragraphs (`1rem/1.65`, `max-width: 68ch`), lists and steps, tables with their scrolling wrapper, `kbd`, `code` (`overflow-wrap: anywhere`), notes and tones, figures, mat, frame, fallback, and captions
    - The entrance `sb-dialog-in` at 180 ms with `animation: none` under `prefers-reduced-motion: reduce` and no exit animation; the Window_Controls_Overlay rules (the Help_Button keeps `app-region: no-drag` through `.sb-appbar button`, the dialog offset below the title bar, the compact header padding)
    - No `@media` width or height query in the block; the dialog follows `data-layout`; only the theme tokens and system font stacks
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.8, 2.8, 2.12, 2.13, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_

- [x] 5. Wire the Help_Button and the Help_Dialog into the app
  - [x] 5.1 Wire `src/components/App.tsx` and `src/components/AppBar.tsx` through the Help_Gate
    - `useReducer(helpGateStep, INITIAL_HELP_GATE)`; during render `gate = helpGateStep(helpState, { type: 'sync', confirm: confirmOpen, presenting })`, where `confirmOpen` is true for every open Replace_Confirmation, Launch_Intent or Agent_Confirmation alike (the combined `pending !== null` state that `scenebeat-webmcp` introduced, the same flag its `ToolHost` reports as `confirmationOpen`), and `presenting` comes from `usePresenter`, so a Present_Button press and a WebMCP `start_presentation` both close the Help_Dialog; a layout effect dispatches the same `sync` when `gate !== helpState`; rendering uses `helpGateView(gate)` only
    - The inert layout effect uses `presenting || view.dialogOpen` for the App_Frame and the Notice_Area; a layout effect after it focuses the Help_Button when `gate.userCloses` grows, so a close caused by a confirmation or a presentation leaves focus to the opening surface
    - `<HelpButton>` is the last child of `<AppBar>`, after the Install_UI button, only when `view.buttonShown`; `AppBar` keeps rendering its children in order at the right end of the bar; `<HelpDialog open={view.dialogOpen} layout={mode} onClose scrollMemory={helpScrollRef}>` renders after `ConfirmReplaceDialog`, outside `.sb-app`; `helpScrollRef` is an `App` ref starting at 0
    - Nothing else changes: playback, panels, Saved_Work, the Render_Job, document visibility, the URL, history, `usePwa`, and the WebMCP Tool_Gate are not touched by opening or closing the guide
    - _Requirements: 1.1, 1.6, 1.7, 2.1, 2.7, 2.9, 2.10, 2.11, 3.1, 3.2, 3.4, 3.5, 3.6, 3.7, 3.8, 9.6_

  - [x] 5.2 Keep the existing App and component tests green
    - Not optional: this edits existing test files only where they assert the exact children or button count of the App_Bar (for example in `tests/App.install.test.tsx`, `tests/App.layout.test.tsx`, or the WebMCP App tests); behaviour expectations stay unchanged
    - _Requirements: 1.1_

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Extend the Render_Script
  - [x] 7.1 Add the keyboard step and the guide App_States to `scripts/screenshots/page.ts` and `scripts/screenshots/appStates.ts`
    - `page.ts`: `press(key, label, text?)` through `Input.dispatchKeyEvent` (keyDown with `text` when given, so type-ahead sees a character, then keyUp)
    - `appStates.ts`: the `key` step kind; `captureSelector(state)` (`frame` `:root`, `stage` `.sb-player__screen`, `surface` `.sb-present`, `panel` `[data-panel="<panel>"]`, `player` `.sb-player`) while `CAPTURE_SELECTOR` keeps its three entries; for `retemplate`, after the select steps: key `Tab` ("Tab to Template_Chip"), key `q` with text `q` (the lowercased first letter of `TEMPLATE_LABELS[template]`), and `wait-for .sb-list__item[data-current][data-edited]` ("Edited current row"), then `park` and `blur`; `CleanExpectation.editedCurrent` and its clause in `CLEAN_CHECK_SOURCE`
    - Showcase plans stay unchanged
    - _Requirements: 10.2, 10.4_

  - [x] 7.2 Implement the guide layouts and the guide composition
    - `scripts/screenshots/guideLayouts.ts`: `GuideTile`, `GuideLayout`, `GUIDE_LAYOUTS` with the tiles of the design's "Guide layouts" table, `nominalCapture(state)` with the nominal CSS sizes of the design times dpr 2, `GUIDE_BACKGROUND = '#121110'`, `MIN_TILE_SCALE = 0.25`, `MIN_TILE_FILL = 0.95`
    - `scripts/screenshots/guideComposition.ts`: `placeContained`, `GuideCompositionRule`, `GuideCompositionProblem`, `checkGuideComposition` with the rule table (`tile-count`, `tile-bounds`, `overlap`, `upscale`, `downscale`, `fill`, the `fill` message naming the tile size that fits the capture), and `buildGuideImageHtml` (a document of exactly `image.width × image.height` px on the background, one overflow-hidden tile per capture with its `data:image/png;base64,` image placed by `placeContained`, no text, deterministic)
    - _Requirements: 10.4, 10.5_

  - [x] 7.3 Add `replaceDirectories` to `scripts/screenshots/writeSet.ts`
    - `DirectoryJob` and `replaceDirectories(jobs, fs)`: write every staging directory, swap the jobs in order, and on a failed swap move every swapped job back and restore the failing job's old directory before rethrowing; remove the old directories on success; `replaceDirectory` becomes a one-job call with the same behaviour
    - _Requirements: 10.6_

  - [x] 7.4 Extend the CLI in `scripts/render-screenshots.ts`
    - `RenderSet`, `parseSet(argv)` (`--set showcase`, `--set=guide`, absent → `'all'`, else `null`), and `RenderOptions.guideOutDir` (CLI `--guide-out-dir`, default `public/guide`); an invalid `--set` exits 1 with "Unknown --set value. Use --set showcase or --set guide." before the dist check
    - Static guide checks before Chrome starts: `checkGuideImages(GUIDE_IMAGES, new Map())` filtered to `DEFINITION_RULES`, a `GUIDE_LAYOUTS` entry per id with one tile per App_State, and `checkGuideComposition` with `nominalCapture` sizes
    - Captures memoised by `JSON.stringify([form, state])` (form `narrow` for `layout: 'compact'`, else `wide`), viewport `captureViewport(state, form)`, clip from `captureSelector(state)`, under the existing settle, clean-check, and stable-capture rules
    - Per Guide_Image: `checkGuideComposition` with the real sizes, `buildGuideImageHtml`, viewport `width × height` at dpr 1, `setContent`, image decode, a PNG `captureScreenshot`, and `readImageSize` equal to the definition; then `checkGuideImages(GUIDE_IMAGES, staged files)`, and on a byte-budget failure print every file size, the total, and the reduction order of the design
    - `replaceDirectories` with the jobs of the selected sets (all or nothing); print `public/guide/<file> <w>x<h> <n> KB` per Guide_Image and `Guide_Image_Set: <n> KB of 2048 KB`; the cleanup chain also removes `.guide-staging-<pid>` and `.guide-old-<pid>`; `.gitignore` gains `.guide-*/`
    - The Showcase_Set output and its checks stay unchanged; `package.json` scripts, `build`, `test`, `ci.yml`, and `deploy.yml` do not change; no dependency is added
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8_

  - [x] 7.5 Update `tests/appStates.test.ts`
    - Not optional: this edits an existing test file; existing Showcase cases unchanged
    - Plans for every `GUIDE_IMAGES` App_State; the `retemplate` plan has the Tab and `q` key steps and the edited-row wait before `settle`; `captureSelector` for every target; `CLEAN_CHECK_SOURCE` reports a missing edited current row when `editedCurrent` is set
    - _Requirements: 10.2, 10.4_

  - [x] 7.6 Update `tests/writeSet.test.ts`
    - Not optional: this edits an existing test file; existing cases unchanged
    - `replaceDirectories` with two jobs swaps both; a failing second swap restores both targets byte-identically; a failing staging write touches neither target
    - _Requirements: 10.6_

  - [x] 7.7 Update `tests/renderScreenshotsCli.test.ts` and `tests/showcaseRepo.test.ts`
    - Not optional: these edit existing test files; existing cases unchanged
    - `parseSet` for absent, `showcase`, `guide`, `--set=guide`, and `banana`; `main(['--set', 'banana'])` returns 1 before the dist check; among `scripts/**/*.ts` only `render-screenshots.ts` mentions `public/guide`
    - _Requirements: 10.1, 10.8_

  - [x]* 7.8 Write unit tests in `tests/guideComposition.test.ts`
    - One failing example per composition rule; `placeContained` centring; `checkGuideComposition` with `nominalCapture` sizes is `[]` for every `GUIDE_IMAGES` entry; `buildGuideImageHtml` has one tile per capture, `data:image/png;base64,`, the exact document size, and no text nodes; equal inputs give equal HTML
    - _Requirements: 10.4, 10.5_

- [x] 8. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. Render the Guide_Image_Set
  - [x] 9.1 Render the eight Guide_Images locally with `pnpm build && pnpm render:screenshots --set guide`, review them, and tune
    - Run on macOS with the locally installed Chrome (set `CHROME_PATH` if it is not at the default path); the run must exit 0 and list eight files with the definition sizes, each under 512 KB, and a total under 2048 KB
    - Tune as needed and render again: set `preview-desktop`'s height (kept even) and its tile from the `fill` message of the first real run; update any other image whose `fill`, `upscale`, or `downscale` check fails in `GUIDE_IMAGES` and `GUIDE_LAYOUTS` together; if the byte budget fails, reduce in the design's order (`presenting` to 896x504, `scene-styles` tiles to 400x225, `video-shapes` height to 256); if the type-ahead step does not mark the row edited, use the design's fallback (edit the text with `Input.insertText` and Enter); if Chrome cannot run, stop and ask the owner to run this step
    - Open each image and confirm: the intended App_State with the canvas stage (not the Fallback_View), no notice, install button, dialog, caret, or focus ring; `scene-editing.png` shows the Quote chip, "Edited", and the edit and reset buttons on row 2; the crops show the named element with no clipped controls; text in the UI captures is readable at the Display_Size; alt texts and captions still describe each image (update them in `GUIDE_IMAGES` if not)
    - Then run `pnpm build && pnpm render:screenshots` (both sets): it exits 0, and `public/screenshots/` keeps the seven Showcase_Set files with unchanged look; leave `public/guide/` and any `GUIDE_IMAGES` and `GUIDE_LAYOUTS` changes commit-ready together, so no commit has the definition without its files
    - _Requirements: 9.1, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 11.1, 11.2_

- [x] 10. Add the Guide_Image rules to `pnpm check:pwa`
  - [x] 10.1 Extend `checkBuild` in `scripts/check-pwa-build.ts`
    - `checkBuild(files, options?: { guideImages?: readonly GuideImageSpec[] })` (default `GUIDE_IMAGES`) keeps checks 1 to 6 with their messages, order, and exit codes, and appends check 7 (`checkGuideImages` over the files under `guide/` with the prefix removed, each as `formatGuideImageProblem`) and check 8 (`sw.js: Guide_Image not precached: guide/<file>` for each spec missing from the normalised precache URLs); check 4 (screenshots and `og-image.png` excluded) is unchanged; update the module comment
    - _Requirements: 11.4, 11.5, 11.7_

  - [x] 10.2 Update `tests/checkPwaBuild.test.ts`
    - Not optional: this edits an existing test file and its `passingBuild()` fixture
    - The fixture gains `guide/<file>` header-only PNGs of the definition sizes and their precache entries; every existing case keeps its expected output; new cases: a Guide_Image missing from the precache, a missing guide file, a wrong size, an extra file in `dist/guide/`, and a total over 2 MiB (with a small custom `guideImages` option)
    - _Requirements: 11.2, 11.4, 11.5, 11.7_

- [x] 11. Add the guide tests
  - [x]* 11.1 Write the content tests in `tests/guideContent.test.ts`
    - `checkGuide(GUIDE_SECTIONS, GUIDE_IMAGES)` is `[]`; ids and titles equal criterion 7.1 in order; each section with a figure names the file of the design's Data Models table (two in `preview-playback`); the `presenter-keys` and `keyboard-shortcuts` rows hold exactly `NEXT_KEYS`, `PREVIOUS_KEYS`, `Home`, `End`, and `Escape`; the `aspect-ratios` rows equal `ASPECT_RATIOS` in order; the `export-files` names equal `formatVideoFilename`, `formatSubtitleFilename`, and `formatExportFilename` for `new Date(2026, 9, 31, 20, 30, 0)`
    - Every `ui` inline occurs in a string literal of a file under `src/` outside `src/content/`; no text contains `http:`, `https:`, or `www.`; `getting-started` mentions the Help_Button and 300 ms; `video-shapes` mentions 12% and 20%; `presenting`, `exporting`, `install-offline`, and `ai-assistant` each contain a `limit` note; `faq` covers the six questions of criterion 7.12; every `keys` value has a `KEY_LABELS` entry
    - _Requirements: 6.4, 6.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13, 7.14, 9.1, 12.1, 12.3_

  - [x]* 11.2 Write the AI assistant section tests in `tests/guideAiSection.test.ts`
    - The tool names of the `assistant-tools` table, in order, equal `TOOL_NAMES` imported from `src/core/webmcpTools.ts`; the section mentions "WebMCP" and the "works exactly the same" sentence; the privacy note mentions the provider's terms; no browser or product name (`Chrome`, `Edge`, `Safari`, `Firefox`, `Opera`, `Brave`, `Arc`, `Gemini`, `Copilot`), version pattern, or month name
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x]* 11.3 Write the image tests in `tests/guideImages.test.ts`
    - `GUIDE_IMAGES` has the eight ids, files, sizes, alt texts, and captions of the definition (as tuned in task 9.1); file names match `^[a-z0-9]+(-[a-z0-9]+)*\.png$`; alt texts are one or two sentences of at most 250 code points; `guideImageUrl` and `displaySize`; every id has a `GUIDE_LAYOUTS` entry with one tile per capture; `checkGuideImages(GUIDE_IMAGES, files of public/guide/)` returns `[]` (committed files); the source of `src/content/guideImages.ts` has no `node:` import
    - _Requirements: 9.1, 9.2, 9.4, 9.5, 10.9, 11.1, 11.2, 12.2_

  - [x]* 11.4 Write the renderer tests in `tests/GuideArticle.test.tsx`
    - A fixture with one block of each kind renders `p`, `ul`, `ol`, `table` with `caption`, `th[scope=col]`, and `th[scope=row]`, an `aside` labelled by its title, `kbd` with the glyph and the hidden name, `code`, and `figure` with `figcaption`; text `<b>x</b>` renders literally; over `GUIDE_SECTIONS`, headings are `h3` and `h4` only and carry the prefixed ids; every `img` has the Display_Size as `width` and `height`, `loading="lazy"`, `decoding="async"`, a `src` starting `./guide/`, and its definition's alt; an `error` event shows the alt text and keeps the caption; no `href` in the article
    - _Requirements: 4.10, 5.4, 5.5, 6.2, 6.3, 6.5, 9.2, 9.3, 9.4, 9.5, 9.7_

  - [x]* 11.5 Write the dialog tests in `tests/HelpDialog.test.tsx`
    - Fallback path: `role="dialog"`, `aria-modal`, and `aria-labelledby` naming "SceneBeat guide"; native path with stubbed `showModal` and `close`: `cancel` and an unrequested `close` call `onClose`; focus on the title after open; Tab from the Article_Region to "Close guide" and Shift+Tab back; Escape calls `onClose`; the close button sits outside the Article_Region; the `nav` "Guide contents" is the first child of the region layout with one link per section; a Contents_Link click sets `scrollTop` from stubbed offsets, focuses the `h3`, and leaves `location.href` and `history.length` unchanged; ArrowDown on the title scrolls by 40; `data-layout` follows the prop; the scroll memory is read on open and written on close; `aria-current="location"` follows stubbed offsets on `scroll`
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 2.10, 3.3, 4.3, 4.5, 5.1, 5.2, 5.3_

  - [x]* 11.6 Write the App tests in `tests/App.help.test.tsx`
    - With fake `LayoutDeps`, `PwaDeps`, `PresenterDeps`, and `StageDeps`: the Help_Button is the App_Bar's last child in wide, medium, and compact, after the install button when offered; name and title "Help"; click, Enter, and Space open the dialog; it stays enabled during a fake render and with an editor open; no `img` with a `./guide/` source exists before the first opening; while open the App_Frame and Notice_Area are `inert`; Escape and "Close guide" close and focus the Help_Button
    - The state snapshot of criterion 2.9 is equal before opening and after closing; the scroll position is restored on reopening and a fresh mount starts at 0; `location.href`, `history.length`, and the fake root scroll are unchanged; with Presenter_Mode open there is no Help_Button and no dialog; ArrowRight while help is open changes no scene
    - A fake `launchQueue` intent with a different transcript while help is open closes the Help_Dialog, opens the Replace_Confirmation, and focuses "Keep current"; with a fake Model_Context from `scenebeat-webmcp`, a `set_transcript` Agent_Confirmation and a `start_presentation` call close the Help_Dialog the same way; the Help_Button is inside the inert background while the confirmation is open; a fake render keeps reporting progress while help is open; an update prompt raised while help is open stays in the Notice_Area and works after closing
    - _Requirements: 1.1, 1.2, 1.6, 1.7, 2.1, 2.7, 2.9, 2.10, 2.11, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 5.3, 9.6, 12.4_

  - [x]* 11.7 Write the CSS rule tests in `tests/helpCss.test.ts` and the contrast tests in `tests/helpContrast.test.ts`
    - `helpCss.test.ts` with `tests/cssRules.ts`: `.sb-help__region` scroll and `overscroll-behavior: contain`; `.sb-help` `overflow: hidden`; the reduce block sets `animation: none` and `scroll-behavior: smooth` occurs only under `no-preference`; the entrance is at most 200 ms; the Window_Controls_Overlay `no-drag` selectors match `.sb-help-button`; no `@media` rule mentioning `.sb-help` contains 560, 768, 1279, or 1280; the container query uses 720px; `.sb-guide__p` font size, line height, and `max-width`; the Help_Button sizes for both pointer kinds; `.sb-guide__table-wrap` `overflow-x: auto`; `code` `overflow-wrap: anywhere`
    - `helpContrast.test.ts`: every text and background pair of the block (ink, muted, accent, tone colours, the 8% tone backgrounds, the key face, the table header) is at least 4.5:1 with `contrastRatio`, and the Help_Button icon on the App_Bar background at least 3:1
    - _Requirements: 1.3, 1.4, 1.5, 2.12, 2.13, 4.1, 4.2, 4.3, 4.4, 4.6, 4.7, 4.8, 4.9, 12.5_

  - [x]* 11.8 Write the smoke test in `tests/helpRepo.test.ts`
    - No file under `src/` contains `dangerouslySetInnerHTML` or `.innerHTML =`; `dependencies` is `react` and `react-dom` and `devDependencies` gains nothing; `vite.config.ts` still has `globIgnores: ['og-image.png', 'screenshots/**']` and a `globPatterns` entry with `png`; `ci.yml`, `deploy.yml`, `build`, and `test` do not mention `render:screenshots`; no `src/` file imports `scripts/`; nothing in `src/content/` imports React or `node:`
    - _Requirements: 6.1, 6.3, 10.8, 10.9, 11.4, 11.7_

- [x] 12. Update the steering files and the README
  - [x] 12.1 Update `.kiro/steering/tech.md`
    - The `render:screenshots` row (both sets by default, `--set showcase|guide`, `public/guide/` written only by hand runs), the `check:pwa` row (Guide_Image rules, the 512 KiB and 2 MiB budget, precache coverage of `guide/`), the precache note (Guide_Images are precached, unlike `screenshots/` and `og-image.png`), the core module list (`guide`, `helpGate`, `guideScroll`), and the property numbering (P115 to P118 `scenebeat-help-guide` after the `scenebeat-webmcp` entry, next free P119); keep the front matter and the `scenebeat-webmcp` lines already there
    - _Requirements: 12.8_

  - [x] 12.2 Update `.kiro/steering/structure.md`
    - The spec folder `scenebeat-help-guide/` (Properties 115 to 118), `src/content/` (`guide.ts`, `guideImages.ts`), the new core modules, the components, `scripts/guideImageRules.ts`, `scripts/screenshots/guideLayouts.ts` and `guideComposition.ts`, `public/guide/` with the eight file names, the new tests and generators, `p01 to p118`, the next free number P119, and the "Where new code goes" line for guide copy and images; keep the front matter
    - _Requirements: 12.8_

  - [x] 12.3 Update `.kiro/steering/product.md`
    - A "Help guide" item (the Help_Button, the Help_Dialog with twelve sections and eight images, offline), the scope line for `.kiro/specs/scenebeat-help-guide/` with the exclusions of criterion 12.10, and the spec in the list of the last scope bullet; keep the front matter
    - _Requirements: 12.8, 12.10_

  - [x] 12.4 Update `README.md`
    - A "Help guide" bullet in the feature list; the Guide_Image_Set in the screenshots paragraph (`pnpm build && pnpm render:screenshots` renders both sets, `--set guide` only the guide, commit `public/guide/`); a "Manual help guide checklist" with items 1 to 13 of the design's manual checklist; keep the content `tests/repo.test.ts` checks
    - _Requirements: 12.7, 12.9_

- [x] 13. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed; confirm `dependencies` still holds only `react` and `react-dom` and `devDependencies` gained nothing, `public/guide/` holds exactly the eight Guide_Images, `public/screenshots/` still holds the seven Showcase_Set files, and `dist/sw.js` lists every `guide/` file and no `screenshots/` file or `og-image.png`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 10.8, 11.4, 11.5, 11.6, 11.7_

## Notes

- This spec runs after `scenebeat-webmcp` is implemented and ships with it in v1.7.0. Task 3.3 writes the `ai-assistant` Guide_Section from the implemented WebMCP tools, task 5.1 reads the combined Replace_Confirmation state (Launch_Intent and Agent_Confirmation) that `scenebeat-webmcp` introduced, and task 11.2 imports `TOOL_NAMES` from `src/core/webmcpTools.ts`. If WebMCP is taken out of v1.7.0, follow Decision 11: leave the `ai-assistant` section out of the Guide_Content and out of the order test, and skip task 11.2.
- Files shared with `scenebeat-webmcp` (edited by both specs, `scenebeat-webmcp` first): `src/components/App.tsx`, `tests/properties/arbitraries.ts`, `.kiro/steering/tech.md`, `.kiro/steering/structure.md`, `.kiro/steering/product.md`, and `README.md`; App tests that `scenebeat-webmcp` added may need the task 5.2 adjustment. This spec reads but does not change `src/core/webmcpTools.ts`, `src/components/ConfirmReplaceDialog.tsx`, and `src/webmcp/`.
- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. Tasks 5.2, 7.5, 7.6, 7.7, and 10.2 edit existing test files and are not optional. Criteria 12.1 to 12.6 are met only when the optional test tasks (1.6 to 1.13, 7.8, and 11.1 to 11.8) are done.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-help-guide, Property N: <title>` and `// **Validates: Requirements X.Y**`. P105 to P114 belong to `scenebeat-webmcp`; after this spec the next free property number is P119.
- The Guide_Image_Checker (`scripts/guideImageRules.ts`) is written in task 1.4 with the other pure modules, because P117 and the Render_Script (task 7.4) need it; its use in `pnpm check:pwa` comes in task 10.1, after the images exist, so `pnpm check:pwa` never runs against a build without `public/guide/`.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.5, so the property test tasks never edit the same file.
- Files edited by more than one task, always in different waves: `src/content/guideImages.ts` (3.2, and 9.1 when tuning), `scripts/screenshots/guideLayouts.ts` (7.2, and 9.1 when tuning), and `scripts/screenshots/writeSet.ts` with `scripts/render-screenshots.ts` (7.3 and 7.4 touch one each; 9.1 only if a fix is needed).
- Task 9.1 needs Chrome; it is available on the maintainer's macOS machine. `tests/guideImages.test.ts` (11.3) reads the committed files and is written after the render. The real capture states, the look of the dialog, sticky and smooth scrolling, screen reader output, 200% text size, the Window_Controls_Overlay, iOS Safari, and offline images cannot be verified by the tests; the Render_Script's run-time checks and the README manual checklist (task 12.4) cover them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["1.5", "1.6", "1.7", "1.8", "1.9"] },
    { "id": 2, "tasks": ["1.10", "1.11", "1.12", "1.13"] },
    { "id": 3, "tasks": ["2"] },
    { "id": 4, "tasks": ["3.1", "3.3", "4.1"] },
    { "id": 5, "tasks": ["3.2", "4.2", "4.5"] },
    { "id": 6, "tasks": ["4.3"] },
    { "id": 7, "tasks": ["4.4"] },
    { "id": 8, "tasks": ["4.6", "4.7"] },
    { "id": 9, "tasks": ["5.1"] },
    { "id": 10, "tasks": ["5.2"] },
    { "id": 11, "tasks": ["6"] },
    { "id": 12, "tasks": ["7.1", "7.2", "7.3"] },
    { "id": 13, "tasks": ["7.4", "7.5", "7.6", "7.8"] },
    { "id": 14, "tasks": ["7.7"] },
    { "id": 15, "tasks": ["8"] },
    { "id": 16, "tasks": ["9.1"] },
    { "id": 17, "tasks": ["10.1"] },
    { "id": 18, "tasks": ["10.2"] },
    { "id": 19, "tasks": ["11.1", "11.2", "11.3", "11.4", "11.5", "11.6", "11.7", "11.8"] },
    { "id": 20, "tasks": ["12.1", "12.2", "12.3", "12.4"] },
    { "id": 21, "tasks": ["13"] }
  ]
}
```
