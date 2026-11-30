# Implementation Plan: scenebeat-presenter-mode

## Overview

The plan adds Presenter_Mode in TypeScript, following `design.md`. It starts with the five pure modules in `src/core/` (Key_Map, Presenter_State, Presentation_Fit, Control_Visibility, Wake_Lock_Policy), the `settledClock` addition to the Preview_Clock, and the `presenting` input of the Update_Gate, with their property tests P92 to P99. Then come the stage plumbing (`suspend` and `resumeSettled` on the stage controller, `suspended` and `handleRef` on `StageCanvas`, and `useStageSource` extracted from `Player`), the `src/presenter/` browser layer and its hooks, the Present_Button, `PresenterControls`, `PresentationSurface`, the CSS, and the wiring through `App` and `main.tsx` (Regeneration_Delay flush, `inert`, Launch_Intent deferral, Update_Gate). Component, parity, manual-hold, CSS, and repo tests follow, then the steering files and the README, and the final checkpoint. No runtime dependency is added, and the storyboard JSON, Saved_Work, subtitles, video export, the Scene_Painter, the existing Preview_Clock rules, the manifest, and the service worker do not change. All commands use pnpm.

## Tasks

- [x] 1. Add the pure Presenter_Mode logic in `src/core/`
  - [x] 1.1 Implement `src/core/presenterKeys.ts`
    - Export `NavigationCommand`, `SurfaceKind` (`pending`, `fullscreen`, `overlay`), `KeyInput`, `KeyDecision`, `NEXT_KEYS` (`ArrowRight`, `ArrowDown`, `PageDown`, `' '`, `Enter`), `PREVIOUS_KEYS` (`ArrowLeft`, `ArrowUp`, `PageUp`, `Backspace`), and `mapPresenterKey(k)`
    - Apply the design's rule table, first match wins: Control, Meta, or Alt gives no command and no `preventDefault`; `F5` (Shift and repeat allowed) is consumed with no command; `Tab` reveals with no command; `Escape` is `exit` with `preventDefault` on `overlay` and `pending` and no command on `fullscreen`; `Enter` or Space on a button gives no command; a repeated table key gives no command with `preventDefault`; a table key, `Home`, or `End` gives its command with `preventDefault`; every other key gives nothing
    - Pure: no DOM, React, timers, or clock
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.5, 12.3_

  - [x] 1.2 Implement `src/core/presenterState.ts`
    - Export `AdvanceMode`, `PresenterState`, `PresenterEvent`, `PresenterEffect`, `PresenterStep`, `CLOSED`, and `presenterStep(s, e)` with the design's transition table
    - `open` with `total ≥ 1` opens in `manual` at the clamped index with surface `pending` (Fullscreen API available) or `overlay`, effects `pause` then `request-fullscreen` when available; `open` with `total = 0` stays closed with no effects
    - `fullscreen-entered`, `fullscreen-failed`, and `fullscreen-left` per the table (a late entry moves `overlay` to `fullscreen`); navigation commands clamp at the ends and emit `select` only when the index changes; `command exit`, `fullscreen-left` on `fullscreen`, and `sync` with `total = 0` close with `exit-fullscreen` (surface `fullscreen` or `pending`) followed by `closed(index)` as the last effect
    - `set-mode auto` from `manual` emits `play-from-elapsed`; `set-mode manual` or `hidden` from `auto` emits `pause`; `sync` rules for `storyboardChanged` (clamp, mode `manual`), the end of Auto_Advance (`playing` false), Auto_Advance ticks, and the manual corrections (`select`, `pause`); every event except `open` is ignored while closed
    - _Requirements: 2.1, 2.2, 4.1, 4.4, 4.5, 4.6, 4.7, 4.8, 5.2, 5.4, 5.5, 5.6, 5.7, 8.1, 8.2, 8.6, 10.4, 10.5, 10.7, 12.3_

  - [x] 1.3 Implement `src/core/presentationFit.ts`
    - Export `ScreenSize`, `PresentationRect`, and `fitPresentation(screen, ratio)`: values below 1 and NaN count as 1; `width = min(W, H × r)`, `height = min(width / r, H)`, centred; no Min_Stage_Height, no rounding
    - _Requirements: 2.4, 12.3_

  - [x] 1.4 Implement `src/core/controlVisibility.ts`
    - Export `CONTROLS_HIDE_DELAY_MS = 2000`, `VisibilityState`, `VisibilityEvent`, `initialVisibility(at)`, `visibilityStep(s, e)`, `controlsShown(s, now)`, and `hideDueAt(s)` as in the design; `focus` sets `keyboardFocusInside = inside && keyboard` without restarting the delay; `navigation` changes nothing
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 12.3_

  - [x] 1.5 Implement `src/core/wakeLockPolicy.ts`
    - Export `MAX_REQUESTS_PER_VISIBLE_PERIOD = 2`, `WakeLockState`, `WakeLockEvent`, `WakeLockEffect`, `initialWakeLock(visible)`, and `wakeLockStep(s, e)` with the design's rules (`canRequest = open && visible && !held && !pending && requests < 2`; `open` and `visible` reset `requests`; a `granted` after close emits `release`; `rejected` never retries; `released` requests once more when allowed; `close` releases a held lock; every `request` sets `pending` and counts)
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 12.3_

  - [x] 1.6 Add `settledClock` to `src/core/previewClock.ts`
    - `settledClock(c, nowMs)` returns `{ ...c, mode: 'frozen', playing: false, anchorMs: c.settleMs, anchorAt: nowMs }`; `nextClock`, `elapsedAt`, and `needsFrames` stay unchanged (P91 keeps passing)
    - _Requirements: 8.3_

  - [x] 1.7 Add the `presenting` input to `src/core/updateGate.ts`
    - `UpdateInputs` gains optional `presenting?: boolean` (default `false`); `reloadEnabled = visible && !renderInProgress && !editing && !presenting`; `visible` and `note` unchanged, so existing callers and P63 stay valid
    - _Requirements: 10.2_

  - [x] 1.8 Add the presenter generators to `tests/properties/arbitraries.ts`
    - Key inputs (table keys, `Escape`, `F5`, `Tab`, `Home`, `End`, printable characters, random strings; repeat flag; Control, Meta, Alt, and Shift combinations; `onButton`; surface kinds); open events (index, total 0 to 20, Fullscreen API available or not); Presenter_Event sequences (`command`, `set-mode`, `hidden`, `fullscreen-entered`, `fullscreen-failed`, `fullscreen-left`, and `sync` with random `playbackIndex`, `playing`, `total` from 0 to 20, and `storyboardChanged`); Visibility_Event sequences at non-decreasing times with a query time after the last event; Wake_Lock event sequences with `granted` and `rejected` only after a request; Screen_Sizes from 1 to 8000 CSS px plus values below 1 and NaN; Display_Duration lists in [2000, 8000] with Navigation_Command sequences at increasing times
    - Reuse the existing duration and Aspect_Ratio generators; only this task edits `arbitraries.ts`, and every property test below imports from it
    - _Requirements: 13.1_

  - [x] 1.9 Add `settledClock` cases to `tests/previewClock.test.ts`
    - Not optional: this edits an existing test file; existing cases stay unchanged
    - `settledClock` freezes at the Settle_Time from any mode (playing mid-entrance, `replay`, frozen in the Exit_Phase); `needsFrames` is false afterwards; a later paused input for the same `sceneId` keeps the settled clock
    - _Requirements: 8.3_

  - [x] 1.10 Add the `presenting` case to `tests/UpdateToast.test.tsx`
    - Not optional: this edits an existing test file; extend the `view` helper's input type with `presenting` and check that `presenting: true` disables Reload with the note unchanged; existing cases stay unchanged; `p63-update-gate` is not edited
    - _Requirements: 10.2_

  - [x]* 1.11 Write unit tests in `tests/presenterKeys.test.ts`
    - Every row of the rule table, including Shift+Space (`next`), Shift+F5 (consumed), Ctrl+ArrowRight (nothing), `Enter` on a button (nothing), a repeated `PageDown` (no command, default prevented), and Escape on each surface kind
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.5_

  - [x]* 1.12 Write unit tests in `tests/presenterState.test.ts`
    - Each row of the transition table; the stale-button `open` with `total = 0`; a second close event after close is ignored; Auto-advance turned on at the end of the last Scene returns to `manual` on the next `sync` with `playing` false
    - _Requirements: 2.1, 2.2, 4.1, 4.5, 4.6, 4.7, 5.2, 5.5, 5.6, 5.7, 8.1, 8.2, 8.6, 10.4, 10.5_

  - [x]* 1.13 Write unit tests in `tests/presentationFit.test.ts`, `tests/controlVisibility.test.ts`, and `tests/wakeLockPolicy.test.ts`
    - Fit: 1920×1080 at each Aspect_Ratio, a portrait phone, a 4K screen, a 1×1 screen, a 0×0 screen
    - Visibility: shown on open, hidden at 2000 ms, shown again on activity and on `reveal`, kept by keyboard focus and hover, unchanged by `navigation`, pointer-modality focus does not keep it
    - Wake_Lock: request on open, no retry after rejection, re-request on visible, one re-request after a browser release, release on close, release of a grant that arrives after close
    - _Requirements: 2.4, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x]* 1.14 Write property test for the key map in `tests/properties/p92-presenter-keys.property.test.ts`
    - **Property 92: Key map model**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.5**

  - [x]* 1.15 Write property test for navigation in `tests/properties/p93-presenter-navigation.property.test.ts`
    - **Property 93: Navigation stays in range and moves only on commands in manual mode**
    - **Validates: Requirements 4.4, 4.5, 4.6, 4.7, 4.8, 5.4, 10.4**

  - [x]* 1.16 Write property test for the manual hold in `tests/properties/p94-manual-hold.property.test.ts`
    - **Property 94: Manual advance holds the Settled_Frame and never exits**
    - Compose `presenterStep`, `playbackReducer`, and `nextClock`; take Settle_Times from `tests/properties/scenePlanHelpers.ts`
    - **Validates: Requirements 4.2, 4.3, 3.7**

  - [x]* 1.17 Write property test for the fit in `tests/properties/p95-presentation-fit.property.test.ts`
    - **Property 95: Presentation fit**
    - **Validates: Requirements 2.4**

  - [x]* 1.18 Write property test for control visibility in `tests/properties/p96-control-visibility.property.test.ts`
    - **Property 96: Control visibility model**
    - **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**

  - [x]* 1.19 Write property test for the wake lock in `tests/properties/p97-wake-lock-policy.property.test.ts`
    - **Property 97: Wake lock policy**
    - **Validates: Requirements 9.1, 9.3, 9.4, 9.5**

  - [x]* 1.20 Write property test for the single close in `tests/properties/p98-single-close.property.test.ts`
    - **Property 98: Presenter mode closes once**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.6, 10.5**

  - [x]* 1.21 Write property test for the advance mode in `tests/properties/p99-advance-mode.property.test.ts`
    - **Property 99: Advance mode transitions**
    - **Validates: Requirements 4.1, 5.2, 5.5, 5.6, 5.7, 10.7**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Extend the stage plumbing
  - [x] 3.1 Add `suspend` and `resumeSettled` to `src/video/stageController.ts`
    - `suspend()` cancels the pending frame; while suspended, `paintAt` and `schedule` return early, and `setInput` and `setSize` still update the clock and the backing store; `resumeSettled()` ends the suspension, replaces the clock with `settledClock(clock, now)`, paints once, and requests no frames; `elapsed()` keeps working
    - _Requirements: 3.6, 8.3_

  - [x] 3.2 Add the suspension cases to `tests/stageController.test.ts`
    - Not optional: this edits an existing test file; existing cases stay unchanged
    - `suspend` cancels the pending frame, paints nothing on `setInput` or `setSize`, and still updates the clock; `resumeSettled` paints once at the Settle_Time and requests no further frames, also when the clock was mid-entrance while playing
    - _Requirements: 3.6, 8.3_

  - [x] 3.3 Add `suspended` and `handleRef` to `src/components/StageCanvas.tsx`
    - A layout effect declared after the input effect calls `suspend()` when `suspended` is true and `resumeSettled()` on a change from true to false; `handleRef` holds `{ elapsed: () => controller.elapsed() }` while a controller exists and `null` otherwise (also in the Fallback_View)
    - _Requirements: 3.6, 5.2, 8.3_

  - [x] 3.4 Add the `suspended` and `handleRef` cases to `tests/StageCanvas.test.tsx`
    - Not optional: this edits an existing test file; existing cases stay unchanged
    - With fake `StageDeps` from `tests/manualStage.ts`: `suspended` stops frame requests and paints; leaving it paints the Settled_Frame once; `handleRef.current.elapsed()` follows the controller and is `null` without a 2D context
    - _Requirements: 3.6, 8.3_

  - [x] 3.5 Extract `useStageSource` to `src/components/stageSource.ts`
    - Move the index clamp, `isLast`, the `detectVariant` → `layoutScene` → `buildMotionPlan` memo chain with its `try`/`catch`, and the `sceneId` format from `Player.tsx` verbatim into `useStageSource(storyboard, index, ratio, measure): StageSource`; `Player.tsx` uses it with no visible change
    - Confirm that `tests/Player.test.tsx`, `tests/StageCanvas.test.tsx`, `tests/parity.test.tsx`, and `tests/App.test.tsx` pass unchanged
    - _Requirements: 3.1, 10.4_

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Add the `src/presenter/` browser layer and hooks
  - [x] 5.1 Implement `src/presenter/deps.ts`
    - `FullscreenEnv`, `WakeLockHandle`, `WakeLockEnv`, `VisibilityEnv`, `ScreenEnv`, `KeyEventLike`, `PresenterDeps` as in the design (reuse `Timers` from `src/pwa/storage.ts`), and `defaultPresenterDeps()`: no Fullscreen API, no Wake_Lock, always visible, a fixed 1024×768 screen reported once, `keydown` on the global `document`, real timers, and `performance.now`
    - _Requirements: 12.1, 12.3_

  - [x] 5.2 Implement `src/presenter/fullscreen.ts` and `src/presenter/wakeLock.ts`
    - `FullscreenHost`, `FULLSCREEN_TIMEOUT_MS = 1500`, and `createFullscreenEnv(host, timers)`: `null` unless `fullscreenEnabled` or `webkitFullscreenEnabled` is true; `request(el)` uses `requestFullscreen({ navigationUI: 'hide' })` or `webkitRequestFullscreen()`, waits for `webkitfullscreenchange` or `webkitfullscreenerror` with the timeout when no promise is returned, and turns a synchronous throw into a rejection; `exit()` resolves when nothing is fullscreen; `onChange` subscribes to both `fullscreenchange` and `webkitfullscreenchange`
    - `createWakeLockEnv(nav)`: `null` without `navigator.wakeLock`; the handle wraps the sentinel's `release()` and its `release` event
    - _Requirements: 2.1, 2.2, 9.1, 9.2, 12.2, 12.7_

  - [x] 5.3 Add the fake deps helper `tests/manualPresenter.ts`
    - Not a test file: a fake fullscreen env with `resolve`, `reject`, and `fireChange`, a fake wake lock with `grant`, `reject`, and `browserRelease`, a visibility switch, a screen resizer, a key dispatcher, and manual timers and `now`; the component tests in task 9 use it
    - _Requirements: 13.2_

  - [x] 5.4 Implement `src/presenter/browserDeps.ts`
    - `createBrowserPresenterDeps(doc = document, win = window)` wires `createFullscreenEnv`, `createWakeLockEnv`, `visibilitychange`, a ResizeObserver-based `screen.observe` (falling back to `resize` and `orientationchange`), a capture-phase document `keydown` listener, `window.setTimeout`, and `performance.now`; subscription errors fall back to "always visible" and window-size events; no network request; imported only by `src/main.tsx`
    - _Requirements: 2.6, 12.1, 12.2, 12.5, 12.7_

  - [x]* 5.5 Write unit tests in `tests/presenterFullscreen.test.ts`
    - `createFullscreenEnv` with fake hosts: standard API, webkit-only API with a promise, webkit-only without a promise (change event resolves, error event rejects, timeout rejects), `fullscreenEnabled` false gives `null`, both change events subscribed, a throwing request rejects; `createWakeLockEnv` with and without `navigator.wakeLock`
    - _Requirements: 2.1, 2.2, 12.2, 12.7_

  - [x] 5.6 Implement `src/presenter/useWakeLock.ts`
    - `useWakeLock(deps, open)` drives `wakeLockStep` from the `open` flag, visibility changes, and the request results; a missing Wake_Lock API or a throw dispatches `rejected` at once with no message; `release` ignores errors; cleanups release a held lock
    - _Requirements: 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 12.7_

  - [x] 5.7 Implement `src/presenter/useControlVisibility.ts`
    - Stores `VisibilityState`, schedules one `deps.timers.setTimeout` at `hideDueAt - deps.now()`, and re-renders when it fires; tracks input modality (a `keydown` sets keyboard, a `pointerdown` sets pointer); returns `shown`, `dispatch`, `surfaceHandlers` (pointer move and down, touch start, focus in and out, keydown modality), and `controlsHandlers` (pointer enter and leave)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.8_

  - [x] 5.8 Implement `src/presenter/usePresenterKeys.ts`
    - Registers `deps.onKeyDown` for its mounted lifetime only, builds `KeyInput`, calls `mapPresenterKey`, calls `preventDefault()` when the decision says so, then `onReveal()` and `onCommand()`; a command sends `navigation` to the visibility state
    - _Requirements: 6.5, 6.7, 6.8, 7.6, 8.5_

  - [x] 5.9 Implement `src/presenter/usePresenter.ts`
    - `usePresenter(deps, playback)` keeps the Presenter_State in a ref plus `useState`; `send(e)` runs `presenterStep` and executes the effects in order; `open(index, total)` runs inside `flushSync` so `request-fullscreen` finds `surfaceRef.current` and calls `deps.fullscreen.request` synchronously within the click
    - Effects: `pause`; `select`; `play-from-elapsed` (`playback.play()` then `playback.tick(stageHandleRef.current?.elapsed() ?? 0)` in one handler); `request-fullscreen` (`then` sends `fullscreen-entered` or `fullscreen-failed`, and exits again when the state closed meanwhile); `exit-fullscreen` (errors ignored); `closed(i)` (`pause()`, `select(i)` when different, `closeCount += 1`)
    - While open: a `fullscreenchange` handler sends `fullscreen-entered` or `fullscreen-left`; visibility sends `hidden`; a `useEffect` on `[open, total, storyboardKey, index, playing]` sends `sync`; uses `useWakeLock(deps, open)`; every subscription is scoped to the open phase and removed on close or unmount
    - _Requirements: 1.4, 2.1, 2.2, 4.1, 4.2, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 8.1, 8.2, 8.3, 8.5, 8.6, 10.4, 10.5, 10.7, 12.7_

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Build the Presenter_Mode UI and wire the app
  - [x] 7.1 Add the icons to `src/components/icons.tsx`
    - `PresentIcon` (screen with a play mark), `ExitPresentIcon` (corners inward), and `AutoAdvanceIcon`, in the style of the existing icons and `aria-hidden`
    - _Requirements: 1.1_

  - [x] 7.2 Implement `src/components/PresenterControls.tsx`
    - Props `current`, `total`, `mode`, `shown`, `onPrevious`, `onNext`, `onAutoAdvance`, `onExit`, plus the controls handlers; "Previous scene" and "Next scene" icon buttons with `aria-disabled="true"` at the ends (never `disabled`, so focus stays on them), the position label `<span className="sb-present__position" aria-live="polite" aria-atomic="true">` with `formatPosition`, the "Auto-advance" toggle with `aria-pressed`, and "Exit presentation"
    - _Requirements: 4.7, 5.1, 7.7, 8.2, 11.6, 11.7_

  - [x] 7.3 Implement `src/components/PresentationSurface.tsx`
    - Renders `div.sb-present` with `role="dialog"`, `aria-modal="true"`, `aria-label="Presentation"`, `tabIndex={-1}`, `data-surface`, `data-controls`, and `data-motion`; a `.sb-present__stage` positioned by `fitPresentation(screen, ratio)` holding a `StageCanvas` (canvas `aria-hidden`, Scene_Text_Alternative, Fallback_View without a 2D context) fed by `useStageSource` and the shared `StageDeps`, with `handleRef={stageHandleRef}`; and `PresenterControls`
    - `screen` from `presenter.screen.observe(surfaceRef.current, size => flushSync(() => setScreen(size)))`; Motion_Mode from `usePrefersReducedMotion(stage.reducedMotion)`; `usePresenterKeys` and `useControlVisibility` wired to `onCommand`; a pointer down on the stage only sends `activity`
    - Focus: a layout effect focuses the surface on mount; `Tab` and Shift+`Tab` wrap between the first and last controls and the surface; when `shown` turns false while a control button has focus, focus moves to the surface
    - Show no App_Bar, panel, Tab_Bar, template badge, progress bar, or Notice_Area content
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 3.1, 3.3, 3.4, 3.5, 3.7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.8, 7.9, 11.2, 11.3, 11.4, 11.5, 11.6, 12.4_

  - [x] 7.4 Add the Present_Button and `suspended` to `src/components/Player.tsx`
    - New optional props `onPresent`, `presentButtonRef`, and `suspended` (forwarded to `StageCanvas`); a trailing `.sb-player__aside` group with the existing position label followed by `<button type="button" className="sb-button sb-present-button" aria-label="Present full screen" disabled={disabled || isEmpty}>` with `PresentIcon` and the text "Present"; the button renders only when `onPresent` is given
    - _Requirements: 1.1, 1.2, 1.3, 1.6, 3.6, 11.1_

  - [x] 7.5 Add the Present_Button cases to `tests/Player.test.tsx`
    - Not optional: this edits an existing test file; existing cases stay unchanged
    - With `onPresent`: visible text "Present", accessible name "Present full screen", placed after the position label, reachable with `Tab` and activated with `Enter` and Space, disabled with no Scenes and with `disabled`; without `onPresent` no button renders
    - _Requirements: 1.1, 1.2, 1.3, 11.1_

  - [x] 7.6 Pass `presenting` through `src/pwa/usePwa.ts`
    - The options gain optional `presenting?: boolean`, forwarded to `updateGate`; no other change
    - _Requirements: 10.2_

  - [x] 7.7 Wire Presenter_Mode in `src/components/App.tsx`
    - `useDebouncedValue` returns `[value, flush]`; `flush()` clears the pending timeout and sets the debounced value to the latest value; `REGENERATE_DEBOUNCE_MS` unchanged
    - New optional prop `presenter?: PresenterDeps` on `App` and `SceneBeat` (default `defaultPresenterDeps()` held in `useState`); `latestRef` updated in a layout effect with `{ index, total }`; `usePresenter(presenterDeps, { index, playing, total, storyboardKey: storyboard, pause, play, select, tick })`
    - `handlePresent`: `flushSync(() => { flushRegeneration(); pause(); })`, then `presenter.open(latestRef.current.index, latestRef.current.total)`
    - `presenting = presenter.state.phase === 'open'`: a layout effect toggles `inert` on the App_Frame and the Notice_Area; `Player` gets `onPresent`, `presentButtonRef`, and `suspended={presenting}`; `useLaunchIntent` gets `renderInProgress: locked || presenting`; `usePwa` gets `presenting`; render `PresentationSurface` after `ConfirmReplaceDialog` while presenting; a layout effect on `closeCount` focuses the Present_Button
    - Leave the editor state, Scene_Overrides, Aspect_Ratio, export settings, and Saved_Work untouched; write nothing of Presenter_Mode to storage
    - _Requirements: 1.4, 1.5, 2.8, 4.1, 4.2, 8.3, 8.4, 10.1, 10.2, 10.3, 10.6, 10.7, 12.1_

  - [x] 7.8 Pass the browser deps in `src/main.tsx`
    - Create `createBrowserPresenterDeps()` once at module load and pass `presenter={presenterDeps}` to `App`; no test imports the browser module
    - _Requirements: 12.1, 12.2_

  - [x] 7.9 Add the Presenter_Mode styles to `src/styles/app.css`
    - A "Presenter mode" block: `.sb-present` fixed at `inset: 0`, `z-index: 100`, `background: #000`, `overflow: hidden`, `outline: none`; `:fullscreen` and `:-webkit-full-screen` at 100%; `::backdrop` black; `.sb-present__stage { position: absolute }` with no border or radius
    - `.sb-present__controls` at the bottom centre with `max(16px, env(safe-area-inset-bottom))` and the left and right safe-area insets, a translucent dark bar, white text; `[data-controls="hidden"]` sets `cursor: none` and hides the controls with `opacity: 0; pointer-events: none`; a 200 ms opacity transition with `--sb-ease`, `transition: none` under `[data-motion="reduced"]`; the `:focus-visible` outline in `--sb-accent` inside the surface
    - The Player controls: `.sb-player__controls` as a `1fr auto 1fr` grid with `.sb-player__aside` right-aligned in the third column; in `data-layout="compact"` and below 520 px the aside moves to its own centred second row so the Present_Button fits at 320 px
    - _Requirements: 1.6, 2.3, 2.5, 2.7, 7.2, 7.7, 7.9, 11.7_

  - [x] 7.10 Re-run and adapt the existing layout tests
    - Not optional: run `tests/layoutCss.test.ts`, `tests/App.layout.test.tsx`, and `tests/App.test.tsx`; update only assertions that pin `.sb-player__controls` display or `.sb-player__position` placement to the new grid and aside, and change nothing else
    - _Requirements: 1.6_

- [x] 8. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`; also run `tests/layoutCss.test.ts` and `tests/sceneListCss.test.ts` to confirm the CSS changed no other layout rule. Ensure all tests pass, ask the user if questions arise.

- [x] 9. Add the component, parity, and repository tests
  - [x]* 9.1 Write App tests in `tests/App.presenter.test.tsx`
    - With fake `PresenterDeps` (`tests/manualPresenter.ts`) and fake `StageDeps` (`tests/manualStage.ts`)
    - Present_Button text, name, and position; disabled with no Scenes and during a Render_Job; shown in wide, medium, and compact layouts; typing then clicking Present within 300 ms presents the new text; `request` called before the click handler returned
    - Fullscreen path (`request` with the surface, `fireChange` enters); overlay with `fullscreen: null` and with a rejected request; `inert` on `.sb-app` and the Notice_Area; the dialog role, `aria-modal`, name, and focus
    - `PageDown` and `PageUp` move the Scene with `preventDefault`; a repeated `PageDown` does nothing; `F5` is prevented; after close `ArrowRight` is not prevented and does nothing presenter-related
    - Exit through "Exit presentation" (one `exit`, one close), Escape on the overlay, and `fireChange` with no element; a second exit event after close does nothing; after exit playback is paused at the presented index, the Player's position label shows it, its controller's `elapsed()` equals the Settle_Time, focus is on the Present_Button, and `inert` is removed
    - Wake_Lock requested on open, rejection shows no notice, re-requested on hidden then visible, at most one re-request after a browser release, released on close
    - Auto-advance: `aria-pressed`, timers advance the Scenes with Exit_Phases, turning it off pauses, a hidden page turns it off, the end of the last Scene returns to manual
    - A pending launch queue intent is applied only after close; Reload is disabled while open; an open scene editor keeps its draft; the fake storage holds byte-identical Saved_Work before and after a presentation; a second presentation starts in manual
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.8, 4.1, 4.2, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 6.1, 6.3, 6.5, 6.6, 6.7, 6.8, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 10.3, 10.5, 10.6, 10.7, 11.1, 11.2, 13.2_

  - [x]* 9.2 Write component tests in `tests/PresentationSurface.test.tsx`
    - Letterbox and stage rect from a fake screen size; refit and synchronous repaint on a resize; controls hidden after 2000 ms on the manual timers, shown on pointer move and on `Tab`, kept by keyboard focus and hover, kept hidden on `PageDown`; a click on the stage shows them without changing the Scene; `data-controls="hidden"`; `Tab` wrap; focus moves to the surface when controls hide with a pointer-focused button
    - Canvas `aria-hidden`; Scene_Text_Alternative with Template_Name and full text outside the live region; position label `aria-live="polite"`; button names; `aria-disabled` Previous and Next at the ends; Fallback_View without a 2D context; reduced motion sets `data-motion="reduced"` and the stage Motion_Mode; backing store `css × dpr` capped at 2 with dpr 3
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 3.3, 3.4, 3.5, 4.7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [x]* 9.3 Write the manual-hold test in `tests/presenterManualHold.test.tsx`
    - Manual_Advance with a fake frame clock and fake timers; time advanced past the Display_Duration: the index is unchanged, the Presentation_Stage controller's `elapsed()` equals the Settle_Time, no frame is pending, and the frames recorded after the Settle_Time contain no element with opacity below 1; while presenting, the Player's Preview_Canvas requests no frames
    - _Requirements: 3.6, 3.7, 4.3, 4.4, 13.4_

  - [x]* 9.4 Write the parity test in `tests/presenterParity.test.tsx`
    - The Player stage and the Presentation_Stage, each with its own recording context from `tests/recordingContext.ts`, paint the same Scene at 0 ms, `settle / 2`, and `settle` in two Aspect_Ratios; the recordings are equal after `withoutScale`
    - _Requirements: 3.1, 3.2, 13.3_

  - [x]* 9.5 Write CSS tests in `tests/presenterCss.test.ts`
    - Using `tests/cssRules.ts`: `.sb-present` black background and `::backdrop`; `cursor: none` and `opacity: 0; pointer-events: none` when hidden; the 200 ms opacity transition and `transition: none` under `data-motion="reduced"`; safe-area padding on the controls; the focus ring colour at 3:1 or more against `#000` with `contrastRatio`; the Present_Button aside on its own centred row in the compact layout and below 520 px
    - _Requirements: 1.6, 2.3, 2.5, 2.7, 7.2, 7.7, 7.9, 11.7_

  - [x]* 9.6 Write the smoke test in `tests/presenterRepo.test.ts`
    - The five core modules import nothing from `react`, `react-dom`, or `src/presenter/` and reference no `document`, `window`, or `navigator`; only `src/main.tsx` imports `src/presenter/browserDeps`; `src/presenter/` contains no `fetch`, `XMLHttpRequest`, or `WebSocket`; `package.json` `dependencies` holds only `react` and `react-dom`
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6_

- [x] 10. Update the steering files and the README
  - [x] 10.1 Update `.kiro/steering/tech.md`
    - Add `presenterKeys`, `presenterState`, `presentationFit`, `controlVisibility`, and `wakeLockPolicy` to the pure core list; add a `src/presenter/` rule (`PresenterDeps` through `App`'s optional `presenter` prop, `defaultPresenterDeps()` with no Fullscreen API and no Wake_Lock, `src/presenter/browserDeps.ts` imported only by `main.tsx`) and the matching testing note (fake `PresenterDeps` from `tests/manualPresenter.ts`); P92 to P99 as `scenebeat-presenter-mode` and the next free number P100; keep the front matter
    - _Requirements: 14.2_

  - [x] 10.2 Update `.kiro/steering/structure.md`
    - Add the spec folder `scenebeat-presenter-mode/` (Properties 92 to 99), the new `src/core/` modules, `settledClock` on the `previewClock.ts` line, `suspend`/`resumeSettled` on `stageController.ts`, the `src/presenter/` folder and files, `stageSource.ts`, `PresentationSurface`, and `PresenterControls` in `src/components/`, `tests/manualPresenter.ts`, the new tests and generators, `p01 to p99`, and the next free property number P100 (also in "Where new code goes", with a line for Presenter_Mode code in `src/presenter/`); keep the front matter
    - _Requirements: 14.2_

  - [x] 10.3 Update `.kiro/steering/product.md`
    - A Presenter_Mode item (Present button, full-screen surface on black with an overlay fallback, manual and auto advance, keys and clickers, auto-hiding controls, Wake_Lock); `.kiro/specs/scenebeat-presenter-mode/` in the specs in scope with its exclusions from criterion 14.3; the scene-visuals playback-controls exclusion and the app-layout new-controls exclusion narrowed to allow the Present_Button and the Presentation_Surface; keep the front matter
    - _Requirements: 14.1, 14.2, 14.3_

  - [x] 10.4 Update `README.md`
    - A "Presenting" section (Present button, keys and clickers, Auto-advance, Escape and "Exit presentation", the overlay on iPhone, the Wake_Lock) and the manual checklist from the design (items 1 to 9: Chrome, Edge, and Safari on macOS with a second display, a Presentation_Clicker, Safari on iPhone, an iPad, reduced motion, the Wake_Lock with an idle laptop, a 4K display at device pixel ratio 1 and 2, Auto-advance, and VoiceOver); keep the content `tests/repo.test.ts` checks
    - _Requirements: 13.5_

- [x] 11. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed; confirm `dependencies` in `package.json` still holds only `react` and `react-dom`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 12.5, 12.6_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. Tasks 1.9, 1.10, 3.2, 3.4, 7.5, and 7.10 edit existing test files and are not optional. Task 5.3 adds the shared fake deps helper and is not optional, so the optional component tests in task 9 can be added later without editing it.
- Requirement 13 (criteria 13.1 to 13.4) is met only when the optional property and component test tasks (1.14 to 1.21 and 9.1 to 9.6) are done.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-presenter-mode, Property N: <title>` and `// **Validates: Requirements X.Y**`. After this spec the next free property number is P100.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.8, so the property test tasks never edit the same file.
- The Presenter_Controls position label uses `.sb-present__position`, not `.sb-player__position`, so the existing `tests/App.test.tsx` and `tests/Player.test.tsx` queries keep finding the Player's label.
- The only source file edited by more than one task is `src/components/Player.tsx` (3.5 and 7.4, in different waves). `src/components/App.tsx` (7.7), `src/components/StageCanvas.tsx` (3.3), and `src/styles/app.css` (7.9) are each edited by one task.
- Real fullscreen transitions, the browser's Escape handling, transient user activation, the Wake_Lock under an OS screen timeout, ResizeObserver timing, real clicker key codes, canvas sharpness on a 4K display, and screen reader announcements cannot be verified in jsdom; they are covered by the manual checklist in the README (task 10.4).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3", "1.4", "1.5", "1.6", "1.7"] },
    { "id": 1, "tasks": ["1.2", "1.9", "1.10", "1.11", "1.13"] },
    { "id": 2, "tasks": ["1.8", "1.12"] },
    { "id": 3, "tasks": ["1.14", "1.15", "1.16", "1.17", "1.18", "1.19", "1.20", "1.21"] },
    { "id": 4, "tasks": ["2"] },
    { "id": 5, "tasks": ["3.1", "3.5"] },
    { "id": 6, "tasks": ["3.2", "3.3"] },
    { "id": 7, "tasks": ["3.4"] },
    { "id": 8, "tasks": ["4"] },
    { "id": 9, "tasks": ["5.1"] },
    { "id": 10, "tasks": ["5.2", "5.3", "5.6", "5.7", "5.8"] },
    { "id": 11, "tasks": ["5.4", "5.5", "5.9"] },
    { "id": 12, "tasks": ["6"] },
    { "id": 13, "tasks": ["7.1", "7.6", "7.9"] },
    { "id": 14, "tasks": ["7.2", "7.4"] },
    { "id": 15, "tasks": ["7.3", "7.5"] },
    { "id": 16, "tasks": ["7.7"] },
    { "id": 17, "tasks": ["7.8", "7.10"] },
    { "id": 18, "tasks": ["8"] },
    { "id": 19, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "9.6"] },
    { "id": 20, "tasks": ["10.1", "10.2", "10.3", "10.4"] },
    { "id": 21, "tasks": ["11"] }
  ]
}
```
