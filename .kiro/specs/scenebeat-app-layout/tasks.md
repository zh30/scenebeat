# Implementation Plan: scenebeat-app-layout

## Overview

The plan turns SceneBeat's scrolling page into a single-screen app in TypeScript, following `design.md`. It starts with the pure core modules (`layoutMode`, `stageFit`, `panelState`, `viewportFit`, `reveal`) and their property tests P66 to P72, then adds the injected browser layer in `src/layout/` (`LayoutDeps`, viewport, root scroll lock, element size). Next come the new and changed components (`AppBar`, `AppPanel`, `TabBar`, `Player`, `SceneEditor`, `StoryboardList`, `NoticeArea`) and the CSS rewrite, then the `App` wiring and the tests that need the wired app. Documentation and the manual Chrome checklist come last. Property tests each live in their own file under `tests/properties/`, so they can run in parallel; their shared generators are added to `tests/properties/arbitraries.ts` in one task that runs before them. No runtime dependency is added. All commands use pnpm.

## Tasks

- [x] 1. Implement the pure layout modules in `src/core/`
  - [x] 1.1 Implement `src/core/layoutMode.ts`
    - Export `LayoutMode`, `MEDIUM_MIN_WIDTH = 768`, `WIDE_MIN_WIDTH = 1280`, `MULTI_COLUMN_MIN_HEIGHT = 560`, `ViewportSize`, and `selectLayout` as in the design's "`selectLayout`" algorithm
    - Write the comparisons so that NaN, negative values, and `-Infinity` fail them and give `compact`; never throw
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 1.2 Implement `src/core/stageFit.ts`
    - Export `MIN_STAGE_HEIGHT = 120`, `RegionSize`, `StageFit`, and `fitStage(region, ratio)` as in the design's "`fitStage`" algorithm, taking the ratio from `getAspectRatio` in `src/core/aspectRatio.ts`
    - Clamp inputs below 1 px to 1 px; return unrounded width and height; set `raised: true` only when the largest fitting height is below 120
    - _Requirements: 7.1, 7.2, 7.3_

  - [x] 1.3 Implement `src/core/panelState.ts`
    - Export `PanelId`, `PANELS` (order `transcript`, `preview`, `scenes`, `download`), `TAB_LABELS`, `PanelState`, `PanelEvent`, `initialPanelState`, `panelReducer`, `downloadVisible`, `DownloadTabBadge`, and `downloadTabBadge`, importing `LayoutMode` from `layoutMode.ts`
    - Follow the design's "`panelReducer` transitions" table, then apply the visibility rule (`newResult = false` whenever `downloadVisible(result)`); return the same object when nothing changes
    - `initialPanelState(mode, transcript)`: `active` is `transcript` when `transcript.trim() === ''`, else `preview`; `newResult: false`
    - Keep the state in memory only; do not touch `src/core/savedWork.ts`
    - _Requirements: 3.6, 5.4, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13, 5.14, 10.2_

  - [x] 1.4 Implement `src/core/viewportFit.ts`
    - Export `KEYBOARD_MIN_INSET = 120`, `ViewportFitInput`, `ViewportFit`, and `fitViewport` as in the design's "`fitViewport`" algorithm (inset is `layoutHeight − visual.height × visual.scale`; `offsetTop` is `max(0, visual.offsetTop)` when open; both 0 when closed)
    - _Requirements: 8.1, 8.2, 8.4_

  - [x] 1.5 Implement `src/core/reveal.ts`
    - Export `REVEAL_PADDING = 8`, `RegionBox`, `TargetBox`, and `revealScrollTop(region, target, padding?)` as in the design's "`revealScrollTop`" algorithm, clamped to `[0, scrollHeight − height]`, returning the current `scrollTop` when the target is already inside the padded visible range
    - _Requirements: 10.1, 10.3, 10.4_

  - [x] 1.6 Add the layout generators to `tests/properties/arbitraries.ts`
    - `viewportSizeArb` (biased to 0, 559, 560, 767, 768, 1279, 1280, and 320 to 3840 px, plus NaN, negative values, and Infinity in a separate `anyViewportSizeArb`)
    - `regionSizeArb` (1 to 4000 px, biased to heights near 120) and `aspectRatioIdArb` (the four ids from `ASPECT_RATIOS`)
    - `panelEventArb` and `panelEventsArb` (all seven event kinds, with every `PanelId`, launch intent, and Layout_Mode), `panelStateArb`
    - `transcriptLikeArb` (the existing transcript generator plus empty and whitespace-only strings)
    - `scrollGeometryArb` (a region box with `height ≥ 1`, `scrollHeight ≥ height`, `scrollTop` in range, and a target box inside the region's content, in viewport coordinates)
    - `visualViewportArb` (`null`, or `height`, `offsetTop`, and `scale` in 0.5 to 5)
    - _Requirements: 13.1, 13.2, 13.3_

  - [x]* 1.7 Write unit tests in `tests/layoutMode.test.ts`
    - Boundary examples 767/768 and 1279/1280 at height 800, 559/560 at width 1440, 844x390 and 820x1180 from the design decisions, NaN and negative sizes give `compact`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x]* 1.8 Write unit tests in `tests/stageFit.test.ts`
    - Each Aspect_Ratio in a 1000x500 and a 300x900 region; the raised case at 100x50 and 1000x60; inputs of 0 are treated as 1
    - _Requirements: 7.1, 7.2, 7.3_

  - [x]* 1.9 Write unit tests in `tests/panelState.test.ts`
    - One example per row of the transitions table; the "New result" marker set by `render-ended` while Download is hidden in `compact`, not set in `wide` and `medium`, and cleared by `tab-activated download` and by `layout-changed` to `medium`; `downloadTabBadge` hides the percent while Download is visible; unchanged events return the same object
    - _Requirements: 5.4, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13_

  - [x]* 1.10 Write unit tests in `tests/viewportFit.test.ts`
    - Keyboard open (layout 800, visual 450, scale 1, text field focused); closed without focus, without `visualViewport`, and with an inset of 119; pinch-zoom at scale 2 with visual height 400 not counted as a keyboard; negative `offsetTop` gives 0
    - _Requirements: 8.1, 8.2, 8.4_

  - [x]* 1.11 Write unit tests in `tests/reveal.test.ts`
    - Target above the visible range, below it, already visible (no move), taller than the region (top edge shown), at the end of the content (clamped to the maximum), custom padding
    - _Requirements: 10.1, 10.3, 10.4_

  - [x]* 1.12 Write property test for layout selection in `tests/properties/p66-layout-select.property.test.ts`
    - **Property 66: Layout selection thresholds and monotonicity**
    - Compare against the reference rule for `anyViewportSizeArb`, and check monotonicity for non-negative finite sizes plus non-negative increments
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4**

  - [x]* 1.13 Write property test for the stage fit in `tests/properties/p67-stage-fit.property.test.ts`
    - **Property 67: Stage fit invariant**
    - Filter `regionSizeArb` x `aspectRatioIdArb` to inputs where `min(width, height × r) / r ≥ 120`
    - **Validates: Requirements 7.1, 7.2**

  - [x]* 1.14 Write property test for the minimum stage height in `tests/properties/p68-stage-min-height.property.test.ts`
    - **Property 68: Minimum stage height**
    - Generate inputs where `min(width, height × r) / r < 120` directly (small heights or widths) rather than filtering
    - **Validates: Requirements 7.3**

  - [x]* 1.15 Write property test for Panel transitions in `tests/properties/p69-panel-transitions.property.test.ts`
    - **Property 69: Panel transitions**
    - Use `panelStateArb`, `panelEventArb`, and `transcriptLikeArb`
    - **Validates: Requirements 3.6, 5.4, 5.7, 5.8, 5.9, 5.10, 10.2**

  - [x]* 1.16 Write property test for the New result marker in `tests/properties/p70-panel-marker.property.test.ts`
    - **Property 70: Active Panel and New result marker invariant**
    - Replay `panelEventsArb` through `panelReducer` and an independent reference written in the test that tracks the most recent `render-ended` and whether Download has been visible since; check after every step
    - **Validates: Requirements 5.11, 5.12, 5.13**

  - [x]* 1.17 Write property test for the reveal offset in `tests/properties/p71-reveal-offset.property.test.ts`
    - **Property 71: Reveal offset brings the target into view**
    - Use `scrollGeometryArb` and padding values from 0 to 16
    - **Validates: Requirements 10.1, 10.3, 10.4**

  - [x]* 1.18 Write property test for the viewport fit in `tests/properties/p72-viewport-fit.property.test.ts`
    - **Property 72: Viewport fit for the On_Screen_Keyboard**
    - Use `visualViewportArb`, layout heights from 0 to 3000, and a boolean focus flag
    - **Validates: Requirements 8.1, 8.2, 8.4**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Implement the injected browser layer in `src/layout/`
  - [x] 3.1 Implement `src/layout/deps.ts`
    - Export `VisualViewportLike`, `ViewportEnv`, `FrameScheduler`, `LayoutDeps`, and `defaultLayoutDeps()` as in the design: a fixed 1024x768 layout size (the Medium_Layout, matching jsdom's default window size), no `visualViewport`, subscriptions that never fire and return a no-op unsubscribe, `rootScroll()` returning `{ x: 0, y: 0 }`, a no-op `resetRootScroll`, and `setTimeout(0)`/`clearTimeout` frames
    - _Requirements: 1.7, 2.10, 8.1, 13.5, 13.6_

  - [x] 3.2 Implement `src/layout/useElementSize.ts`
    - Content-box size of a ref via `ResizeObserver`, guarded with `typeof ResizeObserver === 'function'` as `useElementWidth` in `Player.tsx` does; return `{ width: 0, height: 0 }` until measured and when `ResizeObserver` is missing; disconnect on unmount
    - _Requirements: 7.5, 9.3_

  - [x] 3.3 Implement `src/layout/useRootScrollLock.ts`
    - Subscribe to `viewport.onRootScroll` and `viewport.onViewportChange`; on each call, when `rootScroll()` is not `{0, 0}` and no frame is pending, request one frame through `frames.request` that clears the pending flag and calls `resetRootScroll()`; cancel a pending frame and unsubscribe on unmount
    - _Requirements: 1.2, 1.5, 1.6, 1.7, 9.4_

  - [x] 3.4 Implement `src/layout/useViewport.ts`
    - Subscribe once to `viewport.onViewportChange`; on every change compute `selectLayout(layoutSize())` and `fitViewport({ layoutHeight, visual: visualViewport(), textFieldFocused })`
    - Call `onModeChange(mode)` only when the mode differs from `opts.mode`; write `--sb-kb-inset` and `--sb-vv-top` (in px) on `frameRef.current.style` directly; keep `keyboardOpen` as React state and return it
    - Recompute when `textFieldFocused` changes, so focusing a field with the keyboard already up opens the keyboard state
    - _Requirements: 2.10, 3.5, 8.1, 8.2, 8.4_

  - [x] 3.5 Implement `src/layout/browserDeps.ts`
    - Export `createBrowserLayoutDeps()`: `layoutSize` from `window.innerWidth`/`innerHeight`; `visualViewport` from `window.visualViewport` (or `null`); `onViewportChange` subscribing to window `resize` and `orientationchange` and to `visualViewport` `resize` and `scroll`; `rootScroll` from `document.scrollingElement` and `window.scrollX`/`scrollY`; `resetRootScroll` calling `scrollingElement.scrollTo(0, 0)` and `window.scrollTo(0, 0)`; `onRootScroll` as a passive window `scroll` listener; frames from `requestAnimationFrame`/`cancelAnimationFrame`
    - Not imported by any test or by any module other than `src/main.tsx`
    - _Requirements: 1.7, 2.10, 8.1, 12.3_

  - [x]* 3.6 Write unit tests in `tests/useRootScrollLock.test.ts`
    - Fake `ViewportEnv` and `FrameScheduler`: a root scroll event with y = 40 requests one frame and the frame calls `resetRootScroll`; repeated events before the frame runs request no second frame; a viewport change with a non-zero offset also resets; y = 0 requests nothing; unmount cancels the pending frame and unsubscribes
    - _Requirements: 1.7, 13.6_

- [x] 4. Build the new and changed components
  - [x] 4.1 Implement `src/components/AppBar.tsx`
    - `<header className="sb-appbar">` with the brand mark, the name "SceneBeat", a visually hidden `<h1>` "Turn a transcript into an animated storyboard.", and the `children` slot for the Install_UI
    - _Requirements: 2.4, 2.5, 2.8_

  - [x] 4.2 Implement `src/components/AppPanel.tsx`
    - Props `panel`, `mode`, `active`, `headingId`, `tabId`, `scroll: 'panel' | 'inner'`, `children`; render `<section data-panel className="sb-panel sb-panel--{panel}">`
    - In `compact`: `role="tabpanel"`, `id="sb-panel-{panel}"`, `aria-labelledby={tabId}`; when inactive, `aria-hidden="true"` and the `inert` attribute set with `toggleAttribute` in a layout effect (React 18 has no `inert` prop). Otherwise `aria-labelledby={headingId}` and no `inert`
    - `scroll: 'panel'` adds `data-scroll-region` and the `sb-scroll` class to the section
    - _Requirements: 5.3, 5.6, 6.1, 6.7, 6.8, 11.5_

  - [x] 4.3 Implement `src/components/TabBar.tsx`
    - `<nav className="sb-tabbar" aria-label="Sections"><div role="tablist">` with four `<button role="tab" id="sb-tab-{panel}" aria-controls="sb-panel-{panel}" aria-selected>` in `PANELS` order labelled from `TAB_LABELS`; roving `tabIndex` (0 on the active tab, −1 on the others)
    - Left/Right Arrow move and wrap, Home and End jump; each move focuses the tab and calls `onActivate`
    - The Download tab shows `{percent}%` after its label when `badge.percent !== null`, and `<span role="img" aria-label="New result">` when `badge.newResult`
    - No transition or animation on state changes
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.11, 5.12, 11.6_

  - [x] 4.4 Fit the Player stage in `src/components/Player.tsx`
    - Wrap `.sb-player__screen` in `<div className="sb-player__stage-region" ref={regionRef}>`; when `useElementSize(regionRef)` reports both sides ≥ 1, set the screen's inline `width` and `height` from `fitStage(size, ratio)` and `data-raised` when `raised`; otherwise keep the CSS width and no inline size, and keep the last applied size when the region measures below 1 px
    - Keep the stage scale from `useElementWidth(screenRef)` unchanged, so the text layout still matches the video
    - _Requirements: 6.8, 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x] 4.5 Add the reveal callbacks to `src/components/SceneEditor.tsx` and `src/components/StoryboardList.tsx`
    - `SceneEditor`: optional `onReveal?(el: HTMLElement)`, called with the text field in the effect that already focuses it on open, and with the validation message in a layout effect when the message appears
    - `StoryboardList`: optional `onEditorReveal?(el)` passed to each `SceneEditor` as `onReveal`; add `data-scroll-region` and the `sb-scroll` class to `.sb-list__rows`
    - _Requirements: 6.5, 6.6, 10.3, 10.4_

  - [x] 4.6 Forward a ref in `src/components/NoticeArea.tsx`
    - Wrap the component in `forwardRef<HTMLDivElement>` with the same markup, so `App` can measure its height
    - _Requirements: 9.1, 9.3_

  - [x]* 4.7 Write component tests in `tests/TabBar.test.tsx`
    - Four tabs in order with `role="tab"`, `aria-selected`, and `aria-controls`; roving `tabIndex`; Left and Right wrap, Home and End focus and activate; the percent text and the "New result" image name appear from the badge
    - _Requirements: 5.2, 5.3, 5.5, 5.11, 5.12_

  - [x]* 4.8 Extend `tests/Player.test.tsx` for the stage fit
    - Install a fake `ResizeObserver` reporting a 600x300 region: the screen's inline width and height equal `fitStage` for 16:9 and update when the ratio changes to 9:16; with no measurement the inline size is absent; the existing scale and `aspect-ratio` tests stay unchanged
    - _Requirements: 7.4, 7.5_

  - [x]* 4.9 Extend `tests/SceneEditor.test.tsx` for `onReveal`
    - `onReveal` is called with the text field on open and with the `role="alert"` message on a validation error
    - _Requirements: 10.3, 10.4_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 6. Rewrite the layout styles
  - [x] 6.1 Update `src/styles/app.css`
    - Apply the design's "Styling" section: the Root_Document rule (`html, body, #root` viewport sized with `overscroll-behavior: none` outside any media query, `overflow: hidden` on `html`, `overflow: hidden` then `overflow: clip` on `body` and `#root`); the `.sb-app` grid with `100vh` then `100dvh` minus `--sb-kb-inset`, safe-area padding on four sides, `overflow-y: auto` and `overscroll-behavior: contain`; per-`data-layout` padding and gaps; `data-keyboard='open'` translate and Tab_Bar hiding
    - Add the `.sb-panels` grid templates of the "Grid placement per Layout_Mode" table (`minmax(320px, 1fr) minmax(440px, 1.5fr) minmax(320px, 1fr)` in `wide` with a 1600 px max width, two `minmax(320px, 1fr)` columns and two `minmax(0, 1fr)` rows in `medium`, one cell in `compact`), the `.sb-column` flex column (Preview `flex: 1 1 auto`, Download `max-height: 50%`), and `display: contents` in `compact`
    - Add `.sb-panel`, `.sb-panel[inert] { visibility: hidden }`, `.sb-scroll` (vertical only, contained, `scroll-padding-block: 8px`, 4 px inline padding, bottom padding `calc(20px + var(--sb-notice-h))`), `.sb-transcript__textarea` (`flex: 1 1 auto; min-height: 120px; resize: none`), `.sb-list__rows` (no `max-height`), `.sb-player__stage-region`, `.sb-tabbar` with 44 px tabs and the bottom safe-area inset, `--sb-tabbar-h: 60px` on `:root`, the Notice_Area offset above the Tab_Bar in `compact`, `.sb-intro`, the visually hidden `h1`, the iOS install row, and the full-viewport scrolling `.sb-error-boundary`
    - Retarget the Window_Controls_Overlay rules from `.sb-header` to `.sb-appbar` and set the frame `padding-top` to `calc(env(titlebar-area-height, 40px) + 8px)`
    - Remove the rules the design lists under "Removed" (`min-height: 100dvh` and `max-width: 1200px` on `.sb-app`, the notice padding on `.sb-app`, `.sb-main` and the 900 px media query, the header title and tagline styles, `.sb-wco-intro`, `--sb-screen-max-h` and `62vh`, `resize: vertical`, `min-height: 320px`, the list `max-height` values, the display-mode-only `overscroll-behavior` rules)
    - Keep the theme variables, the `.sb-player__screen` `aspect-ratio`, the transition keyframes, the 16 px coarse-pointer font size, the `:focus-visible` outlines, and the 520 px component tweaks; add no transition or animation to `.sb-panel`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.8, 2.1, 2.2, 2.3, 2.5, 2.6, 4.1, 4.2, 4.3, 4.4, 4.6, 4.7, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4, 6.5, 6.7, 6.8, 6.9, 6.10, 7.6, 7.7, 8.2, 8.5, 9.1, 9.2, 9.3, 9.4, 10.5, 11.1, 11.2, 11.3, 11.6, 14.3_

  - [x]* 6.2 Write CSS tests in `tests/layoutCss.test.ts`
    - Read `src/styles/app.css` as text and check every rule listed for `tests/layoutCss.test.ts` in the design's test table: the `html, body, #root` rule with `height: 100%` and `overscroll-behavior: none` outside any `@media` block, `overflow: hidden` on `html`, `100vh` before `100dvh` on `.sb-app`, `env(safe-area-inset-*)` on four sides, no `min-height: 100dvh` on `.sb-app`, no `resize: vertical`, `resize: none` and `min-height: 120px` on the textarea, no `max-height` on `.sb-list__rows`, no `62vh`, the `.sb-scroll` declarations with `--sb-notice-h`, `minmax(320px` and `minmax(440px`, `.sb-panel[inert]` hidden, `.sb-tabbar` hidden under `[data-keyboard='open']`, no transition or animation on `.sb-panel`
    - Read `index.html` and check that the viewport meta has no `maximum-scale` and no `user-scalable=no`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 4.7, 6.3, 6.9, 8.2, 11.4, 11.6, 13.4_

- [x] 7. Wire the layout into the app
  - [x] 7.1 Restructure the render tree in `src/components/App.tsx`
    - Render the frame structure of the design: `.sb-app` (App_Frame, with `ref={frameRef}`) containing `AppBar` (with `InstallButton` in its slot for `install-available`), the iOS install row below it for `ios-instructions`, `.sb-panels` with the Transcript `AppPanel`, the `.sb-column` wrapper holding the Preview and Download `AppPanel`s, the Scenes `AppPanel`, and `TabBar` only in `compact`; render `NoticeArea` (with `ref={noticeRef}`) and `ConfirmReplaceDialog` as siblings after the App_Frame
    - Move the title (as `<p aria-hidden="true">`) and tagline into `.sb-intro` at the top of the Transcript_Panel and the footer line "Made with Kiro for Kiroween 2026 · MIT licensed" to the end of the Transcript_Panel; remove `.sb-header`, `.sb-main`, and `.sb-wco-intro`
    - Give each step heading (`sb-step-1`, `sb-step-2`, `sb-step-3`, and the "All scenes" heading) a stable id and `tabIndex={-1}`; keep every existing control, text, and notice
    - Write `useElementSize(noticeRef).height` to `--sb-notice-h` on the frame style
    - _Requirements: 2.4, 2.6, 2.7, 2.8, 2.9, 4.5, 5.1, 6.5, 9.1, 9.3, 10.6, 11.5, 14.1_

  - [x] 7.2 Wire Panel_State and the layout dependencies in `src/components/App.tsx`
    - Add the optional `layout?: LayoutDeps` prop to `App` and pass it to the inner component (default `defaultLayoutDeps()`, one object per mount)
    - `useReducer(panelReducer, …)` initialised from `selectLayout(layout.viewport.layoutSize())` and the start transcript; set `data-layout` and `data-keyboard` on the App_Frame and pass `mode` and `active` to each `AppPanel`
    - Call `useViewport` with `onModeChange` running `flushSync(() => dispatch({ type: 'layout-changed', mode, focusedPanel: panelOf(document.activeElement) }))`, where `panelOf` reads the closest `[data-panel]`; track `textFieldFocused` from frame `onFocus`/`onBlur` on `textarea` and `input[type=text]`
    - Call `useRootScrollLock(layout.viewport, layout.frames)`
    - Dispatch `focus-entered` from the frame `onFocus` when `panelOf(e.target)` differs from `active`; `tab-activated` from `TabBar.onActivate`; `scene-selected` from the wrapped `select` of `usePlayback`; `render-ended` when `renderStatus.phase` changes from `rendering` to `idle`
    - Pass `downloadTabBadge(panelState, renderStatus.phase === 'rendering' ? renderStatus.progress.percent : null)` to `TabBar`
    - _Requirements: 1.7, 2.10, 3.5, 3.6, 5.4, 5.6, 5.7, 5.10, 5.11, 5.12, 5.13, 5.14, 8.1, 8.2, 8.4, 10.2_

  - [x] 7.3 Wire launch intents, Replace_Confirmation focus, and editor reveal in `src/components/App.tsx`
    - In `applyLaunch`, dispatch `launch-applied` (`new-transcript` when `r.focusInput`, `load-sample` when the target is `SAMPLE_TRANSCRIPT`, else `share`) before the existing focus request, so the Transcript_Panel is active when the textarea is focused
    - After `pendingReplace` becomes `null`, in a layout effect: when `document.activeElement` is `body` or inside an `[inert]` Panel and no `new-transcript` focus request is pending, focus the Active_Panel's step heading
    - Pass `onEditorReveal` to `StoryboardList`: find `el.closest('[data-scroll-region]')` and set its `scrollTop` to `revealScrollTop(...)` from `getBoundingClientRect()`, `scrollTop`, and `scrollHeight`
    - _Requirements: 5.8, 5.9, 9.5, 10.1, 10.3, 10.4_

  - [x] 7.4 Pass the browser layout dependencies in `src/main.tsx`
    - Render `<App pwa={createBrowserPwaDeps()} layout={createBrowserLayoutDeps()} />`
    - _Requirements: 1.7, 2.10, 12.1_

  - [x]* 7.5 Write App layout tests in `tests/App.layout.test.tsx`
    - With fake `LayoutDeps` (controllable layout size, visual viewport, and change callback) and a fake `ResizeObserver`, cover every item listed for `tests/App.layout.test.tsx` in the design's test table: one tablist with four tabs and three `inert`, `aria-hidden` Panels in `compact`; no tablist in `wide` and `medium`; exactly one `h1` in each mode; start Panel Preview with the sample and Transcript after Clear and remount; switching tabs keeps an open Scene_Editor and its unsaved text; a change `wide` to `compact` to `medium` keeps transcript text, caret position, ratio, export choice, and focus, and makes the focused Panel active; DOM order Transcript, Preview, Download, Scenes in every mode; named regions in `medium` and named tabpanels in `compact`; keyboard open with a focused textarea sets `data-keyboard="open"` and hides the Tab_Bar; `--sb-notice-h` follows the Notice_Area size; title, tagline, and footer inside the Transcript_Panel; the Download tab shows the render percent and the "New result" marker with fake video deps
    - _Requirements: 2.4, 2.7, 2.8, 2.9, 2.10, 3.5, 3.6, 4.5, 5.1, 5.6, 5.7, 5.11, 5.12, 8.2, 9.3, 10.6, 11.5, 13.5_

  - [x]* 7.6 Extend `tests/App.launch.test.tsx` for the Compact_Layout
    - With a compact fake `LayoutDeps`: `?action=new` activates Transcript and focuses the textarea; `?action=sample` and a share activate Preview; after "Replace" with focus previously in the Scenes_Panel, focus lands on the Preview step heading
    - _Requirements: 5.8, 5.9, 9.5_

  - [x]* 7.7 Extend `tests/App.install.test.tsx` for the iOS row
    - With iOS Safari install env, the instructions render in the row below the App_Bar; with `install-available`, the Install button renders inside the App_Bar
    - _Requirements: 2.4, 2.6_

  - [x]* 7.8 Extend `tests/App.persistence.test.tsx` for layout state
    - Switching tabs and Layout_Modes writes nothing new to storage, and the stored Saved_Work has the same keys as before this spec
    - _Requirements: 5.14, 14.2_

- [x] 8. Checkpoint - Build, test, and check the PWA output
  - Run `pnpm test`, `pnpm build`, and `pnpm check:pwa`; confirm `dependencies` in `package.json` still holds only `react` and `react-dom` and that every existing test passes with changes limited to selectors and layout expectations this spec replaces. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 13.7_

- [x] 9. Update the documentation and the manual checklist
  - [x] 9.1 Update `.kiro/steering/product.md`
    - Rewrite the "App-like layout" part of item 8: single screen that never scrolls, three columns (wide), two columns (medium), or one Panel with the bottom Tab_Bar (compact) at the 768 and 1280 px widths with the 560 px height gate, Scroll_Regions, the fitted Player stage, the Download tab percent and "New result" marker; add the exclusions of Requirement 14.4 to the scope section; keep the front matter and the existing scope text
    - _Requirements: 14.1, 14.4_

  - [x] 9.2 Update `.kiro/steering/tech.md`
    - Add the `src/layout/` injection rule (`LayoutDeps`; only `src/layout/browserDeps.ts` touches window size, `visualViewport`, root scroll, and `requestAnimationFrame` for layout; only `src/main.tsx` imports it), that the Layout_Selector is the single source of the breakpoints, and the property range P66 to P72 for `scenebeat-app-layout` with the next free number P73; keep the front matter
    - _Requirements: 12.3, 13.1_

  - [x] 9.3 Update `.kiro/steering/structure.md`
    - Add the spec folder `scenebeat-app-layout/` (Properties 66 to 72), `src/layout/` and its files, the new core modules (`layoutMode`, `stageFit`, `panelState`, `viewportFit`, `reveal`), the new components (`AppBar`, `AppPanel`, `TabBar`), the new tests, the "Where new code goes" entry for layout code, and change the next free property number to P73; keep the front matter
    - _Requirements: 14.2_

  - [x] 9.4 Update `README.md`
    - Add a short note on the single-screen layout and the three Layout_Modes, and the manual Chrome checklist from the design's Testing Strategy (sizes, Scroll_Regions, Player fit, compact tabs, on-screen keyboard on real devices, notices, Replace_Confirmation, Window_Controls_Overlay, sub-path, keyboard-only pass); keep the existing content that `tests/repo.test.ts` checks
    - _Requirements: 11.1, 11.2, 12.1_

- [x] 10. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed. Ensure all tests pass, ask the user if questions arise.

- [x] 11. Follow-up fixes from the manual Chrome check
  - [x] 11.1 Split the Ratio_Option hint in `src/components/AspectRatioPicker.tsx`
    - Add a local helper that splits `spec.hint` at the first `' · '`: the Ratio_Kind is the text before it (or the whole hint), the Ratio_Platforms are the separator and the rest (or empty)
    - Inside `span.sb-ratio__hint` render `<span className="sb-ratio__kind">` and, only when the Ratio_Platforms are not empty, `<span className="sb-ratio__platforms">`, with no added whitespace, so the hint's text content stays exactly `spec.hint`
    - Keep the fieldset, legend, radio inputs, values, `SHAPE_MAX_PX`, the shape span, the `sb-ratio__label` span, and the `{' '}` between label and hint unchanged; do not edit `src/core/aspectRatio.ts`
    - _Requirements: 16.3, 16.4, 16.5, 16.6, 16.7_

  - [x] 11.2 Change the column heights in `src/styles/app.css`
    - Add `--sb-preview-need: calc(240px + 18rem)`, `--sb-transcript-need: calc(120px + 22rem)`, `--sb-scenes-min: 13rem`, and `--sb-download-min: 10rem` to the `.sb-app` rule, each with a comment naming its glossary term
    - In the base `.sb-panels` rule (the Medium_Layout) replace `grid-template-rows: minmax(0, 1fr) minmax(0, 1fr)` with `minmax(min(var(--sb-transcript-need), 100% - var(--sb-gap) - var(--sb-scenes-min)), 1fr) minmax(0, 1fr)`; leave the `wide` and `compact` overrides as they are
    - Reduce `.sb-column > .sb-panel--download` to `flex: 0 0 auto` and add `.sb-app:not([data-layout='compact']) .sb-column > .sb-panel--download { max-height: max(var(--sb-download-min), min(50%, 100% - var(--sb-gap) - var(--sb-preview-need))); }`; update the comment above `.sb-column` to describe the new priority (Preview_Need first, then the Download content, never below 10rem or above 50%)
    - Keep `.sb-player__stage-region` `min-height: 120px`
    - _Requirements: 4.3, 4.4, 15.1, 15.2, 15.3, 15.4_

  - [x] 11.3 Restyle the Ratio_Options in `src/styles/app.css`
    - Apply the Ratio_Option rules of the design's "Amendment: column heights and Ratio_Options": the one-row base grid of four, the two-line `.sb-ratio__option` grid (`'shape label' 'hint hint'`, `min-height: 44px`, `padding: 6px 8px`, existing border, background, cursor, and transition kept), `.sb-ratio__text { display: contents }`, the grid areas of shape, label, and hint, `.sb-ratio__hint` at 0.75rem wrapping with no `nowrap` and no `text-overflow`, and the visually hidden `.sb-ratio__platforms`
    - Replace the `@container (max-width: 480px)` picker rule with `@container (width < 26rem)`: two columns, the card layout (`display: flex`, `gap: 10px`, `min-height: 56px`, `padding: 8px 12px`), `.sb-ratio__text { display: grid; min-width: 0 }`, and `.sb-ratio__platforms` shown in flow and wrapping
    - Keep the checked, focus, disabled, hover, and reduced-motion rules and the `@media (max-width: 520px)` padding tweak
    - _Requirements: 15.5, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6_

  - [x]* 11.4 Extend `tests/AspectRatioPicker.test.tsx`
    - Keep every existing case unchanged (accessible names `^<id>\s*<hint>$`, label text containing the id and the hint)
    - New case: per option, `.sb-ratio__kind` text is "Landscape", "Portrait", "Square", "Portrait post"; `.sb-ratio__platforms` text is " · YouTube", " · TikTok, Reels, Shorts, 抖音", absent for 1:1, and " · Instagram"; `.sb-ratio__hint` text content equals the hint in `ASPECT_RATIOS`
    - _Requirements: 16.3, 16.6, 16.7, 16.8_

  - [x]* 11.5 Extend `tests/layoutCss.test.ts` for the column heights and the Ratio_Options
    - Using `tests/cssRules.ts`: the four custom properties on `.sb-app` with their values; the base `.sb-panels` `grid-template-rows` contains `var(--sb-transcript-need)`, `var(--sb-scenes-min)`, and `1fr`; the `.sb-app:not([data-layout='compact']) .sb-column > .sb-panel--download` rule has a `max-height` containing `var(--sb-download-min)`, `50%`, and `var(--sb-preview-need)`, and no other rule styling `sb-panel--download` sets `max-height`; `.sb-player__stage-region` keeps `min-height: 120px`
    - No rule whose subject carries a class starting with `sb-ratio` sets `text-overflow: ellipsis`; the base `.sb-ratio__options` has `repeat(4`; an `@container` rule whose header contains `26rem` sets `.sb-ratio__options` to `repeat(2` and `.sb-ratio__platforms` to `position: static`; the base `.sb-ratio__platforms` has `clip`; the base `.sb-ratio__option` has `min-height: 44px`
    - Keep the existing cases unchanged
    - _Requirements: 4.3, 4.4, 15.6, 16.1, 16.2, 16.4, 16.8_

  - [x] 11.6 Update the manual checklist in `README.md`
    - Add items 3a (medium fit at 1080x802 and 1024x768, with the expected stage heights and Panel minimums, and the constant check) and 3b (Ratio_Options in one row without "…", two rows on narrow Panels, the Download_Panel filling the Panel area in `compact`) from the design's "Manual Chrome checklist"; keep the content `tests/repo.test.ts` checks
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 16.3_

  - [x] 11.7 Checkpoint - Ensure all tests pass
    - Run `pnpm test`, `pnpm build`, and `pnpm check:pwa`. Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 13.7_

- [x] 12. Wide column widths (follow-up from the Chrome measurement at 1440x900)
  - [x] 12.1 Change the wide grid template in `src/styles/app.css`
    - In `.sb-app[data-layout='wide'] .sb-panels` replace `grid-template-columns: minmax(320px, 1fr) minmax(440px, 1.5fr) minmax(320px, 1fr)` with `minmax(320px, 1fr) minmax(470px, 1.4fr) minmax(362px, 1.2fr)`; keep the rows, the areas, the 1600 px max width, and every other rule
    - Add a short comment above it with the derivation: Panel content box = border box − 42 px; 470 px keeps the Ratio_Options in one row (26rem) and a 16:9 stage 240 px tall at 1280; 362 px gives the Scenes_Panel 320 px content; 1 : 1.4 : 1.2 puts the Scene_List_Width at about 401 px at 1440x900 and 454 px at 1600 px
    - Leave the base (medium) `grid-template-columns` and the container-query thresholds of the scene list as they are
    - _Requirements: 4.7, 4.8_

  - [x]* 12.2 Update `tests/layoutCss.test.ts` for the wide template
    - Replace the case "has a three-column grid with 320px side columns and a 440px centre column (wide)" (it asserts the shape `minmax(320px …) minmax(440px …) minmax(320px …)`, which this amendment replaces) with a case asserting that the wide `grid-template-columns` is exactly `minmax(320px, 1fr) minmax(470px, 1.4fr) minmax(362px, 1.2fr)` (whitespace-normalised, read from the rule whose selector is `.sb-app[data-layout='wide'] .sb-panels`)
    - Optionally derive the three widths from the parsed template and assert at viewport widths 1280, 1440, 1600, and 1920 (columns area = min(width − 48, 1600) − 40, fr shared after minimums) that the Transcript is ≥ 320, the Preview content (width − 42) is ≥ 416, the Scenes content (width − 50) is ≥ 384 at 1440 and ≥ 424 at 1600 and 1920, and the minimums sum to at most 1192
    - Keep the medium-grid case and every other case unchanged
    - _Requirements: 4.7, 4.8, 4.9_

  - [x] 12.3 Update the README checklist and the wording that mentions the ratio or minimums
    - `README.md` layout checklist (item 1 of "Manual Chrome checklist" for the layout): add item 1a from the design's "Manual Chrome checklist" (widths at 1280x800, 1440x900, 1600x900, 1920x1080, the one-line row at 1440x900, the 240 px stage and one-row picker at 1280x800); keep the content `tests/repo.test.ts` checks
    - `README.md` scene-list checklist item 1: change "the wide side column at 1440×900 (about 336 px)" to "about 401 px", and add that an unedited selected row shows its buttons on the first line there
    - Search `README.md` and `.kiro/steering/product.md` for a stated column ratio or the 320/440 minimums; at the time of writing neither names them, so change them only if a match exists (the README layout table row "Wide" and item 8 of `product.md` stay as they are)
    - _Requirements: 4.7, 4.8_

  - [x] 12.4 Checkpoint - Ensure all tests pass
    - Run `pnpm test`, `pnpm build`, and `pnpm check:pwa`. Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 13.7_

- [x] 13. Full-width wide layout (user request: fixed side columns, the centre column takes the rest)
  - [x] 13.1 Change the wide layout rules in `src/styles/app.css`
    - In `.sb-app[data-layout='wide'] .sb-panels` replace `grid-template-columns: minmax(320px, 1fr) minmax(470px, 1.4fr) minmax(362px, 1.2fr)` with `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` and add `max-width: none`; keep the rows, the areas, the frame padding, and the safe-area padding
    - Leave `max-width: 1600px` and `margin-inline: auto` in the base `.sb-panels` rule, so the `medium` and `compact` layouts do not change
    - Replace the comment above the wide rule with the new derivation: Panel content box = border box − 42 px; 470 px keeps the Ratio_Options in one row (26rem) and a 16:9 stage 240 px tall at 1280; side tracks grow to 360 and 434 px before the centre gets the rest (from a 1352 px viewport); Scene_List_Width = Scenes − 50 = 332 at 1280 and 384 from 1352
    - Add `.sb-app[data-layout='wide'] .sb-export-panel { max-width: 45rem; }` with a one-line comment (start-aligned, the three format cards stay one row); add no auto margins
    - Leave the medium template, the Download height limit, the stage rules, and the container-query thresholds of the scene list as they are
    - _Requirements: 2.3, 4.7, 4.8, 4.10_

  - [x]* 13.2 Update `tests/layoutCss.test.ts` for the full-width wide layout
    - Change `WIDE_TEMPLATE` and the case "has the wide three-column template …" to assert exactly `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` (whitespace-normalised, from the rule whose selector is `.sb-app[data-layout='wide'] .sb-panels`)
    - Add a case asserting that the wide `.sb-panels` rule declares `max-width: none`, so the base 1600 px cap does not apply in `wide`
    - Add a case asserting that `.sb-app[data-layout='wide'] .sb-export-panel` declares `max-width: 45rem` and no `margin-inline: auto`
    - Rewrite the "wide column widths derived from the template" block: remove `MAX_WIDTH = 1600` and the cap; columns area = width − 48 − 40; parse each track's minimum and maximum (`1fr` = no maximum), start every track at its minimum, share the free width equally between the side tracks up to their maximums, give the rest to the centre track
    - Assert at 1280, 1366, 1440, 1920, and 2560: the widths match the design's "Wide column widths" table (340 / 470 / 382 at 1280; 360 / 484 / 434 at 1366; 360 / 558 / 434 at 1440; 360 / 1038 / 434 at 1920; 360 / 1678 / 434 at 2560), the three widths plus 88 equal the viewport width, the Transcript is from 320 to 360, the Preview content (centre − 42) is ≥ 416, and the Scenes content (Scenes − 50) is 332 at 1280 and 384 from 1366
    - Replace the case "gives the Scenes list at least 384px of content at 1440 and 424px from 1600" with "gives the Scenes list 384px of content from 1366"; the 424 px expectation is dropped (Req 4.8 amendment)
    - Keep the medium-grid case and every other case unchanged
    - _Requirements: 2.3, 4.7, 4.8, 4.9, 4.10_

  - [x] 13.3 Update the README checklists and the steering product description
    - `README.md` "Single-screen layout" table, row "Wide": replace "Content is capped at 1600 px and centred." with a sentence saying the columns fill the window: the Transcript and Scenes columns have fixed widths and the centre column (Preview above Download) takes the rest
    - `README.md` layout checklist item 1: replace "(wide, content capped at 1600 px and centred)" with the wide sizes 1280×800, 1440×900, 1920×1080, and 2560×1440 and "panels fill the window"; item 1a: replace the sizes, the expected widths, and the list widths with those of the design's checklist item 1a (1280, 1366, 1440, 1600, 1920, 2560; list about 332 and 384), say that edited selected rows keep their buttons on a second line at every wide size, and add the Download content check (at most 720 px, left-aligned, three cards in one row)
    - `README.md` scene-list checklist item 1: change "the wide side column at 1440×900 (about 401 px)" to "about 384 px", "600 px or more (wide 1920×1080)" to "384 px (wide 1920×1080)", and "At 1440×900 (about 401 px) … until the window is 1600 px wide" to say that at 384 px an unedited selected row shows its buttons on the first line and an edited one on a second line at every wide size
    - `.kiro/steering/product.md` item 8 "App-like layout": after "three columns at 1280 px and wider (Transcript | Preview above Download | Scenes)" add that the columns fill the window, with fixed-width side columns and the centre column taking the rest; search `.kiro/steering/product.md`, `tech.md`, and `structure.md` for "1600" and change any match (none at the time of writing)
    - Keep the content `tests/repo.test.ts` checks in `README.md`
    - _Requirements: 2.3, 4.7, 4.8, 4.10_

  - [x] 13.4 Checkpoint - Ensure all tests pass
    - Run `pnpm test`, `pnpm build`, and `pnpm check:pwa`. Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 13.7_

- [x] 14. Full-height preview in the wide layout (user request: bigger picture, Download moved to the right column)
  - [x] 14.1 Change the wide grid and the Download height rules in `src/styles/app.css`
    - In `.sb-app[data-layout='wide'] .sb-panels` keep `grid-template-columns: minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` and `max-width: none`; replace `grid-template-rows: minmax(0, 1fr)` with `minmax(var(--sb-scenes-min), 1fr) fit-content(max(var(--sb-download-min), min(60%, 100% - var(--sb-gap) - var(--sb-scenes-min))))` and `grid-template-areas: 'transcript centre scenes'` with `'transcript preview scenes' 'transcript preview download'`
    - Add `.sb-app[data-layout='wide'] .sb-column { display: contents; }`, `.sb-app[data-layout='wide'] .sb-panel--preview { grid-area: preview; }`, and `.sb-app[data-layout='wide'] .sb-panel--download { grid-area: download; }`
    - Change the selector `.sb-app:not([data-layout='compact']) .sb-column > .sb-panel--download` to `.sb-app[data-layout='medium'] .sb-column > .sb-panel--download`, keeping its `max-height` value, so the Preview_Need-based limit no longer applies in `wide`
    - Update the "Grid placement per Layout_Mode" comment above `.sb-panels` (wide: Transcript | Preview | Scenes over Download), the comment above the wide rule (Download row = content up to max(10rem, min(60%, area − gap − 13rem)); Scenes takes the rest; Transcript and Preview span both rows), and the "Centre column" comment (the limit applies only in `medium`; in `wide` and `compact` `.sb-column` is `display: contents`)
    - Leave the column template, the medium rows and areas, the compact rules, the stage rules, `--sb-preview-need` and the other custom properties, and the scene-list container queries unchanged; do not change `src/components/App.tsx` or the document order
    - _Requirements: 4.1, 4.3, 4.11, 4.12, 10.6_

  - [x] 14.2 Remove the wide Download content cap in `src/styles/app.css`
    - Delete the rule `.sb-app[data-layout='wide'] .sb-export-panel { max-width: 45rem; }` and its comment
    - Keep `@container (max-width: 520px) { .sb-format__options { grid-template-columns: 1fr; } }`, which stacks the three format cards in the 340 to 392 px Download_Panel content box; change its comment to name the wide right column as one of the narrow Panels
    - No change to `src/components/ExportPanel.tsx`: the stacked cards, the SRT/WebVTT pills, and the 200 px Download button fit in 340 px
    - _Requirements: 4.10_

  - [x]* 14.3 Update `tests/layoutCss.test.ts` for the full-height preview
    - Replace the case "caps the wide Download content at 45rem, start-aligned (Req 4.10)" with a case asserting that no top-level rule whose selector contains `[data-layout='wide']` and styles `sb-export-panel` sets `max-width`, and that an `@container` rule with `520px` sets `.sb-format__options` to `grid-template-columns: 1fr`
    - Add cases on the rule `.sb-app[data-layout='wide'] .sb-panels`: `grid-template-areas` normalised (quotes and whitespace) equals the two rows `transcript preview scenes` and `transcript preview download`, so `download` is under `scenes` and `preview` fills both rows; `grid-template-rows` contains `var(--sb-scenes-min)`, `1fr`, `fit-content(`, `var(--sb-download-min)`, and `60%`
    - Add cases asserting `.sb-app[data-layout='wide'] .sb-column` has `display: contents`, `.sb-app[data-layout='wide'] .sb-panel--preview` has `grid-area: preview`, and `.sb-app[data-layout='wide'] .sb-panel--download` has `grid-area: download`
    - In "limits the Download_Panel height only outside compact", rename it to "limits the Download_Panel height only in medium" and change the selector to `.sb-app[data-layout='medium'] .sb-column > .sb-panel--download`; keep the checks for `var(--sb-download-min)`, `50%`, `var(--sb-preview-need)`, and that no other rule styling `sb-panel--download` sets `max-height` (so the Preview column has no Download cap in `wide`)
    - Keep the column-width cases and every other case unchanged
    - _Requirements: 4.3, 4.10, 4.11, 4.12, 4.13, 15.6_

  - [x]* 14.4 Extend `tests/App.layout.test.tsx` for the wide DOM order
    - With fake `LayoutDeps` at 1440x900 (`wide`): the Preview and Download Panels are still the children of `.sb-column`, in that order; the Panel DOM order is Transcript, Preview, Download, Scenes (reuse the existing order helper); the Player's Next button precedes the first Download control and that control precedes the "All scenes" heading in document order (`compareDocumentPosition`)
    - Keep the existing per-mode order cases unchanged
    - _Requirements: 10.6_

  - [x] 14.5 Update the README and the steering product description
    - `README.md` "Single-screen layout" table, row "Wide": "Three columns: Transcript on the left, Preview filling the centre, Scenes above Download on the right", keeping the sentence about fixed side widths and the centre taking the rest
    - `README.md` layout checklist: in item 1a drop the Download content check (720 px, left-aligned, three cards in one row) and the "limited by height" note for 16:9 at 1920×1080 and 2560×1440; add item 1b with the sizes, the expected stage sizes per ratio, and the Download / Scenes heights of the design's checklist item 1b; in item 3a change "Repeat at 1280×800 and 1440×900 (wide)" to say the wide Preview has no Download below it; in item 10 add wide to the keyboard pass with its tab order (Transcript, Preview, Download at the bottom right, then Scenes)
    - `.kiro/steering/product.md` item 8 "App-like layout": change "(Transcript | Preview above Download | Scenes)" to "(Transcript | Preview | Scenes above Download)"; search `.kiro/steering/structure.md` and `tech.md` for "Preview above Download" or "Preview over Download" in a wide context and change any match (none at the time of writing)
    - Keep the content `tests/repo.test.ts` checks in `README.md`
    - _Requirements: 4.1, 4.10, 4.11, 4.12, 10.6_

  - [x] 14.6 Checkpoint - Ensure all tests pass
    - Run `pnpm test`, `pnpm build`, and `pnpm check:pwa`. Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 13.7_

## Notes

- Tasks marked with `*` are optional test tasks; the user plans to run all of them.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each with the comment `Feature: scenebeat-app-layout, Property N: <text>` and `**Validates: Requirements X.Y**`.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.6, so the property test tasks never edit the same file.
- Tasks 7.1, 7.2, and 7.3 all edit `src/components/App.tsx` and run one after another.
- Real layout, scrolling, paint timing, and on-screen keyboard behaviour cannot be verified in jsdom; they are covered by the pure-function properties, CSS text assertions, component tests with fake `LayoutDeps`, and the manual Chrome checklist in the README (task 9.4).
- Section 11 holds the follow-up fixes from the manual Chrome check (amended criteria 4.3 and 4.4, new Requirements 15 and 16). It adds no property; P76 stays the next free number. Tasks 11.2 and 11.3 both edit `src/styles/app.css` and run in separate waves. Section 10 of `.kiro/specs/scenebeat-scene-list/tasks.md` also edits `src/styles/app.css` and `README.md`; run the two sections one after the other, not in parallel.
- Section 12 changes the Wide_Layout column proportion (1 : 1.4 : 1.2) and minimums (320 / 470 / 362 px) after the Chrome measurement at 1440x900 (Req 4.7 to 4.9). It adds no property; P76 stays the next free number. Task 12.1 edits `src/styles/app.css`; 12.2 edits `tests/layoutCss.test.ts` and replaces the assertion on the old `minmax(440px …)` template; 12.3 edits `README.md`. The scene-list spec is not changed: its container-query thresholds (24rem, 26.5rem) stay.
- Section 13 makes the Wide_Layout full width at the user's request: no 1600 px cap in `wide`, template `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)`, and the Download_Panel content capped at 45rem (Req 2.3, 4.7 to 4.10). It replaces the section 12 proportion and its 424 px Scenes list expectation from 1600 px; the medium and compact layouts do not change. It adds no property; P76 stays the next free number. Task 13.1 edits `src/styles/app.css`; 13.2 edits `tests/layoutCss.test.ts`; 13.3 edits `README.md` and `.kiro/steering/product.md`. The scene-list spec documents are not edited; their manual checklist value for the wide side column ("about 336 px" in `.kiro/specs/scenebeat-scene-list/design.md`) is already stale and stays as a historical record.
- Section 14 gives the Preview_Panel the full centre column in the Wide_Layout and moves the Download_Panel under the Scenes_Panel in the right column, at the user's request (Req 4.1, 4.3, 4.10 to 4.13, 10.6, 15.6). It changes CSS only: `.sb-column` becomes `display: contents` in `wide` and the Panels are placed by grid areas, so the markup and the document order stay. The medium and compact layouts and the column widths do not change. It adds no property; P76 stays the next free number. Tasks 14.1 and 14.2 both edit `src/styles/app.css` and run in separate waves; 14.3 edits `tests/layoutCss.test.ts`; 14.4 edits `tests/App.layout.test.tsx`; 14.5 edits `README.md` and `.kiro/steering/product.md`. Expected stage and Panel sizes are in the design's "Wide column heights (full-height Preview)" and checklist item 1b.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.4", "1.5"] },
    { "id": 1, "tasks": ["1.3", "1.7", "1.8", "1.10", "1.11"] },
    { "id": 2, "tasks": ["1.6", "1.9"] },
    { "id": 3, "tasks": ["1.12", "1.13", "1.14", "1.15", "1.16", "1.17", "1.18"] },
    { "id": 4, "tasks": ["2"] },
    { "id": 5, "tasks": ["3.1", "3.2"] },
    { "id": 6, "tasks": ["3.3", "3.4", "3.5"] },
    { "id": 7, "tasks": ["3.6", "4.1", "4.2", "4.3", "4.4", "4.5", "4.6"] },
    { "id": 8, "tasks": ["4.7", "4.8", "4.9"] },
    { "id": 9, "tasks": ["5"] },
    { "id": 10, "tasks": ["6.1", "7.1", "7.4"] },
    { "id": 11, "tasks": ["6.2", "7.2"] },
    { "id": 12, "tasks": ["7.3"] },
    { "id": 13, "tasks": ["7.5", "7.6", "7.7", "7.8"] },
    { "id": 14, "tasks": ["8"] },
    { "id": 15, "tasks": ["9.1", "9.2", "9.3", "9.4"] },
    { "id": 16, "tasks": ["10"] },
    { "id": 17, "tasks": ["11.1", "11.2"] },
    { "id": 18, "tasks": ["11.3", "11.4"] },
    { "id": 19, "tasks": ["11.5", "11.6"] },
    { "id": 20, "tasks": ["11.7"] },
    { "id": 21, "tasks": ["12.1"] },
    { "id": 22, "tasks": ["12.2", "12.3"] },
    { "id": 23, "tasks": ["12.4"] },
    { "id": 24, "tasks": ["13.1"] },
    { "id": 25, "tasks": ["13.2", "13.3"] },
    { "id": 26, "tasks": ["13.4"] },
    { "id": 27, "tasks": ["14.1"] },
    { "id": 28, "tasks": ["14.2"] },
    { "id": 29, "tasks": ["14.3", "14.4", "14.5"] },
    { "id": 30, "tasks": ["14.6"] }
  ]
}
```
