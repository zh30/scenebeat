# Implementation Plan: scenebeat-compact-layout

## Overview

The plan implements the compact layout in TypeScript, following `design.md`. It starts with the pure core logic: the Side_View in the Panel_State reducer (`side`, `side-chosen`, `visiblePanels`, `panelView`, `focusReturnPanel` in `src/core/panelState.ts`) and the Choice_Line texts (`src/core/choiceLine.ts`), with the generator changes and the property tests P119 and P120. Then come the components (the new icons, `SideSwitch`, `AppPanel` with a `PanelView`, the Download_Bar markup of `ExportPanel`, the `buttons` variant of `AspectRatioPicker`, the Player stage lift and Present tooltip, the Tab_Icons) and the CSS, with their test updates. The App wiring follows, together with the new 1280x800 default of `defaultLayoutDeps()` and the updates to the existing App tests. Then the help guide copy, the Showcase_Definition and Guide_Image_Definition changes, and a local re-render of both image sets with Chrome on macOS (`pnpm build && pnpm render:screenshots`), followed by `pnpm check:pwa` and the image tests, the steering files and the README, and the final checkpoint. The Layout_Selector, the Storyboard JSON, Saved_Work, the exports, the Agent_Tools, the Web_App_Manifest, the Service_Worker, the Scene_Painter, and Presenter_Mode behaviour do not change, and no dependency or devDependency is added. All commands use pnpm.

## Tasks

- [x] 1. Add the pure core logic
  - [x] 1.1 Add the Side_View to the Panel_State in `src/core/panelState.ts`
    - Export `SidePanelId`, `SIDE_PANELS`, and `isSidePanel`; `PanelState` gains `side: SidePanelId`; `PanelEvent` gains `{ type: 'side-chosen'; panel: SidePanelId }`
    - `initialPanelState(mode, transcript)` sets `side` to `'transcript'` for a transcript that is blank after trimming and `'scenes'` otherwise
    - `panelReducer` follows the design's transition table: `side-chosen p` sets `active` and `side` to `p`; `tab-activated p` and `focus-entered p` also set `side` when `p` is a side Panel; `launch-applied` sets `side` to `'transcript'` for `new-transcript` and `'scenes'` for `load-sample` and `share`; `layout-changed` to `'medium'` with a focused side Panel sets `side` to it; every other event leaves `side` unchanged; the existing `active`, `mode`, and `newResult` rules stay, `newResult` is still cleared whenever `downloadVisible(next)`, and the same object is returned when `mode`, `active`, `side`, and `newResult` are all unchanged
    - Export `PanelView`, `visiblePanels(s)` (all four in `wide`; `side`, `preview`, `download` in `medium`; `[active]` in `compact`; in `PANELS` order), `panelView(s, panel)` (`hidden`, `tabpanel`, `labelledBy` per the design), and `focusReturnPanel(s)` (`s.side` in `medium`, `s.active` otherwise); rewrite `downloadVisible(s)` as `visiblePanels(s).includes('download')` with unchanged results
    - Pure, total, no React or DOM; the Side_View is never written to Saved_Work
    - _Requirements: 7.5, 7.6, 8.2, 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 10.5_

  - [x] 1.2 Implement the Choice_Line texts in `src/core/choiceLine.ts`
    - Export `EMPTY_CHOICE` ("Add some text first. There is nothing to download yet."), `ChoiceInput`, and `choiceLine(input)`: video "<ratio> · <seconds> seconds · no sound"; subtitles "<n> captions, one per scene" ("1 caption, one per scene"); storyboard JSON "<n> scenes with text, style, and timing" ("1 scene with text, style, and timing"); a scene count of 0 or less or a non-finite count gives `EMPTY_CHOICE`
    - Pure, never throws; `import type` of `ExportFormat` from `src/core/savedWork.ts` only
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 1.3 Extend the Panel_State generators in `tests/properties/arbitraries.ts`
    - Add `sidePanelIdArb = fc.constantFrom('transcript', 'scenes')`; `panelEventArb` gains `side-chosen` events; `panelStateArb` gains `side` (and keeps generating `newResult` true only when the Download_Panel is not visible)
    - Only this task edits `arbitraries.ts` in this spec
    - _Requirements: 19.4_

  - [x] 1.4 Update `tests/panelState.test.ts`
    - Not optional: this edits an existing test file; every `toEqual` expectation gains `side`, and each existing example gets its expected `side`
    - New examples: `side-chosen` in each Layout_Mode; the start `side` for an empty, whitespace-only, and non-empty transcript; `launch-applied` per intent; `layout-changed` to `medium` with focus in the Transcript_Panel, the Scenes_Panel, the Preview_Panel, and none; `visiblePanels`, `panelView`, and `focusReturnPanel` per mode; `downloadVisible` results unchanged
    - _Requirements: 9.1, 9.2, 9.3, 9.6, 9.7, 9.11, 10.5, 19.5_

  - [x] 1.5 Update `tests/properties/p69-panel-transitions.property.test.ts`
    - Not optional: this edits an existing property test; add the `side-chosen` case (sets `active` to the panel) to its `switch` so it covers every event; the statement and `{ numRuns: 100 }` stay; P70 runs unchanged over the extended generator
    - _Requirements: 19.5_

  - [x]* 1.6 Write unit tests in `tests/choiceLine.test.ts`
    - The video, subtitles, and storyboard JSON texts for several counts, the singular for one caption and one scene, and `EMPTY_CHOICE` for 0, a negative count, and `NaN`
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x]* 1.7 Write property test for the Side_View model in `tests/properties/p119-side-view-model.property.test.ts`
    - **Property 119: Side_View model**
    - Header `// Feature: scenebeat-compact-layout, Property 119: Side_View model` and `// **Validates: Requirements 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10**`; fast-check with `{ numRuns: 100 }`
    - Uses `layoutModeArb`, `transcriptLikeArb`, and up to 40 events from `panelEventArb`; the reference model of `side` and a small copy of the pre-change transition table (with `side-chosen p` read as `tab-activated p`) for `{ mode, active, newResult }` live in the test file and are checked after every step
    - **Validates: Requirements 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10**

  - [x]* 1.8 Write property test for Panel visibility in `tests/properties/p120-panel-visibility.property.test.ts`
    - **Property 120: Panel visibility**
    - Header `// Feature: scenebeat-compact-layout, Property 120: Panel visibility` and `// **Validates: Requirements 7.5, 7.6, 8.2, 9.11, 10.5**`; fast-check with `{ numRuns: 100 }`
    - Uses `panelStateArb`; checks `visiblePanels`, `panelView` for every Panel, `downloadVisible`, and `focusReturnPanel` against reference sets written independently of the implementation
    - **Validates: Requirements 7.5, 7.6, 8.2, 9.11, 10.5**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Build the components and the styles
  - [x] 3.1 Add the icons to `src/components/icons.tsx`
    - `FilmIcon`, `CaptionsIcon`, `BracesIcon`, `TranscriptIcon`, `PreviewIcon`, `ScenesIcon`, and `PanelIcon({ panel })` (`transcript`, `preview`, `scenes`, and `download` → `DownloadIcon`), all with the shared `base` (20 px, `viewBox 0 0 24 24`, `aria-hidden`, `focusable={false}`) and `currentColor` strokes; existing icons unchanged
    - _Requirements: 3.1, 8.1, 15.1, 15.2, 16.8_

  - [x] 3.2 Implement `src/components/SideSwitch.tsx`
    - `SideSwitchProps { side, onChoose }`; `div.sb-side-switch[role=tablist][aria-label="Side panel"]` with two `role="tab"` buttons `sb-side-tab-transcript` and `sb-side-tab-scenes` (`aria-controls="sb-panel-<panel>"`, `aria-selected`, roving `tabIndex`), each with its `PanelIcon` before the label and no count
    - Click, Enter, and Space call `onChoose`; Left Arrow and Right Arrow move to the other option (wrapping), Home to Transcript, End to Scenes, each focusing the option, calling `onChoose`, and calling `preventDefault`; no transition and no `disabled` state
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 10.8_

  - [x] 3.3 Change `src/components/AppPanel.tsx` to take a `PanelView`
    - Replace the hidden computation and the `tabId` prop with `view: PanelView`: `inert` follows `view.hidden` in the layout effect, `aria-hidden="true"` when hidden, `role="tabpanel"` and `id="sb-panel-<panel>"` when `view.tabpanel`, and `aria-labelledby` of `sb-tab-<panel>`, `sb-side-tab-<panel>`, or `headingId` by `view.labelledBy`; the compact and wide output stays identical to today
    - _Requirements: 7.5, 8.2_

  - [x] 3.4 Rebuild `src/components/ExportPanel.tsx` as the Download_Bar
    - Optional `heading?: ReactNode` rendered first in `.sb-download-bar__top`; the Format_Toggles keep the visually hidden radios, the `name` group, and the visually hidden legend "What do you want to download?", with the label and description spans visually hidden, the Film, Captions, and Braces icons, and a `title` of "<name>: <description>"
    - While video is unsupported: the Video toggle disabled, its `title` "Video: " plus `UNSUPPORTED_MESSAGE`, its `aria-describedby` pointing at the visible `p.sb-export-panel__unsupported`, which moves below the second row
    - The Subtitle_Switch (`fieldset.sb-format__sub`, visually hidden legend "Subtitle file type") only while Subtitles is the effective format, visible texts "SRT" and "VTT", `aria-label` and `title` with the full names; the subtitle choice is kept when it unmounts
    - The second row: the Choice_Line from `choiceLine(…)` as plain text and the Download_Button without `sb-button--large`, same label and icon; during a render the Render_Row (progress, polite live percent and scene text, Cancel) replaces that row, no Download_Button is shown, the message follows, and the toggles and switch are disabled
    - The ExportHandle, `handleDownload`, `startVideo`, validation, file names, notices, and errors are unchanged; `.sb-export-panel` and `.sb-export-panel__unsupported` keep their class names
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 16.1_

  - [x] 3.5 Add the `buttons` variant to `src/components/AspectRatioPicker.tsx`
    - `variant?: 'cards' | 'buttons'` (default `cards`) written to `data-variant`; in `buttons` each `label.sb-ratio__option` gets `title="<label> <hint>"` and the shape is sized from a 16 px longest side (28 px for `cards`); radio values, `aria-label`, `data-ratio`, spans, and legend stay; everything comes from `ASPECT_RATIOS`
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6, 12.7, 16.1_

  - [x] 3.6 Add the stage lift and the Present tooltip to `src/components/Player.tsx`
    - `.sb-player` gets `--sb-stage-lift` = `max(0, region.height − fit.height)` px (0 without a measurement); the Present_Button gets `title="Present"` and keeps its `aria-label`, icon, and "Present" span; the transport controls, the position label, and `StageCanvas` sizing are unchanged
    - _Requirements: 13.3, 13.4, 13.7, 14.3, 14.4, 14.5, 16.1_

  - [x] 3.7 Add the Tab_Icons to `src/components/TabBar.tsx`
    - Each tab renders `<PanelIcon panel>` before `span.sb-tabbar__label`; the percent span and the "New result" dot stay inside the Download tab; roles, ids, `aria-controls`, `aria-selected`, roving `tabIndex`, and keys unchanged
    - _Requirements: 15.1, 15.2, 15.4, 15.5, 15.6_

  - [x] 3.8 Update `src/styles/app.css`
    - Medium grid: `340px minmax(0, 1fr)`, rows `auto minmax(0, 1fr)`, areas `'switch main' 'side main'`, both side Panels in `side`, `.sb-column` in `main` with the Preview flexible and the Download_Panel `max-height: max(var(--sb-download-min), 40%)`; wide keeps its template with explicit `transcript` and `scenes` areas; compact unchanged; remove `--sb-preview-need` and `--sb-transcript-need`
    - Every rule of the design's Visual Specification table: the Download_Panel padding, the Download_Bar rows, the Format_Toggles and checked state, the Subtitle_Switch and segments (allowed to wrap to its own line with a Coarse_Pointer), the Choice_Line, the Download_Button, the Render_Row and message, the Side_Switch and its selected option, the Preview_Header and its `@container (width < 34rem)` rule, the Compact_Ratio_Picker and Ratio_Buttons with the `width < 26rem` card rule scoped to `[data-variant='cards']`, the stage placement and lift outside `wide`, `.sb-player` as the `sb-player` container, the 52 px Play button, the Transport_Row outside `wide`, the `wide`-scoped `@container sb-player (max-width: 519.98px)` rule, the `width < 22rem` icon-only Present rule, the tab column layout, the Download badge, and the dot
    - Coarse-pointer 44 px minimums for every control of criterion 16.2; sizes in `rem`; no transition or animation on the Side_Switch; no media or container query using 560, 768, 1279, or 1280; only theme tokens
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.2, 2.3, 2.4, 3.4, 3.7, 4.6, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.1, 7.2, 7.3, 7.4, 7.9, 7.10, 8.7, 8.8, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.4, 12.5, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 14.1, 14.2, 14.3, 14.6, 14.7, 15.3, 15.7, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7_

  - [x] 3.9 Update `tests/ExportPanel.test.tsx`
    - Not optional: this edits an existing test file; "shows the video info line with ratio and length" expects "<ratio> · <seconds> seconds · no sound", and "shows progress, locks controls, …" expects no Download_Button during the render and its return after; other cases unchanged
    - New cases: Format_Toggle names, descriptions, `title` tooltips, checked state, and icons; the visually hidden legend; the Subtitle_Switch texts "SRT" and "VTT", names, tooltips, absence for Video and Storyboard, and the kept choice after switching away and back; each Choice_Line text; the unsupported Video tooltip and description pointing at the visible message; the heading slot first in the top row; during a fake render the Render_Row, the message, no Download_Button, and disabled toggles
    - _Requirements: 2.2, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.6, 3.7, 3.8, 3.9, 3.10, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 19.1, 19.5_

  - [x] 3.10 Update `tests/layoutCss.test.ts` and `tests/presenterCss.test.ts`
    - Not optional: these edit existing test files; replace the cases the design's "Existing tests that change" table names (the medium two-column grid, the Transcript row, the Download limit, the four Panel minimums, the 520 px format rule, the `width < 26rem` card rule selector, and the compact and 520 px Present aside rules); other cases unchanged
    - New cases with `tests/cssRules.ts`: the medium template and areas, both side Panels in `side`, the 40% Download limit, no media or container query with 560, 768, 1279, or 1280 in the whole file, the removed Need variables, the coarse-pointer 44 px minimums of criterion 16.2, no transition or animation on the Side_Switch, the `width < 34rem` Preview_Header rule, `rem` font sizes of the new blocks, the `wide`-scoped 519.98 px rule, and the `width < 22rem` icon-only Present rule
    - _Requirements: 1.2, 7.1, 7.2, 7.4, 8.7, 13.2, 14.3, 14.7, 16.2, 16.7, 19.2, 19.5_

  - [x] 3.11 Update `tests/AspectRatioPicker.test.tsx`, `tests/Player.test.tsx`, and `tests/TabBar.test.tsx`
    - Not optional: these edit existing test files; existing cases unchanged
    - `AspectRatioPicker`: the `buttons` variant keeps the four radio names and values, adds the "label hint" `title`, sets `data-variant`, and sizes shapes within 16 px; the default is `cards` with no `title`
    - `Player`: the Present_Button `title` "Present" with the name "Present full screen"; `--sb-stage-lift` equals the region height minus the fitted height with a fake `ResizeObserver` and `0px` without one
    - `TabBar`: each tab holds an `svg[aria-hidden="true"]` before its label; names unchanged; the percent and the marker still inside the Download tab
    - _Requirements: 12.1, 12.2, 12.3, 12.7, 13.4, 14.4, 15.1, 15.2, 15.4, 15.5, 19.1_

  - [x]* 3.12 Write the Side_Switch tests in `tests/SideSwitch.test.tsx`
    - `role="tablist"` named "Side panel"; two tabs "Transcript" and "Scenes" with icons and no other text; `aria-selected`, `aria-controls`, ids distinct from `sb-tab-*` and the step headings; roving `tabIndex`; Left, Right, Home, and End focus and choose; click and Enter choose
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 19.1_

  - [x]* 3.13 Write the contrast tests in `tests/compactLayoutContrast.test.ts`
    - With `contrastRatio`: the Choice_Line muted on surface (≥ 4.5:1), icons ink on surface-2, the checked accent on soft over surface, the Side_Switch and Tab_Icon colours, and the Download badge (icons ≥ 3:1, text ≥ 4.5:1)
    - _Requirements: 4.6, 15.7, 16.5_

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Wire the layout into the app
  - [x] 5.1 Change the default viewport in `src/layout/deps.ts`
    - `DEFAULT_LAYOUT_SIZE` becomes `{ width: 1280, height: 800 }` (the Wide_Layout); update its doc comment and the `src/presenter/deps.ts` comment that refers to `defaultLayoutDeps()`; `defaultPresenterDeps()` keeps its 1024x768 screen
    - _Requirements: 19.5_

  - [x] 5.2 Wire `src/components/App.tsx`
    - Each `AppPanel` gets `view={panelView(panelState, panel)}`; `.sb-panels` renders `SideSwitch` first, only in `medium`, dispatching `side-chosen`
    - `handleFrameFocus` also dispatches `focus-entered` when a side Panel other than `side` gets focus; the Replace_Confirmation focus-return effect uses `STEP_HEADING_IDS[focusReturnPanel(panelState)]` and keeps the `new-transcript` guard; `onModeChange` notes focus inside `.sb-side-switch` when leaving `medium`, and a layout effect then focuses the `focusReturnPanel` heading once
    - The Preview_Panel wraps step 2 and the picker in `div.sb-preview-head` and passes `variant={mode === 'wide' ? 'cards' : 'buttons'}`; the Download_Panel passes `heading={<StepTitle id="sb-step-3" step={3} title="Download" />}` to `ExportPanel`
    - Nothing else changes: launches, the Agent_Tools (`liveRef`), help, Presenter_Mode, Saved_Work, and the render keep their behaviour and dispatch no new Side_View change
    - _Requirements: 1.5, 7.3, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 9.2, 9.3, 9.4, 9.6, 9.8, 9.9, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 12.1, 12.2, 13.1, 13.2, 20.1, 20.2_

  - [x] 5.3 Update `tests/App.layout.test.tsx`
    - Not optional: this edits an existing test file; "shows no tablist and no inert Panel in %s" runs for `wide` only, and "medium: Panels are regions named by their headings" keeps the Preview and Download regions and expects the Side_View as a tabpanel; other cases unchanged
    - New medium cases (fake `LayoutDeps` at 1024x768): one `tablist` "Side panel"; the Hidden_Side_Panel inert and `aria-hidden` while mounted; Scenes as the start Side_View with the sample and Transcript after Clear and remount; the side tabpanel labelled by its switch option; the medium tab order by document position; an open Inline_Editor and its draft surviving a switch to Transcript and back; no Tab_Bar in `medium`; no Side_Switch in `wide` and `compact`; `wide → compact → medium` with focus in the Transcript makes Transcript the Side_View; a compact tab choice carried into `medium`; `data-variant="buttons"` in `medium` and `compact` and cards in `wide`
    - _Requirements: 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 8.2, 9.1, 9.5, 9.6, 10.1, 12.1, 12.2, 19.1, 19.5_

  - [x] 5.4 Update `tests/App.test.tsx` and keep the other default-viewport App tests green
    - Not optional: this edits existing test files; "disables input, editors, picker, format choice, Download, and Player controls until cancelled" expects no "Download video" button during the render and an enabled one after Cancel
    - Run the App tests that render `<App />` without a `layout` prop (now the Wide_Layout, for example `tests/App.update.test.tsx`) and adjust only selectors or layout expectations that this spec replaces
    - _Requirements: 5.1, 5.4, 19.5_

  - [x] 5.5 Update `tests/App.launch.test.tsx`
    - Not optional: this edits an existing test file; existing cases unchanged
    - In `medium`: `?action=new` shows the Transcript side view and focuses the textarea; `?action=sample` and a share show Scenes; after a confirmed share while focus was in the textarea, focus lands on the "All scenes" heading
    - _Requirements: 9.2, 9.3, 10.5_

  - [x] 5.6 Update `tests/App.webmcp.test.tsx`
    - Not optional: this edits an existing test file; existing cases unchanged
    - In `medium` with each Side_View, `select_scene` and `set_scene_text` return the same results as in `compact`, and neither the Side_Switch `aria-selected` nor `document.activeElement` changes; with an Inline_Editor open and the Transcript side view shown, a Write_Tool reports `editing`
    - _Requirements: 10.1, 10.4, 19.3_

  - [x] 5.7 Update `tests/App.help.test.tsx` and `tests/App.presenter.test.tsx`
    - Not optional: these edit existing test files; existing cases unchanged
    - In `medium` the Side_Switch is inside the inert App_Frame while the Help_Dialog or the Presentation_Surface is open, and the Side_View is the same after close; the Present_Button gets focus back after Presenter_Mode closes
    - _Requirements: 10.6, 10.7_

  - [x] 5.8 Update `tests/App.persistence.test.tsx`
    - Not optional: this edits an existing test file; existing cases unchanged
    - In `medium`, after a Side_Switch change the saved `scenebeat:work:v1` value is byte-equal to the value before it
    - _Requirements: 9.9, 20.2_

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Update the help guide copy
  - [x] 7.1 Update the Guide_Content in `src/content/guide.ts`
    - `getting-started`: the medium bullet of the design's "Help guide copy" section with `ui('Transcript')` and `ui('Scenes')`
    - `exporting`: the new bullets on the `ui('Video')`, `ui('Subtitles')`, and `ui('Storyboard (JSON)')` buttons and their tooltips, the line next to the download button with `code('16:9 · 42.5 seconds · no sound')`, `ui('SRT')` (default) or `ui('VTT')`, and the progress bar, percentage, scene number, and `ui('Cancel')` replacing the download button; the mentions of the long SRT and WebVTT names become "SRT" and "VTT"
    - `video-shapes`: the small-buttons tooltip bullet; `presenting`: the icon-only `ui('Present')` bullet; `keyboard-shortcuts`: the two Side panel switch rows after the Tab bar rows
    - Check each cited UI name against the string literals in `src/components/` before writing
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_

  - [x] 7.2 Update `tests/guideContent.test.ts`
    - Not optional: this edits an existing test file; adjust only expectations that pin the replaced SRT and WebVTT mentions; `checkGuide(GUIDE_SECTIONS, GUIDE_IMAGES)` stays `[]` and the "every `ui` inline is a string literal in `src/`" test keeps passing
    - New cases: `getting-started` mentions the side switch; `exporting` cites "SRT", "VTT", and the Choice_Line example; `video-shapes` mentions the tooltip; `presenting` mentions the icon-only button; `keyboard-shortcuts` holds the Side panel switch rows with `ArrowLeft`, `ArrowRight`, `Home`, and `End`
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_

- [x] 8. Update the Showcase and Guide_Image definitions
  - [x] 8.1 Update the Showcase_Definition in `src/pwa/showcase.ts`
    - W4 label "The Download panel on desktop: video, subtitle, and storyboard JSON buttons below the scene list"
    - N3 App_State `{ layout: 'compact', ratio: '9:16', panel: 'scenes', select: 'quote', capture: 'frame' }` and label "The Scenes tab on a phone with a quote scene selected; transcript and scene edits stay on this device and work offline"; the file name, Headline "Works offline. Nothing uploaded.", and Subline stay
    - _Requirements: 18.2, 18.3, 18.4_

  - [x] 8.2 Update the Guide_Image_Definition and the guide layouts
    - `src/content/guideImages.ts`: `download-panel` captures `{ layout: 'wide', ratio: '16:9', panel: 'download', capture: 'panel' }` at 764x236 with the design's new alt text and caption; `scene-editing` becomes 760x1174
    - `scripts/screenshots/guideLayouts.ts`: the tiles of both images; `PANEL_CSS` scenes `{ 382, 590 }` and download `{ 382, 118 }`; `STAGE_CSS` 9:16 `{ 256, 456 }` and 4:5 `{ 365, 456 }`; `PLAYER_CSS` unchanged; `checkGuideComposition` with `nominalCapture` sizes stays `[]` for every image
    - _Requirements: 17.7, 17.8_

  - [x] 8.3 Update `tests/appStates.test.ts`
    - Not optional: this edits an existing test file; `TABLE.N3` becomes the compact steps with the Scenes tab, the reveal and click of the first quote row, and no final tab change; the `download-panel` guide mapping uses the wide Download panel steps (`panelWait('download')`); other cases unchanged
    - _Requirements: 17.7, 18.3_

- [x] 9. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 10. Re-render the image sets
  - [x] 10.1 Dry-run the Guide_Image_Set and tune the definitions
    - Run `pnpm build && pnpm render:screenshots --set guide --guide-out-dir /tmp/guide` on macOS with the local Chrome (set `CHROME_PATH` if it is not at the default path); if Chrome cannot run, stop and ask the owner to run this step
    - Take the measured sizes of `download-panel` and `scene-editing` (rounded to even pixels) and any `fill`, `upscale`, or `downscale` message into `GUIDE_IMAGES` and `GUIDE_LAYOUTS` together, and repeat until the run exits 0 with eight files, each under 512 KB, and a total under 2048 KB (about 1.81 MiB expected)
    - _Requirements: 17.7, 17.8_

  - [x] 10.2 Render both sets with `pnpm build && pnpm render:screenshots`, review the images, and tune
    - The run must exit 0, write the seven Showcase_Set files to `public/screenshots/` and the eight Guide_Images to `public/guide/`, and pass every composition, text-fit, and size check
    - Open each image and confirm: the canvas stage (not the Fallback_View), no notice, install button, dialog, caret, or focus ring; `narrow-3-offline.png` shows the compact Scenes tab with the first quote row selected and its edit button (no reset button, since the row is not edited), distinct from `narrow-2-styles.png`; `wide-4-export.png` shows the short Download_Bar below the taller scene list; `download-panel.png` shows the wide Download_Bar; `scene-editing.png` shows the taller Scenes_Panel with the Quote chip and "Edited" on row 2; the other captures look as before apart from the shorter Download panel and 52 px Play button; labels, Headlines, Sublines, alt texts, and captions still match (update them in `src/pwa/showcase.ts` or `src/content/guideImages.ts` if not, and render again)
    - Leave `public/screenshots/`, `public/guide/`, and the definition changes commit-ready together
    - _Requirements: 17.7, 17.8, 18.1, 18.2, 18.4, 18.5_

- [x] 11. Check the build output and the image tests
  - [x] 11.1 Update `tests/guideImages.test.ts`
    - Not optional: this edits an existing test file; the `download-panel` entry takes the final size, alt text, and caption and `scene-editing` its final size (as tuned in task 10.1); `checkGuideImages(GUIDE_IMAGES, files of public/guide/)` stays `[]`; other cases unchanged
    - _Requirements: 17.7, 17.8, 19.5_

  - [x] 11.2 Run `pnpm build && pnpm check:pwa` and `pnpm test`, and fix what they report
    - `pnpm check:pwa` must exit 0: screenshot rules for the re-rendered Showcase_Set, the Guide_Image rules over `dist/guide/` (sizes equal to the definition, at most 512 KiB each and 2 MiB for the set), precache coverage of `guide/`, and no `screenshots/` or `og-image.png` in `sw.js`; fix mismatches in the definitions or re-render, never by weakening a check
    - _Requirements: 17.8, 18.5, 19.5, 20.2_

- [x] 12. Update the steering files and the README
  - [x] 12.1 Update `.kiro/steering/tech.md`
    - P119 and P120 are `scenebeat-compact-layout` (after the `scenebeat-help-guide` entry), next free P121; `choiceLine` in the core module list; `defaultLayoutDeps()` is a fixed 1280x800 viewport (the Wide_Layout) in the layout rule and the testing notes; keep the front matter
    - _Requirements: 19.7_

  - [x] 12.2 Update `.kiro/steering/structure.md`
    - The spec directory `scenebeat-compact-layout/` (Properties 119 to 120); `src/core/choiceLine.ts`; the changed `panelState.ts` exports; `SideSwitch.tsx` in the component list; the `src/layout/deps.ts` default; the new tests (`choiceLine`, `SideSwitch`, `compactLayoutContrast`, `p119`, `p120`); `p01 to p120`; the next free number P121; keep the front matter
    - _Requirements: 19.7_

  - [x] 12.3 Update `.kiro/steering/product.md`
    - Item 8's layout description (the preview-first Medium_Layout with the Side_Switch, the Download_Bar, the Compact_Ratio_Picker, the one-row Transport_Row, and the Tab_Icons), the scope line for `.kiro/specs/scenebeat-compact-layout/` with the exclusions of criterion 20.4, and the spec in the list of the last scope bullet; keep the front matter
    - _Requirements: 19.7, 20.4_

  - [x] 12.4 Update `README.md`
    - The Medium row of the "Single-screen layout" table, the "Video shapes" and "Video export" sections (Download buttons, Choice_Line, SRT | VTT), the "Presenting" note on the icon-only button, the manual layout checklist items 1a, 1b, 3a, and 3b with the numbers of the design's size tables, and the design's manual Chrome check (sizes, coarse pointer, 200% text, reduced motion, screen reader, keyboard only, editing across the switch); keep the content `tests/repo.test.ts` checks
    - _Requirements: 19.6, 19.8_

- [x] 13. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed; confirm `dependencies` still holds only `react` and `react-dom` and `devDependencies` gained nothing, `public/screenshots/` holds the seven Showcase_Set files, and `public/guide/` holds exactly the eight Guide_Images. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 18.5, 19.5, 20.2_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. Tasks 1.4, 1.5, 3.9, 3.10, 3.11, 5.3 to 5.8, 7.2, 8.3, and 11.1 edit existing test files and are not optional. Criteria 19.1 to 19.4 are met only when the optional test tasks (1.6 to 1.8, 3.12, and 3.13) are done as well.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-compact-layout, Property N: <title>` and `// **Validates: Requirements X.Y**`. P119 and P120 belong to this spec; the next free number after it is P121.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.3, so the property test tasks never edit the same file.
- Shared files edited by exactly one task: `src/core/panelState.ts` (1.1), `src/styles/app.css` (3.8), `src/components/App.tsx` (5.2), `src/content/guide.ts` (7.1), and `src/pwa/showcase.ts` (8.1, and 10.2 only when a label must change after review). `src/components/icons.tsx` (3.1) is used by 3.2, 3.4, and 3.7, which run in a later wave.
- Files edited by more than one task, always in different waves: `src/content/guideImages.ts` and `scripts/screenshots/guideLayouts.ts` (8.2, then 10.1 when tuning, then 10.2 only if review changes an alt text or caption); `tests/guideImages.test.ts` (11.1 only, after the final sizes exist); `tests/panelState.test.ts` (1.4 only).
- Task 5.1 moves the default test viewport to the Wide_Layout so the many `render(<App />)` tests keep their meaning; tests that need `medium` pass a fake `LayoutDeps`. `src/main.tsx` always passes the browser deps, so users see no change.
- Task 10 needs Chrome; it is available on the maintainer's macOS machine. The real sizes at every Reference_Viewport, the coarse-pointer targets, 200% text, screen reader output, and the look of the images cannot be verified by the tests; the Render_Script's run-time checks and the README manual check (task 12.4) cover them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4", "1.5", "1.6", "1.7", "1.8"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3.1", "3.3", "3.5", "3.6", "3.8"] },
    { "id": 4, "tasks": ["3.2", "3.4", "3.7"] },
    { "id": 5, "tasks": ["3.9", "3.10", "3.11", "3.12", "3.13"] },
    { "id": 6, "tasks": ["4"] },
    { "id": 7, "tasks": ["5.1", "5.2"] },
    { "id": 8, "tasks": ["5.3", "5.4", "5.5", "5.6", "5.7", "5.8"] },
    { "id": 9, "tasks": ["6"] },
    { "id": 10, "tasks": ["7.1", "8.1", "8.2"] },
    { "id": 11, "tasks": ["7.2", "8.3"] },
    { "id": 12, "tasks": ["9"] },
    { "id": 13, "tasks": ["10.1"] },
    { "id": 14, "tasks": ["10.2"] },
    { "id": 15, "tasks": ["11.1"] },
    { "id": 16, "tasks": ["11.2"] },
    { "id": 17, "tasks": ["12.1", "12.2", "12.3", "12.4"] },
    { "id": 18, "tasks": ["13"] }
  ]
}
```
