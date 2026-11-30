# Design Document: scenebeat-presenter-mode

## Overview

Presenter_Mode shows the current Storyboard full screen on black, one Scene at a time, driven by a keyboard or a Presentation_Clicker. It adds a Present_Button to the Player, a Presentation_Surface component, five pure modules in `src/core/`, and a new browser layer `src/presenter/` injected through `Presenter_Deps` (new optional `presenter` prop on `App`).

The Presentation_Stage is a second `StageCanvas` with its own `createStageController`, painting with the same Scene_Painter, Canvas_Layout, and Scene_Motion as the Player and the video. Manual_Advance needs no new clock rule: a paused scene change already plays the entrance once and holds the Settled_Frame (`previewClock` mode `replay`). Auto_Advance is the existing `usePlayback` timer.

It builds on `scenebeat-mvp`, `scenebeat-edit-export`, `scenebeat-pwa`, `scenebeat-app-layout`, `scenebeat-scene-list`, and `scenebeat-scene-visuals`. The storyboard JSON, Saved_Work, subtitles, video export, the Scene_Painter, Scene_Motion, the existing Preview_Clock rules, the layout breakpoints, the manifest, and the service worker do not change.

### Starting point (from reading the code)

- `App.tsx` owns the text, the 300 ms Regeneration_Delay (`useDebouncedValue(text, REGENERATE_DEBOUNCE_MS)`, a local hook with a `setTimeout` per change and no way to flush), the edited Storyboard, and `usePlayback(durations, resetKey)`. It passes `index`, `playing`, `remainingMs`, and `stage` to `Player`.
- `Player.tsx` builds `variant → layout → plan` with `useMemo`, a `sceneId` of `` `${current}|${template}|${durationMs}|${createdAt}|${text}` ``, fits the Stage_Frame with `fitStage`, and renders `StageCanvas`, the template badge, the progress list, and the controls. The position label is `position: absolute; right: 0` (static below 520 px).
- `StageCanvas.tsx` creates one controller per `(canvasMode, deps)` in a layout effect and forwards size, Motion_Mode, and `setInput(source, sceneId, playback)`. Without a 2D context it renders `SceneView` scaled by `size.width / layout.width`.
- `stageController.ts` owns a `ClockState`, paints on `setInput`, `setSize`, and `setCanvas`, and requests frames only while `needsFrames`. It has no way to stop painting short of `dispose()`.
- `previewClock.ts`: a new `sceneId` while paused gives mode `replay` (`elapsed = min(settle, now - anchorAt)`, no frames after the Settle_Time); paused → playing anchors at `duration - remainingMs`; playing → paused freezes at `min(elapsed, exitStart ?? duration)`; anything else leaves the clock unchanged.
- `playbackReducer.ts`: `select` and `next`/`prev` keep `playing` and reset `remainingMs` to the full duration; `tick` while playing subtracts and advances, and stops on the last Scene with `remainingMs: 0`; `retime` pauses and keeps the index; `reset` goes to Scene 0, paused. `usePlayback` runs one `setTimeout` per state and resets during render when `resetKey` changes.
- `updateGate.ts` has `renderInProgress` and `editing` inputs. `useLaunchIntent` defers while `renderInProgress` is true.
- `AppPanel` sets `inert` with `toggleAttribute` in a layout effect (`@types/react` 18 has no `inert` prop). `App` renders `.sb-app`, `NoticeArea`, and `ConfirmReplaceDialog` as siblings.

### Decisions

| Decision | Choice | Reason |
|---|---|---|
| Browser layer folder | New `src/presenter/` with `deps.ts`, `browserDeps.ts`, and the hooks | `structure.md` gives each browser layer its own folder (`src/pwa/` for PWA features, `src/layout/` for the app frame, `src/video/` for canvas). Presenter_Mode is neither a PWA feature nor app-frame layout (the app-layout exclusions forbid new controls there), so a fourth folder with the same `deps.ts` / `browserDeps.ts` pattern keeps each folder single-purpose. |
| Source of truth for the Scene index | `usePlayback` stays the only playback state. `presenterStep` is a pure reducer that returns the next Presenter_State plus a list of effects (`select`, `pause`, `play-from-elapsed`, `request-fullscreen`, `exit-fullscreen`, `closed`) that `usePresenter` applies to `usePlayback` and the deps | Commands are decided in pure code (P93), the timer stays in `usePlayback` (steering rule), and the Player and the Presentation_Stage read one `index` / `playing` / `remainingMs`. A `sync` event keeps the two consistent after Auto_Advance ticks and Storyboard rebuilds. |
| Manual hold | Manual_Advance keeps playback paused; a `next` command is `select(i + 1)` while paused, which gives a new `sceneId` and the existing `replay` clock: entrance from 0 ms, then the Settled_Frame, no Exit_Phase, no frames after the Settle_Time | Reuses scene-visuals criterion 18.3 unchanged (P94). |
| Auto-advance from the held frame | `play-from-elapsed` dispatches `play` and then `tick(elapsed)` in one handler, where `elapsed` comes from the Presentation_Stage controller | `nextClock` anchors paused → playing at `duration - remainingMs = elapsed`, so the picture continues without a jump (criterion 5.2). No reducer change. |
| One painting controller | `StageController` gains `suspend()` and `resumeSettled()`. The Player passes `suspended` to its `StageCanvas` while Presenter_Mode is open | Keeps the Player mounted (sizes, editor state, scroll positions survive) and requests no Preview_Canvas frames (criterion 3.6). On close the Player paints the current Scene's Settled_Frame at once (criterion 8.3). |
| Settled frame on close | New pure `settledClock(clock, now)` in `previewClock.ts`: frozen at `settleMs` | An addition, not a change of the existing rules (P91 still holds). Gives the exact Settled_Frame even when Auto_Advance was mid-entrance at exit. |
| Shared stage source | `useStageSource(storyboard, index, ratio, measure)` in `src/components/stageSource.ts`, used by `Player` and `PresentationSurface` | One code path for variant, layout, plan, and `sceneId`, so both stages paint equal frames for equal inputs (criterion 3.1) and a rebuild changes `sceneId` in both (criterion 10.4). |
| Fullscreen within the user activation | The click handler calls `flushSync` twice (flush the Regeneration_Delay and pause; then open), so the surface element exists, and calls `requestFullscreen` synchronously before returning | Safari and Firefox accept fullscreen only within the transient activation; a request from a later effect can be rejected (criterion 1.4). |
| Key listener | `Presenter_Deps.onKeyDown` (document, capture phase), registered by `PresentationSurface` while it is mounted | Clicker keys arrive even when focus fell to `body` after a fullscreen change; listener lifetime equals the open period (criterion 8.5). |
| Pointer activity | React `onPointerMove`, `onPointerDown`, `onTouchStart` on the surface element | The surface is a React element, so no global API is touched; tests use `fireEvent`. |
| Screen_Size | `Presenter_Deps.screen.observe(surface, cb)` (ResizeObserver on the surface in the browser), applied with `flushSync` | ResizeObserver callbacks run after layout and before paint, so the refit and repaint land in the same frame (criterion 2.6). The surface is `inset: 0` in both kinds, so its size is the screen (fullscreen) or the viewport (overlay). |
| Keyboard focus vs pointer focus | Control_Visibility counts focus inside the Presenter_Controls only when the last input was a key (`Tab`, arrows, Enter) | Criteria 7.4 and 11.4 are both satisfiable: keyboard focus keeps the controls shown; a button focused by a mouse click lets them hide, and focus then moves to the surface. |
| Hidden controls | `opacity: 0`, `pointer-events: none`, `cursor: none` on the surface; buttons stay in the tab order and `Tab` reveals them; Previous and Next use `aria-disabled` at the ends instead of `disabled` | Focus never drops to `body` when a button becomes unavailable, and the position label stays in the accessibility tree (criterion 7.7). |
| Update gate | Optional `presenting?: boolean` input; Reload is disabled while it is true; no new note | Existing callers and P63 stay valid (criterion 10.2). The toast is under the surface anyway. |
| Launch intents | `useLaunchIntent(..., { renderInProgress: locked \|\| presenting })` | The hook's deferral is exactly "wait, latest wins, run when the flag clears" (criterion 10.1); no change to the hook. |

## Architecture

```mermaid
flowchart TB
  subgraph core["src/core (pure)"]
    KEYS["presenterKeys.ts<br/>mapPresenterKey"]
    PST["presenterState.ts<br/>presenterStep → state + effects"]
    FIT["presentationFit.ts<br/>fitPresentation"]
    VIS["controlVisibility.ts<br/>visibilityStep · controlsShown · hideDueAt"]
    WLP["wakeLockPolicy.ts<br/>wakeLockStep → state + effects"]
    CLK["previewClock.ts<br/>+ settledClock"]
    UG["updateGate.ts<br/>+ presenting"]
  end
  subgraph presenter["src/presenter (browser APIs injected)"]
    DEPS["deps.ts<br/>PresenterDeps · defaultPresenterDeps"]
    FS["fullscreen.ts<br/>createFullscreenEnv (standard + webkit)"]
    WL["wakeLock.ts<br/>createWakeLockEnv"]
    BD["browserDeps.ts<br/>createBrowserPresenterDeps (main.tsx only)"]
    UP["usePresenter.ts"]
    UW["useWakeLock.ts"]
    UV["useControlVisibility.ts"]
    UK["usePresenterKeys.ts"]
  end
  subgraph video["src/video"]
    CTL["stageController.ts<br/>+ suspend · resumeSettled"]
    PNT["scenePainter.ts (unchanged)"]
  end
  subgraph ui["src/components"]
    APP["App.tsx"]
    PL["Player.tsx<br/>+ Present_Button · suspended"]
    SRC["stageSource.ts<br/>useStageSource"]
    SC["StageCanvas.tsx<br/>+ suspended · handleRef"]
    PS["PresentationSurface.tsx"]
    PC["PresenterControls.tsx"]
  end
  PB["usePlayback / playbackReducer (unchanged)"]
  APP --> UP
  UP --> PST
  UP --> UW --> WLP
  UP --> DEPS
  FS --> BD
  WL --> BD
  APP --> PL --> SRC
  APP --> PS --> SRC
  PS --> UV --> VIS
  PS --> UK --> KEYS
  PS --> FIT
  PS --> PC
  PL --> SC
  PS --> SC
  SC --> CTL --> PNT
  CTL --> CLK
  UP --> PB
  APP --> UG
```

### Module boundaries (steering rules)

- `src/core/presenterKeys.ts`, `presenterState.ts`, `presentationFit.ts`, `controlVisibility.ts`, `wakeLockPolicy.ts`: pure, deterministic, no DOM, React, timers, or clock. Times arrive as numbers.
- `src/presenter/` is the only place that touches the Fullscreen API, `navigator.wakeLock`, `document.visibilityState`, the document `keydown` listener, timers, and ResizeObserver for Presenter_Mode. Everything arrives through `PresenterDeps`. Only `src/main.tsx` imports `src/presenter/browserDeps.ts`.
- The Presentation_Stage gets its 2D context, frame clock, dpr, reduced-motion source, and grain tile from the existing `StageDeps` (`App`'s `stage` prop), the same object the Player uses (criterion 12.4).
- Components hold UI state only. `PresentationSurface` renders; `usePresenter` owns the Presenter_State and executes effects.

### Open, navigate, and close

```mermaid
sequenceDiagram
  participant U as User / clicker
  participant APP as App (click handler)
  participant UP as usePresenter
  participant PST as presenterStep (pure)
  participant PB as usePlayback
  participant FS as PresenterDeps.fullscreen
  participant PS as PresentationSurface
  participant CT as Presentation stage controller
  U->>APP: click "Present"
  APP->>APP: flushSync(flushRegeneration(); pause())
  APP->>UP: open(latest.index, latest.total)
  UP->>PST: {open, index, total, fullscreen: FS != null}
  PST-->>UP: state open/pending, effects [pause, request-fullscreen]
  UP->>UP: flushSync(setState) (surface now in DOM, App_Frame inert)
  UP->>FS: request(surfaceEl) (same user activation)
  FS-->>UP: resolve → fullscreen-entered / reject → fullscreen-failed (overlay)
  PS->>CT: new controller, setInput(paused) → replay from 0 ms
  U->>PS: PageDown (document keydown)
  PS->>PST: mapPresenterKey → command next
  PST-->>UP: index+1, effects [select(index+1)]
  UP->>PB: select(i+1) (paused)
  PB-->>CT: new sceneId, paused → replay entrance, hold Settled_Frame
  U->>PS: "Exit presentation"
  PST-->>UP: closed state, effects [exit-fullscreen, closed(i)]
  UP->>FS: exit()
  UP->>PB: pause(); select(i) when different
  Note over UP: fullscreenchange → fullscreen-left → ignored (already closed)
  APP->>APP: remove inert, Player resumeSettled(), focus Present_Button
```

### How manual and auto map onto `usePlayback`

| Presenter action | Effects applied by `usePresenter` | `usePlayback` state | Presentation clock (unchanged rules) |
|---|---|---|---|
| Open | `pause` | paused, index kept | new controller: `replay` from 0 (criterion 4.2) |
| Manual `next` / `previous` / `first` / `last` | `select(i)` when the index changes | paused, `remainingMs = D(i)` | new `sceneId` while paused → `replay`, holds the Settled_Frame (4.3) |
| Command at an end | none | unchanged | unchanged `sceneId` → frame kept, no replay (4.7) |
| Auto-advance on | `play-from-elapsed`: `play()` then `dispatch({ type: 'tick', elapsedMs: e })`, `e = stageHandle.elapsed()` (0 in the Fallback_View) | playing, `remainingMs = D - e` | paused → playing anchored at `e` (5.2) |
| Auto tick to the next Scene | none (`sync` adopts `playbackIndex`) | playing, next index | new `sceneId` while playing → `playing` from 0 with Exit_Phase on non-last Scenes (5.3) |
| Auto `next` / `previous` | `select(i)` | still playing, full duration | `playing` from 0 (5.4) |
| Auto reaches the end | none (`sync` with `playing: false` sets `manual`) | paused, last index, `remainingMs = 0` | frozen at `duration` (last Scene has no exit) (5.5) |
| Auto-advance off, or page hidden | `pause` | paused (`usePlayback.pause` ticks the elapsed time first) | frozen at `min(elapsed, exitStart)` (5.6, 5.7) |
| Storyboard rebuilt or retimed | `select(clamped index)` | `reset`/`retime` paused it; then the index is restored | new `createdAt` in `sceneId` → `replay` from 0 (10.4) |
| Storyboard empty | `exit-fullscreen` (if fullscreen), `closed` | — | surface unmounts (10.5) |
| Close | `exit-fullscreen` (fullscreen only), then `closed(i)`: `pause()`, `select(i)` if different | paused at `i` | Player: `resumeSettled()` → Settled_Frame (8.3) |

## Components and Interfaces

### `src/core/presenterKeys.ts` (new): Key_Map

```ts
export type NavigationCommand = 'next' | 'previous' | 'first' | 'last' | 'exit';
export type SurfaceKind = 'pending' | 'fullscreen' | 'overlay';

export interface KeyInput {
  key: string;            // KeyboardEvent.key
  repeat: boolean;
  ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean;
  /** Focus is on a Presenter_Controls button. */
  onButton: boolean;
  surface: SurfaceKind;
}

export interface KeyDecision {
  command: NavigationCommand | null;
  /** Call preventDefault() on the event. */
  preventDefault: boolean;
  /** Show the Presenter_Controls and restart the Controls_Hide_Delay (Tab, Shift+Tab). */
  reveal: boolean;
}

export const NEXT_KEYS: readonly string[];     // ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']
export const PREVIOUS_KEYS: readonly string[]; // ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']
export function mapPresenterKey(k: KeyInput): KeyDecision;
```

Rules, first match wins:

| # | Condition | Decision | Criteria |
|---|---|---|---|
| 1 | `ctrlKey`, `metaKey`, or `altKey` | `{ null, false, false }` | 6.2 |
| 2 | `key === 'F5'` (Shift allowed, repeat allowed) | `{ null, true, false }` | 6.7 |
| 3 | `key === 'Tab'` | `{ null, false, true }` (the browser moves focus; the surface wraps it, see `PresentationSurface`) | 7.5 |
| 4 | `key === 'Escape'` | `surface !== 'fullscreen'` → `{ exit, true, false }`; `fullscreen` → `{ null, false, false }` | 6.6 |
| 5 | `onButton` and `key` is `Enter` or `' '` | `{ null, false, false }` (the button activates) | 6.4 |
| 6 | `key` in the table and `repeat` | `{ null, true, false }` (no command; default blocked so a held Space cannot scroll or re-press) | 6.3 |
| 7 | `key` in `NEXT_KEYS` / `PREVIOUS_KEYS`, `Home`, `End` | `{ next \| previous \| first \| last, true, false }` | 6.1, 6.5 |
| 8 | anything else | `{ null, false, false }` | 6.1 |

`pending` (fullscreen request in flight) treats Escape like the overlay: the request may still be rejected, and an `exit` that races a successful entry is handled by the close-once rule (P98).

### `src/core/presenterState.ts` (new): Presenter_State

```ts
import type { NavigationCommand, SurfaceKind } from './presenterKeys';
export type AdvanceMode = 'manual' | 'auto';

export type PresenterState =
  | { phase: 'closed' }
  | { phase: 'open'; surface: SurfaceKind; mode: AdvanceMode; index: number; total: number };

export type PresenterEvent =
  | { type: 'open'; index: number; total: number; fullscreenAvailable: boolean }
  | { type: 'fullscreen-entered' }
  | { type: 'fullscreen-failed' }
  | { type: 'fullscreen-left' }
  | { type: 'command'; command: NavigationCommand }   // keys, Presenter_Controls, "Exit presentation"
  | { type: 'set-mode'; mode: AdvanceMode }           // Auto-advance toggle
  | { type: 'hidden' }                                // page became hidden
  | { type: 'sync'; total: number; storyboardChanged: boolean; playbackIndex: number; playing: boolean };

export type PresenterEffect =
  | { type: 'pause' }
  | { type: 'select'; index: number }
  | { type: 'play-from-elapsed' }
  | { type: 'request-fullscreen' }
  | { type: 'exit-fullscreen' }
  | { type: 'closed'; index: number };

export interface PresenterStep { state: PresenterState; effects: readonly PresenterEffect[] }
export const CLOSED: PresenterState;
export function presenterStep(s: PresenterState, e: PresenterEvent): PresenterStep;
```

Transition table (any event not listed returns `s` unchanged with no effects; every event while `closed` except `open` is ignored, which is the close-once rule):

| State | Event | Next state | Effects |
|---|---|---|---|
| closed | `open`, `total ≥ 1` | open, surface `pending` if `fullscreenAvailable` else `overlay`, mode `manual`, index `clamp(index, 0, total-1)` | `pause`, then `request-fullscreen` when available |
| closed | `open`, `total = 0` | closed | none (criterion 1.2 when the flush emptied the Storyboard) |
| open, `pending` | `fullscreen-entered` / `fullscreen-failed` | surface `fullscreen` / `overlay` | none |
| open, `overlay` | `fullscreen-entered` (a late entry after a timeout) | surface `fullscreen` | none |
| open, `fullscreen` | `fullscreen-left` | closed | `closed(index)` |
| open | `command` `next` / `previous` / `first` / `last` | index `min(i+1, total-1)` / `max(i-1, 0)` / `0` / `total-1`, mode kept | `select(index)` only when the index changed |
| open | `command exit` | closed | `exit-fullscreen` when surface is `fullscreen` or `pending`, then `closed(index)` |
| open, `manual` | `set-mode auto` | mode `auto` | `play-from-elapsed` |
| open, `auto` | `set-mode manual` or `hidden` | mode `manual` | `pause` |
| open | `sync`, `total = 0` | closed | as `command exit` |
| open | `sync`, `storyboardChanged` | index `min(index, total-1)`, total updated, mode `manual` (reset and retime paused playback) | `select(index)` when it differs from `playbackIndex` |
| open, `auto` | `sync`, `playing` false | mode `manual` (end of Auto_Advance, criterion 5.5) | none |
| open, `auto` | `sync`, `playing`, `playbackIndex ≠ index` | index `playbackIndex` (Auto_Advance tick) | none |
| open, `manual` | `sync`, `playbackIndex ≠ index` | unchanged (ticks never move the index in manual) | `select(index)` |
| open, `manual` | `sync`, `playing` | unchanged | `pause` |

### `src/core/presentationFit.ts` (new): Presentation_Fit

```ts
export interface ScreenSize { width: number; height: number }
export interface PresentationRect { x: number; y: number; width: number; height: number } // CSS px, not rounded
/** Largest box of the ratio's proportion inside the screen, centred; values below 1 (and NaN) count as 1. */
export function fitPresentation(screen: ScreenSize, ratio: AspectRatioId): PresentationRect;
```

`width = min(W, H × r)`, `height = min(width / r, H)`, `x = (W - width) / 2`, `y = (H - height) / 2`. Unlike `fitStage` there is no Min_Stage_Height and no `raised` flag (criterion 2.4).

### `src/core/controlVisibility.ts` (new): Control_Visibility

```ts
export const CONTROLS_HIDE_DELAY_MS = 2000;
export interface VisibilityState { lastActivityAt: number; keyboardFocusInside: boolean; hoverInside: boolean }
export type VisibilityEvent =
  | { type: 'open'; at: number }
  | { type: 'activity'; at: number }                  // Pointer_Activity on the surface (incl. click on the stage)
  | { type: 'reveal'; at: number }                    // Tab / Shift+Tab
  | { type: 'focus'; inside: boolean; keyboard: boolean }
  | { type: 'hover'; inside: boolean }
  | { type: 'navigation' };                           // keyboard Navigation_Command: no change (7.6)
export function initialVisibility(at: number): VisibilityState;
export function visibilityStep(s: VisibilityState, e: VisibilityEvent): VisibilityState;
export function controlsShown(s: VisibilityState, now: number): boolean;
  // keyboardFocusInside || hoverInside || now - lastActivityAt < CONTROLS_HIDE_DELAY_MS
export function hideDueAt(s: VisibilityState): number | null;
  // null while kept shown by focus or hover, else lastActivityAt + CONTROLS_HIDE_DELAY_MS
```

`focus` sets `keyboardFocusInside = inside && keyboard`. A `focus` event with `inside: false`, or with `keyboard: false`, does not restart the delay.

### `src/core/wakeLockPolicy.ts` (new): Wake_Lock_Policy

```ts
export const MAX_REQUESTS_PER_VISIBLE_PERIOD = 2;
export interface WakeLockState { open: boolean; visible: boolean; held: boolean; pending: boolean; requests: number }
export type WakeLockEvent =
  | { type: 'open' } | { type: 'close' }
  | { type: 'visible' } | { type: 'hidden' }
  | { type: 'granted' } | { type: 'rejected' } | { type: 'released' }; // released: by the browser
export type WakeLockEffect = 'request' | 'release';
export function initialWakeLock(visible: boolean): WakeLockState;
export function wakeLockStep(s: WakeLockState, e: WakeLockEvent): { state: WakeLockState; effects: readonly WakeLockEffect[] };
```

Rules. `canRequest = open && visible && !held && !pending && requests < 2`.

- `open`: `open = true`, `requests = 0`; request if `canRequest` (9.1).
- `visible`: `visible = true`, `requests = 0`; request if `canRequest` (9.3). `hidden`: `visible = false` (the browser drops the lock itself and fires `released`).
- `granted`: `pending = false`; if `open`, `held = true`; else effect `release` (a grant that arrives after close is released at once, 9.5).
- `rejected`: `pending = false` (9.2, no retry).
- `released` of a held lock: clear held, request if canRequest (9.4: the second request of the visible period is the last); a `released` with no lock held is ignored (9.2).
- `close`: `open = false`; effect `release` when `held`; `held = false`.
- Every `request` effect sets `pending = true` and `requests += 1`.

### `src/core/previewClock.ts` (addition)

```ts
/** The clock frozen at the Settle_Time, for the Player after Presenter_Mode closes (criterion 8.3). */
export function settledClock(c: ClockState, nowMs: number): ClockState;
  // { ...c, mode: 'frozen', playing: false, anchorMs: c.settleMs, anchorAt: nowMs }
```

`nextClock`, `elapsedAt`, and `needsFrames` are unchanged; a later paused input for the same `sceneId` leaves the settled clock as it is.

### `src/core/updateGate.ts` (changed)

`UpdateInputs` gains `presenting?: boolean` (default `false`). `reloadEnabled = visible && !renderInProgress && !editing && !presenting`. `visible` and `note` are unchanged.

### `src/presenter/deps.ts` (new): Presenter_Deps

```ts
import type { Timers } from '../pwa/storage';

export interface FullscreenEnv {
  /** requestFullscreen or webkitRequestFullscreen; rejects when refused. */
  request(el: HTMLElement): Promise<void>;
  /** exitFullscreen or webkitExitFullscreen; resolves at once when nothing is fullscreen. */
  exit(): Promise<void>;
  /** fullscreenElement ?? webkitFullscreenElement ?? null */
  element(): Element | null;
  /** fullscreenchange and webkitfullscreenchange; returns the unsubscribe function. */
  onChange(cb: () => void): () => void;
}
export interface WakeLockHandle { release(): Promise<void>; onRelease(cb: () => void): () => void }
export interface WakeLockEnv { request(): Promise<WakeLockHandle> }
export interface VisibilityEnv { visible(): boolean; onChange(cb: (visible: boolean) => void): () => void }
export interface ScreenEnv {
  /** Calls cb with the surface's CSS size now and on every change; returns the unsubscribe function. */
  observe(surface: HTMLElement, cb: (size: ScreenSize) => void): () => void;
}
export interface KeyEventLike {
  key: string; repeat: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean;
  target: EventTarget | null; preventDefault(): void;
}
export interface PresenterDeps {
  fullscreen: FullscreenEnv | null;   // null: Overlay_Surface
  wakeLock: WakeLockEnv | null;       // null: no Wake_Lock
  visibility: VisibilityEnv;
  screen: ScreenEnv;
  onKeyDown(cb: (e: KeyEventLike) => void): () => void;
  timers: Timers;
  now(): number;
}
/** No Fullscreen API, no Wake_Lock, always visible, a fixed 1024x768 screen, document keydown, real timers. */
export function defaultPresenterDeps(): PresenterDeps;
```

The default listens to `keydown` on the global `document` (jsdom provides it, and React already depends on it), so App tests drive keys with `fireEvent.keyDown`. Its `screen.observe` calls `cb({ width: 1024, height: 768 })` once and never again, matching `defaultLayoutDeps()`.

### `src/presenter/fullscreen.ts` and `wakeLock.ts` (new)

```ts
export interface FullscreenHost {        // the subset of Document used, standard and webkit names
  fullscreenEnabled?: boolean; webkitFullscreenEnabled?: boolean;
  fullscreenElement?: Element | null; webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>; webkitExitFullscreen?: () => void;
  addEventListener(type: string, cb: () => void): void;
  removeEventListener(type: string, cb: () => void): void;
}
export const FULLSCREEN_TIMEOUT_MS = 1500;
export function createFullscreenEnv(host: FullscreenHost, timers: Timers): FullscreenEnv | null;
export function createWakeLockEnv(nav: { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } }): WakeLockEnv | null;
```

- `createFullscreenEnv` returns `null` unless `fullscreenEnabled === true` or `webkitFullscreenEnabled === true` (false on iPhone Safari, so it gets the Overlay_Surface).
- `request(el)` calls `el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.()`. A returned promise is used as is. Older WebKit returns `undefined`; then the env waits for the next `webkitfullscreenchange` with `element() === el` (resolve) or `webkitfullscreenerror` (reject), with a `FULLSCREEN_TIMEOUT_MS` timeout that rejects. A synchronous throw becomes a rejection (criterion 12.7).
- `onChange` subscribes to both `fullscreenchange` and `webkitfullscreenchange`; a browser that fires both calls `cb` twice, which is harmless because the handlers are idempotent.
- `createWakeLockEnv` returns `null` without `navigator.wakeLock`; the handle wraps the sentinel's `release()` and its `release` event.

Both are testable with fake hosts. `src/presenter/browserDeps.ts` (`createBrowserPresenterDeps(doc = document, win = window)`) only wires them to globals, adds `visibilitychange`, a ResizeObserver-based `screen.observe` (falls back to `resize` and `orientationchange` events when ResizeObserver is missing), the capture-phase document `keydown` listener, `window.setTimeout`, and `performance.now`. Only `src/main.tsx` imports it.

### `src/presenter/usePresenter.ts` (new)

```ts
export interface PresenterPlayback {
  index: number; playing: boolean; total: number; storyboardKey: unknown; // the Storyboard object identity
  pause(): void; play(): void; select(i: number): void; tick(elapsedMs: number): void;
}
export interface StageHandle { elapsed(): number }
export interface UsePresenterResult {
  state: PresenterState;
  /** Called inside the Present_Button click handler, after the regeneration flush. */
  open(index: number, total: number): void;
  send(e: PresenterEvent): void;
  surfaceRef: RefObject<HTMLDivElement>;
  stageHandleRef: MutableRefObject<StageHandle | null>;
  /** Number of completed closes; App focuses the Present_Button when it grows. */
  closeCount: number;
}
export function usePresenter(deps: PresenterDeps, playback: PresenterPlayback): UsePresenterResult;
```

- Keeps the state in a ref plus `useState`. `send(e)` runs `presenterStep(ref.current, e)`, stores the state, then executes the effects in order. `open()` does the same inside `flushSync`, so `request-fullscreen` finds `surfaceRef.current` in the DOM and calls `deps.fullscreen.request` synchronously in the click handler.
- `request-fullscreen`: `.then(() => send(entered), () => send(failed))`. A `fullscreenchange` handler (registered while open) sends `fullscreen-entered` when `element() === surfaceRef.current` and `fullscreen-left` when `element() === null`. Duplicate events are no-ops by the transition table.
- `exit-fullscreen`: `deps.fullscreen?.exit().catch(() => {})`.
- `closed(i)`: `playback.pause()`, `playback.select(i)` when `playback.index !== i`, and `closeCount += 1`.
- `play-from-elapsed`: `const e = stageHandleRef.current?.elapsed() ?? 0; playback.play(); playback.tick(e);` (both dispatches in one handler, so `usePlayback` schedules one timer for `D - e`).
- A `useEffect` on `[open, total, storyboardKey, playback.index, playback.playing]` sends `sync`. `storyboardChanged` compares `storyboardKey` with the value at the previous `sync`.
- While open: `deps.visibility.onChange(v => v ? wake(visible) : (send({ type: 'hidden' }), wake(hidden)))`. All subscriptions are effect-scoped to the open phase, so close removes them (criterion 8.5).
- Uses `useWakeLock(deps, open)`.

### `src/presenter/useWakeLock.ts`, `useControlVisibility.ts`, `usePresenterKeys.ts` (new)

```ts
export function useWakeLock(deps: PresenterDeps, open: boolean): void;
export function useControlVisibility(deps: PresenterDeps, reducedMotion: boolean): {
  shown: boolean;
  dispatch(e: VisibilityEvent): void;
  /** Spread on the surface: pointer move/down, touch start, focusin/focusout, keydown modality. */
  surfaceHandlers: SurfaceHandlers;
  /** Spread on the controls bar: pointer enter/leave. */
  controlsHandlers: ControlsHandlers;
};
export function usePresenterKeys(deps: PresenterDeps, opts: {
  surface: SurfaceKind; onCommand(c: NavigationCommand): void; onReveal(): void; isOnButton(t: EventTarget | null): boolean;
  /** Called after each command; the surface passes `() => dispatch({ type: 'navigation' })`. */
  onNavigation?(): void;
}): void;
```

- `useWakeLock` drives `wakeLockStep` from `open`/`close` (the `open` flag), visibility changes, and the promise results. `request` with `deps.wakeLock === null` or a throw dispatches `rejected` at once, with no message (criterion 9.2). `release` calls the held handle's `release()` and ignores errors.
- `useControlVisibility` stores `VisibilityState`, schedules one `deps.timers.setTimeout` at `hideDueAt - deps.now()`, and re-renders when it fires. Modality: a `keydown` sets `keyboard`, a `pointerdown` sets `pointer`; `focusin` inside the controls sends `focus { inside: true, keyboard: modality === 'keyboard' }`.
- `usePresenterKeys` registers `deps.onKeyDown` for its mounted lifetime, builds `KeyInput`, calls `mapPresenterKey`, calls `preventDefault()` when the decision says so, then `onReveal()` and/or `onCommand()`. After a command it calls the optional `onNavigation()`, through which the surface sends `navigation` to the visibility state (no change, criterion 7.6). The hook reads its options through a ref, so new callbacks or a new surface kind apply on the next key without re-subscribing.

### `src/video/stageController.ts` (changed)

```ts
export interface StageController {
  // ... existing members unchanged
  /** Stops painting: cancels the pending frame; setInput/setSize still update the clock and the backing store. */
  suspend(): void;
  /** Ends a suspension: replaces the clock with settledClock(clock, now), paints once, requests no frames. */
  resumeSettled(): void;
}
```

While suspended, `paintAt` and `schedule` return early. `elapsed()` keeps working.

### `src/components/stageSource.ts` (new)

```ts
export interface StageSource {
  scene: Scene | undefined; current: number; total: number;
  built: { layout: SceneLayout; source: PaintSource | null } | null;
  sceneId: string;
}
export function useStageSource(storyboard: Storyboard, index: number, ratio: AspectRatioId, measure: MeasureText): StageSource;
```

Moved verbatim from `Player.tsx` (index clamp, `isLast`, the `try`/`catch` around layout and plan, and the `sceneId` format), so the Player's behaviour and the scene-visuals tests do not change.

### `src/components/StageCanvas.tsx` (changed)

New optional props: `suspended?: boolean` (a layout effect, declared after the input effect, calls `suspend()` on `true` and `resumeSettled()` on a change from `true` to `false`), and `handleRef?: MutableRefObject<StageHandle | null>` (set to `{ elapsed: () => controller.elapsed() }` while a controller exists, `null` otherwise).

### `src/components/Player.tsx` (changed)

- Uses `useStageSource`.
- New props: `onPresent?: () => void`, `presentButtonRef?: Ref<HTMLButtonElement>`, `suspended?: boolean` (forwarded to `StageCanvas`).
- The controls get a trailing group `.sb-player__aside` with the existing position label and the Present_Button: `<button type="button" className="sb-button sb-present-button" aria-label="Present full screen" disabled={disabled || isEmpty} onClick={onPresent}><PresentIcon /><span>Present</span></button>` (criteria 1.1 to 1.3, 11.1). The accessible name contains the visible text "Present" (WCAG 2.5.3). The button renders only when `onPresent` is given, so existing Player tests keep their DOM.
- Layout: `.sb-player__controls` becomes a three-column grid `1fr auto 1fr` (transport buttons in the centre column, the aside right-aligned in the third). In `data-layout="compact"` and below 520 px the aside moves to a second row, centred, so the Present_Button fits at 320 px (criterion 1.6).

### `src/components/PresentationSurface.tsx` and `PresenterControls.tsx` (new)

```ts
export interface PresentationSurfaceProps {
  storyboard: Storyboard; index: number; playing: boolean; remainingMs: number;
  ratio: AspectRatioId; measure: MeasureText; stage: StageDeps; presenter: PresenterDeps;
  state: Extract<PresenterState, { phase: 'open' }>;
  surfaceRef: RefObject<HTMLDivElement>; stageHandleRef: MutableRefObject<StageHandle | null>;
  onCommand(c: NavigationCommand): void; onAutoAdvance(on: boolean): void;
}
export interface PresenterControlsProps {
  current: number; total: number; mode: AdvanceMode; shown: boolean;
  onPrevious(): void; onNext(): void; onAutoAdvance(on: boolean): void; onExit(): void;
}
```

`PresentationSurface` renders:

```html
<div class="sb-present" role="dialog" aria-modal="true" aria-label="Presentation" tabindex="-1"
     data-surface="fullscreen|overlay|pending" data-controls="shown|hidden" data-motion="full|reduced">
  <div class="sb-present__stage" style="left:x; top:y; width:w; height:h">  <!-- fitPresentation -->
    <StageCanvas … size={{w, h}} handleRef={stageHandleRef} />   <!-- canvas aria-hidden + Scene_Text_Alternative -->
  </div>
  <PresenterControls … />
</div>
```

- `screen` state comes from `presenter.screen.observe(surfaceRef.current, size => flushSync(() => setScreen(size)))`; the stage rect is `fitPresentation(screen, ratio)` (criteria 2.4, 2.6).
- Reduced motion: `usePrefersReducedMotion(stage.reducedMotion)` (exported by `Player.tsx`), so the stage Motion_Mode and the controls fade follow one source (criteria 3.4, 7.9).
- Focus: a layout effect focuses the surface on mount (criterion 11.2). `onKeyDown` on the surface wraps `Tab` from the last enabled control to the first and `Shift+Tab` from the first control or the surface to the last (criterion 11.3). When `shown` turns false and `document.activeElement` is a control button, focus moves to the surface (criterion 11.4).
- `PresenterControls`: "Previous scene" and "Next scene" icon buttons (`aria-disabled` at the ends), the position label `<span aria-live="polite" aria-atomic="true">{formatPosition(current, total)}</span>` (criterion 11.6), the "Auto-advance" toggle (`aria-pressed`, criterion 5.1), and "Exit presentation" (criterion 8.2). The stage click/tap is a pointer down on the surface, which only sends `activity` (criterion 7.8).

### `src/components/App.tsx` (changed)

1. `useDebouncedValue` returns `[value, flush]`; `flush()` clears the pending timeout and sets the debounced value to the latest `value` (kept in a ref). The constant `REGENERATE_DEBOUNCE_MS` stays.
2. New prop `presenter?: PresenterDeps` on `App` and `SceneBeat`; default `defaultPresenterDeps()` held in `useState`, like the other deps.
3. `latestRef` (updated in a layout effect) holds `{ index: state.index, total }`.
4. `usePresenter(presenterDeps, { index, playing, total, storyboardKey: storyboard, pause, play, select: selectScene, tick: (ms) => dispatch({ type: 'tick', elapsedMs: ms }) })`.
5. `handlePresent`: `flushSync(() => { flushRegeneration(); pause(); }); presenter.open(latestRef.current.index, latestRef.current.total);` (criteria 1.4, 1.5, 4.1, 4.2).
6. `presenting = presenter.state.phase === 'open'`. A layout effect toggles `inert` on `frameRef.current` and `noticeRef.current` (criterion 2.8). `Player` gets `onPresent`, `presentButtonRef`, and `suspended={presenting}`. `useLaunchIntent` gets `renderInProgress: locked || presenting`; `usePwa` gets `presenting` (criteria 10.1, 10.2). The editor state, overrides, ratio, and export settings are not touched (criteria 10.3, 10.6).
7. When `presenting`, render `<PresentationSurface …/>` after `ConfirmReplaceDialog`. A layout effect on `closeCount` focuses `presentButtonRef.current` (criterion 8.4).

### `src/main.tsx`, `src/components/icons.tsx`, `src/styles/app.css` (changed)

- `main.tsx` creates `createBrowserPresenterDeps()` once at module load and passes `presenter={presenterDeps}`.
- `icons.tsx`: `PresentIcon` (screen with a play mark), `ExitPresentIcon` (corners inward), `AutoAdvanceIcon`.
- `app.css` (new block "Presenter mode"):
  - `.sb-present { position: fixed; inset: 0; z-index: 100; background: #000; overflow: hidden; outline: none }`; `.sb-present:fullscreen, .sb-present:-webkit-full-screen { width: 100%; height: 100% }`; `.sb-present::backdrop { background: #000 }` (criteria 2.3, 2.5).
  - `.sb-present__stage { position: absolute }`, the canvas at 100% (existing `.sb-stage-canvas`), no border or radius.
  - `.sb-present__controls` at the bottom centre, `padding-bottom: max(16px, env(safe-area-inset-bottom))` and side insets with `env(safe-area-inset-left/right)` (criterion 2.7), a translucent dark bar, white text.
  - `.sb-present[data-controls="hidden"] { cursor: none }` and `.sb-present[data-controls="hidden"] .sb-present__controls { opacity: 0; pointer-events: none }` (criteria 7.2, 7.7); `.sb-present__controls { transition: opacity 200ms var(--sb-ease) }` and `.sb-present[data-motion="reduced"] .sb-present__controls { transition: none }` (criterion 7.9).
  - Focus ring inside the surface: the existing `:focus-visible` outline in `--sb-accent` `#ff8a3d`, 8.9:1 against `#000` (criterion 11.7).
  - The Player controls grid and `.sb-player__aside` rules (criterion 1.6).

## Data Models

### Constants

| Name | Value | Source |
|---|---|---|
| `CONTROLS_HIDE_DELAY_MS` | 2000 | Controls_Hide_Delay |
| `MAX_REQUESTS_PER_VISIBLE_PERIOD` | 2 | criterion 9.4 |
| `FULLSCREEN_TIMEOUT_MS` | 1500 | prefix-only WebKit without a promise |
| `MAX_DPR` | 2 (existing, `stageController.ts`) | criterion 3.3, Decision 1 |
| Surface background | `#000000` | criterion 2.3 |
| Controls fade | 200 ms, `--sb-ease`; none in reduced motion | criterion 7.9 |

### Key table (criterion 6.1)

| Command | Keys |
|---|---|
| `next` | `ArrowRight`, `ArrowDown`, `PageDown`, `' '`, `Enter` |
| `previous` | `ArrowLeft`, `ArrowUp`, `PageUp`, `Backspace` |
| `first` | `Home` |
| `last` | `End` |
| `exit` | `Escape` on the Overlay_Surface (and while the fullscreen request is pending) |
| consumed, no command | `F5`, Shift+`F5` |

### State shapes and invariants

The shapes are the TypeScript types above. Invariants the tests rely on:

- `PresenterState` open ⇒ `total ≥ 1` and `0 ≤ index ≤ total - 1`.
- Every `closed` effect is the last effect of its step, and the next state is `closed`.
- `WakeLockState.requests ≤ 2` and `held ⇒ open` after every step.
- `controlsShown(s, t)` is non-increasing in `t` for a fixed `s`.
- Nothing of Presenter_Mode is written to `localStorage` (criterion 10.7).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework reflection: the candidate properties of the requirements are kept, with these changes. The navigation rules (4.4 to 4.8), the commands in Auto_Advance (5.4), and the clamp on a Storyboard change (10.4) are one property (P93). The manual hold (P94) is stated over the composition of `presenterStep`, `playbackReducer`, and `previewClock`, because the hold comes from their interplay, not from a new rule. Advance_Mode transitions (4.1, 5.2, 5.5 to 5.7, 10.7) were spread over P93 and P98 in the candidate list and get their own property (P99). Frame parity (criterion 3.2) stays an example test, as the requirements state, because P80 already proves painter determinism. Numbering continues from P91.

### Property 92: Key map model

*For any* key string (the table keys, `Escape`, `F5`, `Tab`, printable characters, and random strings), auto-repeat flag, combination of Control, Meta, Alt, and Shift, focus target (button or not), and surface kind, `mapPresenterKey` equals the reference model of the rule table: no command and no `preventDefault` with Control, Meta, or Alt; `F5` consumed without a command; `Tab` reveals without a command; `Escape` is `exit` with `preventDefault` on `overlay` and `pending` and no command on `fullscreen`; `Enter` and Space on a button give no command and no `preventDefault`; a repeated table key gives no command; a table key otherwise gives its command with `preventDefault`; Shift alone never changes the result; every other key gives no command and no `preventDefault`.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.5**

### Property 93: Navigation stays in range and moves only on commands in manual mode

*For any* total of at least 1, start index, and sequence of `command`, `set-mode`, `hidden`, and `sync` events (random `playbackIndex`, `playing`, `total` from 1 to 20, and `storyboardChanged`), after every step of an open Presenter_State the index lies in `[0, total - 1]`; `next` and `previous` change the index by exactly one except at the ends, where the index and effects are unchanged; `first` and `last` reach index 0 and `total - 1`; a `select` effect is emitted exactly when a command changes the index, with that index; a `sync` in `manual` never changes the index; and a `sync` with `storyboardChanged` yields `min(previous index, total - 1)`.

**Validates: Requirements 4.4, 4.5, 4.6, 4.7, 4.8, 5.4, 10.4**

### Property 94: Manual advance holds the Settled_Frame and never exits

*For any* list of Display_Durations in [2000, 8000] with their Settle_Times and Exit_Starts, start index, and sequence of Navigation_Commands (`next`, `previous`, `first`, `last`) at increasing times, feeding the effects of `presenterStep` (Manual_Advance) into `playbackReducer` and the resulting `{ index, playing, remainingMs }` (with the `sceneId` of the index) into `nextClock`, the clock elapsed time sampled at any time is at most the current Scene's Settle_Time, it is 0 at the moment a command changes the index (and at opening), `needsFrames` is false once the elapsed time reaches the Settle_Time, playback stays paused, and the elapsed time is always below the Exit_Start.

**Validates: Requirements 4.2, 4.3, 3.7**

### Property 95: Presentation fit

*For any* Screen_Size with width and height from 1 to 8000 CSS px (and values below 1 or NaN), and any Aspect_Ratio, `fitPresentation` returns a rectangle whose width-to-height proportion equals the Aspect_Ratio's within 1e-9 relative error, that lies inside the screen (treating values below 1 as 1), that is centred (`x = (W - width) / 2`, `y = (H - height) / 2`), and whose width equals the screen width or whose height equals the screen height.

**Validates: Requirements 2.4**

### Property 96: Control visibility model

*For any* opening time and sequence of `activity`, `reveal`, `focus` (inside or outside, keyboard or pointer), `hover`, and `navigation` events at non-decreasing times, and any query time after the last event, `controlsShown` is true exactly when keyboard focus is inside the controls, or the pointer is over them, or the query time is less than 2000 ms after the latest of the opening, the last `activity`, and the last `reveal`; `navigation` events and pointer-modality focus never change the result; and `hideDueAt` is null exactly when focus or hover keeps the controls shown and otherwise equals that latest time plus 2000 ms.

**Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**

### Property 97: Wake lock policy

*For any* sequence of `open`, `close`, `visible`, `hidden`, `granted`, `rejected`, and `released` events (with `granted` and `rejected` only after a request), every `request` effect occurs while the state is open and visible; there are at most two `request` effects between two `visible` events (or between `open` and the next `visible`); the first `open` or `visible` while open with no held lock produces a request; a `close` with a held lock produces exactly one `release`; a `granted` after `close` produces a `release`; and after any `close` the state holds no lock.

**Validates: Requirements 9.1, 9.3, 9.4, 9.5**

### Property 98: Presenter mode closes once

*For any* interleaving of `open`, `command exit`, `fullscreen-left`, `fullscreen-entered`, `fullscreen-failed`, navigation commands, and `sync` events (including `total = 0`), each `open` that opens is followed by at most one `closed` effect before the next opening; a `closed` effect is emitted exactly when the open state receives `command exit`, `fullscreen-left` on the `fullscreen` surface, or a `sync` with `total = 0`; `exit-fullscreen` is emitted only together with such a close and only when the surface was `fullscreen` or `pending`; `closed.index` equals the index of the state before the step; and no effect follows a `closed` effect within its step.

**Validates: Requirements 8.1, 8.2, 8.3, 8.6, 10.5**

### Property 99: Advance mode transitions

*For any* opening (any index and total) and sequence of `set-mode`, `hidden`, `command`, and `sync` events, the state opens in `manual`; it is `auto` exactly when the last of the mode-changing events was `set-mode auto`, where the mode-changing events are `set-mode`, `hidden`, a `sync` with `playing` false while `auto`, and a `sync` with `storyboardChanged`; each change from `manual` to `auto` emits exactly one `play-from-elapsed`; each change from `auto` to `manual` by `set-mode` or `hidden` emits exactly one `pause`; and `set-mode` to the current mode emits nothing.

**Validates: Requirements 4.1, 5.2, 5.5, 5.6, 5.7, 10.7**

## Error Handling

- **No Fullscreen API** (`fullscreen === null`, iPhone Safari, the default deps): the reducer opens with surface `overlay`; no request is made (criterion 2.2).
- **Fullscreen request rejects, throws, or times out** (permissions policy, missing user activation, prefix-only WebKit without an event): `fullscreen-failed` switches to the overlay; the surface is already on screen as a fixed overlay, so nothing moves (criteria 2.2, 12.7).
- **Fullscreen entered after the user already exited** (Escape while pending): the state is `closed`, so `fullscreen-entered` is ignored; the `fullscreenchange` handler is gone, so `usePresenter` checks in the request's `then`: when the state is closed and `element()` is the old surface, it calls `exit()`.
- **`exitFullscreen` rejects** (not in fullscreen any more): ignored; the close already happened.
- **Duplicate `fullscreenchange` / `webkitfullscreenchange`**: idempotent by the transition table.
- **Wake_Lock unavailable, rejected, or throws**: `rejected`, no message, no retry until the page is visible again (criteria 9.2, 12.7). A `release()` that rejects is ignored.
- **Visibility or screen subscriptions throw**: caught in `browserDeps.ts`; the deps fall back to "always visible" and "window size on resize events".
- **No 2D context**: the Presentation_Stage shows the Fallback_View scaled to the fitted size (criterion 3.5); `stageHandleRef` is null, so Auto-advance starts at 0 ms.
- **Layout or plan throws for a Scene**: `useStageSource` returns the same `null` / `source: null` results as today, so both stages show the Fallback_View for that Scene.
- **Storyboard emptied while open** (only possible through an unforeseen change, since edits and launch intents are blocked): `sync` with `total = 0` closes (criterion 10.5).
- **Present clicked with a stale enabled button** (text cleared within the Regeneration_Delay): the flush empties the Storyboard and `open` with `total = 0` is a no-op; the button is disabled on the next render.
- **Auto-advance turned on at the end of the last Scene**: `play` replays the last Scene from 0 and `tick(duration)` ends it again at once, so playback stays at the final frame and the next `sync` returns to `manual`. The toggle shows `on` for one commit at most; this is accepted (the Scene cannot advance further).
- **Screen size 0** (surface not laid out yet): `fitPresentation` treats sizes below 1 as 1, and `setSize` ignores sizes below 1, so the previous backing store is kept.
- **Unmount while open** (App error boundary): effect cleanups remove listeners, release the lock, and call `exit()` when the surface is the fullscreen element.

## Testing Strategy

### Approach

The five pure modules carry P92 to P99 (`fast-check`, `{ numRuns: 100 }`, one property per file, each with the `Feature: scenebeat-presenter-mode, Property N: <text>` comment and `**Validates: Requirements X.Y**`), plus example tests for the tables. Components and hooks are tested in jsdom with fake `PresenterDeps` (a new helper `tests/manualPresenter.ts`: a fake fullscreen env with `resolve`/`reject`/`fireChange`, a fake wake lock with `grant`/`reject`/`browserRelease`, a visibility switch, a screen resizer, and manual timers and `now`) and the existing `tests/manualStage.ts` for the stages. Property tests use generators added to `tests/properties/arbitraries.ts`: key inputs, presenter event sequences, wake lock event sequences, visibility event sequences, screen sizes, and duration lists (the existing duration and aspect-ratio generators are reused). P94 reuses `tests/properties/scenePlanHelpers.ts` only for Settle_Times; it builds clock inputs directly from durations.

### Property test files

| Property | File |
|---|---|
| P92 | `tests/properties/p92-presenter-keys.property.test.ts` |
| P93 | `tests/properties/p93-presenter-navigation.property.test.ts` |
| P94 | `tests/properties/p94-manual-hold.property.test.ts` |
| P95 | `tests/properties/p95-presentation-fit.property.test.ts` |
| P96 | `tests/properties/p96-control-visibility.property.test.ts` |
| P97 | `tests/properties/p97-wake-lock-policy.property.test.ts` |
| P98 | `tests/properties/p98-single-close.property.test.ts` |
| P99 | `tests/properties/p99-advance-mode.property.test.ts` |

### Unit and component tests (new)

- `tests/presenterKeys.test.ts`: every row of the rule table, including Shift+Space, Shift+F5, Ctrl+ArrowRight, Escape on each surface kind.
- `tests/presenterState.test.ts`: the transition table rows, the stale-button `open` with `total = 0`, and the Auto-advance-at-end case.
- `tests/presentationFit.test.ts`: 1920×1080 at each ratio, a portrait phone, a 4K screen, a 1×1 screen.
- `tests/controlVisibility.test.ts` and `tests/wakeLockPolicy.test.ts`: example timelines.
- `tests/presenterFullscreen.test.ts`: `createFullscreenEnv` and `createWakeLockEnv` with fake hosts: standard API, webkit-only API with a promise, webkit-only without a promise (change event resolves, error event rejects, timeout rejects), `fullscreenEnabled` false gives `null`, both change events subscribed, a throwing request rejects (criteria 12.2, 12.7).
- `tests/App.presenter.test.tsx` (criterion 13.2), with fake `PresenterDeps` and `StageDeps`:
  - Present_Button: visible text, name, position after the label, disabled with no Scenes and during a Render_Job, shown in wide, medium, and compact layouts (1.1 to 1.3, 1.6, 11.1).
  - Typing then clicking Present within 300 ms presents the new text (1.5); `request` was called before the click handler returned (1.4).
  - Fullscreen path: `request` called with the surface, `fireChange` enters; overlay path with `fullscreen: null` and with a rejected request (2.1, 2.2).
  - `.sb-app` and `.sb-notice-area` get `inert`; the surface has `role="dialog"`, `aria-modal`, the name "Presentation", and focus (2.8, 11.2).
  - `PageDown` / `PageUp` move the Scene, with `preventDefault` checked on the event; repeated `PageDown` does nothing; F5 is prevented (6.1, 6.3, 6.5, 6.7); after close, `ArrowRight` in the app does nothing presenter-related and is not prevented (6.8).
  - Exit through "Exit presentation" (calls `exit`, one close), through Escape on the overlay, and through a fake `fireChange` with no element; a second exit event after close does nothing (8.1, 8.2, 8.6).
  - After exit: playback paused at the presented index, the Player's position label shows it, the Player controller's `elapsed()` equals the Settle_Time, focus is on the Present_Button, `inert` removed (8.3, 8.4).
  - Wake_Lock: requested on open, rejection shows no notice, re-requested on hidden → visible, released on close, at most one re-request after a browser release (9.1 to 9.5).
  - Auto-advance: toggle `aria-pressed`, timers advance Scenes, turning off pauses, hidden turns it off, end of the last Scene returns to manual (5.1 to 5.7).
  - A pending launch queue intent is applied only after close; the update toast Reload is disabled while open; an open scene editor keeps its draft; Saved_Work in the fake storage is byte-identical before and after a presentation (10.1 to 10.3, 10.6).
- `tests/PresentationSurface.test.tsx`: Letterbox and stage rect from a fake screen size, refit and synchronous repaint on `resize` (2.4, 2.6); controls hide after 2000 ms on the manual timers, show on pointer move and on Tab, stay with keyboard focus and hover, stay hidden on `PageDown`, click on the stage shows them without changing the Scene, `cursor: none` via `data-controls` (7.1 to 7.8); Tab wrap (11.3); focus moves to the surface when controls hide with a pointer-focused button (11.4); canvas `aria-hidden`, Scene_Text_Alternative with Template_Name and text and outside the live region, position label `aria-live="polite"` (11.5, 11.6); button names (11.7); Fallback_View with no 2D context (3.5); reduced motion sets `data-motion="reduced"` and the stage Motion_Mode (3.4, 7.9); backing store `css × dpr` capped at 2 with dpr 3 (3.3).
- `tests/presenterManualHold.test.tsx` (criterion 13.4): manual mode, fake frame clock and fake timers, time advanced past the Display_Duration: index unchanged, the Presentation controller's `elapsed()` equals the Settle_Time, no pending frames, and the recorded frames after the Settle_Time contain no element with opacity below 1 (no Exit_Phase).
- `tests/presenterParity.test.tsx` (criteria 3.1, 3.2, 13.3): the Player stage and the Presentation_Stage, each with its own recording context, paint the same Scene at the same elapsed times (0, settle / 2, settle) in two ratios; the recordings are equal after `withoutScale`.
- `tests/presenterCss.test.ts` (with `tests/cssRules.ts`): `.sb-present` black background and `::backdrop`, `cursor: none` when hidden, `opacity: 0; pointer-events: none` on hidden controls, 200 ms opacity transition and `transition: none` under `data-motion="reduced"`, safe-area padding on the controls (2.3, 2.5, 2.7, 7.7, 7.9), and the focus ring colour against `#000` at 3:1 or more with `contrastRatio` (11.7).
- `tests/presenterRepo.test.ts` (smoke): the five core modules import nothing from `react`, `react-dom`, or `src/presenter/`, and reference no `document`, `window`, or `navigator`; only `src/main.tsx` imports `src/presenter/browserDeps`; `package.json` `dependencies` still holds only `react` and `react-dom` (12.1 to 12.3, 12.6). The existing no-network smoke test covers 12.5.

### Existing tests to update

| Test | Change |
|---|---|
| `tests/stageController.test.ts` | Add `suspend` (pending frame cancelled, no paints, clock still updated) and `resumeSettled` (one paint at the Settle_Time, no frames requested) cases (3.6, 8.3). |
| `tests/previewClock.test.ts` | Add `settledClock` examples; P91 unchanged. |
| `tests/StageCanvas.test.tsx` | Add `suspended` and `handleRef` cases. |
| `tests/Player.test.tsx` | Add the Present_Button cases with `onPresent`; existing cases unchanged because the button renders only with `onPresent`. |
| `tests/UpdateToast.test.tsx` | Add `presenting: true` disables Reload with no note change. `p63-update-gate` stays as is (the input is optional and defaults to false). |
| `tests/layoutCss.test.ts` | Re-run; update only if it pins `.sb-player__controls` display or `.sb-player__position` placement. |
| `tests/properties/arbitraries.ts` | Add the generators listed above. |

### What jsdom cannot verify

Real fullscreen transitions, the browser's Escape handling in fullscreen, transient user activation, Wake_Lock behaviour under an OS screen timeout, ResizeObserver timing before paint, a real clicker's key codes, pointer hiding, canvas sharpness on a 4K display, and screen reader announcements. These are in the manual checklist.

### Manual checklist (criterion 13.5)

1. Chrome, Edge, and Safari on macOS with a second display or projector: paste a transcript, press Present at once, step with arrows and Space, move the window to the other display while presenting (refit, no blur), leave with Escape and with "Exit presentation"; the editor is where it was and focus is on Present.
2. A Presentation_Clicker sending `PageUp` and `PageDown` (and, if it has them, `F5` and `Escape`): one Scene per press, no page reload, controls stay hidden.
3. Safari on iPhone: the Overlay_Surface covers the screen including the notch areas, controls stay inside the safe area, rotation refits, the close button works.
4. An iPad (Safari, `webkit`-prefixed fullscreen): enters fullscreen, swipe-down system exit closes Presenter_Mode once.
5. Reduced motion on (macOS and iOS): the stage only fades, the controls appear and disappear without a fade.
6. Wake_Lock: set the laptop screen timeout to 1 minute, present in manual mode for 2 minutes without input: the screen stays on; switch to another app and back: the lock is requested again (Chrome DevTools > Application shows no errors).
7. A 4K display at device pixel ratio 1 and 2: text edges sharp at both, and the Performance panel shows frame paint times close to the 1920×1080 budget at ratio 1 (the backing store is 3840×2160 in both cases).
8. Auto-advance: turn on mid-hold (no jump back to the entrance), let it run to the end (stops on the last Scene, toggle off), switch tabs while it runs (it is off on return).
9. VoiceOver: the dialog is announced as "Presentation", the position is announced on each Scene change, and the Scene text is readable by moving the virtual cursor.

## Migration plan

1. **Core.** Add the five pure modules, `settledClock`, and the `presenting` input of `updateGate`, with unit tests and P92 to P99.
2. **Stage plumbing.** Add `suspend` / `resumeSettled` to the controller, `suspended` / `handleRef` to `StageCanvas`, and extract `useStageSource` from `Player` (no visible change; existing tests stay green).
3. **Browser layer.** Add `src/presenter/` (`deps.ts`, `fullscreen.ts`, `wakeLock.ts`, `browserDeps.ts`, the hooks) and `tests/manualPresenter.ts`.
4. **UI.** Add `PresentationSurface`, `PresenterControls`, the icons, and the CSS; add the Present_Button to `Player`; wire `App` (debounce flush, inert, launch deferral, update gate) and `main.tsx`; add the component, parity, manual-hold, CSS, and repo tests.
5. **Steering.** `product.md`: a Presenter_Mode item (Present button, full-screen surface, manual and auto advance, keys, auto-hiding controls, wake lock) and its scope entry and exclusions (Requirement 14.3), plus the narrowed exclusions of Requirement 14.1. `tech.md`: `PresenterDeps` (`App`'s optional `presenter` prop, default no fullscreen and no wake lock, `src/presenter/browserDeps.ts` imported only by `main.tsx`), the new pure modules in the core list, P92 to P99 and the next free number P100. `structure.md`: the spec directory, the new `src/core/` modules, `src/presenter/`, `stageSource.ts`, `PresentationSurface`, `PresenterControls`, the new tests, and the property range p01 to p99.

Each step keeps `pnpm test` and `pnpm build` green.

## Risks

- **User activation loss.** If a future change moves the fullscreen request out of the click handler (for example into an effect), Safari and Firefox reject it and every presentation falls back to the overlay. The App test asserts `request` was called before the click handler returned.
- **`flushSync` in the click handler.** Two synchronous renders of the whole App on Present (one for the rebuild, one for the surface). This costs one rebuild of the Storyboard at most, which already happens 300 ms later otherwise; acceptable for a one-off click.
- **Two-way sync between Presenter_State and `usePlayback`.** A bug could make the two fight (select loops). Mitigated by keeping `usePlayback` the only timer, by `sync` rules that act only on differences, and by P93 and P99 on the reducer side; the App tests cover the round trip.
- **Browser differences in Escape handling.** Chrome and Safari consume Escape to leave fullscreen and do not deliver it to the page; Firefox may deliver the keydown. The Key_Map maps Escape to no command on the Fullscreen_Surface, and the close happens once through `fullscreenchange` either way.
- **Clickers sending other keys.** Some send `b`, `.`, or `F5`/`Escape` alternately for "start/stop show". `b` and `.` do nothing (no blackout key, Decision 9); a clicker whose "start show" sends `Escape` ends the presentation on the overlay. The manual check covers one common model.
- **Prefix-only WebKit without a promise.** The 1500 ms timeout could reject a slow but successful entry; the following `webkitfullscreenchange` then arrives while the surface is `overlay`. The transition table moves `overlay` to `fullscreen` on `fullscreen-entered`, so a later system exit still closes Presenter_Mode once. The only visible effect is that Escape in the first 1500 ms maps to `exit` (overlay rule) instead of being left to the browser, which closes the same way. Rare on current iPadOS, which returns a promise.
- **4K paint time at dpr 2.** The backing store is 3840×2160 (four times the 1920×1080 budget area of scene-visuals criterion 19.1). Painting happens only during entrances (about 1.4 s per Scene), so a dropped frame there is the worst case; the manual 4K check measures it. The cap stays at 2 (Decision 1).
- **Wake_Lock refused silently.** Some browsers (Firefox before 126, low-power modes) refuse or drop the lock; the screen can then dim during a long manual hold. No message is shown by decision (criterion 9.2); the manual checklist documents the check.
