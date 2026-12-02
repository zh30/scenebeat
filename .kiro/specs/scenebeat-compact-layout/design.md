# Design Document: scenebeat-compact-layout

## Overview

This feature changes how SceneBeat shares the screen below 1280 CSS px of width and makes the Download step short in every layout. The order of importance is the Preview, then the scene list, then the transcript input, then the downloads. It adds:

- **Download_Bar** (every Layout_Mode): `ExportPanel` keeps its behaviour and its ExportHandle and gets a new presentation: the step heading and three icon Format_Toggles (plus the SRT | VTT Subtitle_Switch while Subtitles is chosen) on one row, then the Choice_Line and the Download_Button on one row, and during a render a Render_Row in place of that second row. The freed height goes to the Scenes_Panel in the Wide_Layout.
- **Preview-first Medium_Layout**: a 340 CSS px Side_Column with a Side_Switch ("Transcript | Scenes") above one of the two Panels, and a Main_Column with the Preview_Panel above the Download_Panel. The Hidden_Side_Panel stays mounted, inert, and `aria-hidden`, as hidden tabs do in the Compact_Layout.
- **Side_View state** in the existing Panel_State reducer (`src/core/panelState.ts`): one new field (`side`), one new event (`side-chosen`), and three derived views (`visiblePanels`, `panelView`, `focusReturnPanel`). These carry P119 and P120.
- **Compact_Ratio_Picker** (Medium_Layout and Compact_Layout): `AspectRatioPicker` gets a `variant` prop; the `buttons` variant shows four small Ratio_Buttons with a tooltip. The Wide_Layout keeps the Ratio_Option cards.
- **Phone details**: a one-row Transport_Row with an icon-only Present_Button below a 22rem Player width, the Stage_Group packed at the top of the Preview_Panel (no empty bands), and a Tab_Icon above each Tab_Bar label.
- Follow-on updates: the guide copy, two Guide_Image definitions, the Showcase_Set labels and the N3 App_State, `README.md`, and the steering files.

The Layout_Selector, the Storyboard JSON, Saved_Work, the exports, the Agent_Tools, the Web_App_Manifest, the Service_Worker, the Scene_Painter, and Presenter_Mode do not change. No dependency is added.

### Starting point (from reading the code)

- **Panel_State** (`src/core/panelState.ts`): `{ mode, active, newResult }`; events `tab-activated`, `launch-applied`, `scene-selected`, `focus-entered`, `render-progress`, `render-ended`, `layout-changed { mode, focusedPanel }`. `initialPanelState` starts on `transcript` for a blank transcript and `preview` otherwise. `launch-applied` sets `active` to `transcript` for `new-transcript` and `preview` for the other intents. `downloadVisible(s)` is `s.mode !== 'compact' || s.active === 'download'`. `panelReducer` returns the same object when nothing changed. P69 and P70 cover it; `panelStateArb` and `panelEventArb` live in `tests/properties/arbitraries.ts`.
- **App** (`src/components/App.tsx`): the DOM order is `AppBar`, `.sb-panels` (Transcript `AppPanel`, `.sb-column` with Preview and Download, Scenes `AppPanel`), `TabBar` (compact only). `handleFrameFocus` dispatches `focus-entered` only when `panel !== active`. `onModeChange` dispatches `layout-changed` with `panelOf(document.activeElement)`, inside `flushSync` unless a commit is running. After the Replace_Confirmation closes, a layout effect focuses `STEP_HEADING_IDS[active]` when focus is on `body` or inside `[data-panel][inert]`, unless a `new-transcript` focus is pending. The Agent_Tools reach the app through `liveRef` (`LiveApp`); `select` dispatches `scene-selected`, and `setText`, `clear`, and `loadSample` dispatch no Panel_State event.
- **AppPanel**: `hidden = mode === 'compact' && !active`; sets `inert` in a layout effect (`toggleAttribute`), `aria-hidden="true"`, and `role="tabpanel"` with id `sb-panel-<panel>` labelled by `sb-tab-<panel>` in compact; otherwise a `<section>` labelled by its heading (a region landmark).
- **TabBar**: `role="tablist"` buttons `sb-tab-<panel>`, roving `tabIndex`, Left/Right wrap, Home/End; text label, ` 37%` percent span, and a `role="img"` "New result" dot.
- **ExportPanel**: three radio cards in `fieldset.sb-format` (legend "What do you want to download?", label and description spans referenced by `aria-labelledby` and `aria-describedby`), `effectiveFormat` falls back to `subtitles` when video is unsupported, the unsupported message is a `p.sb-export-panel__unsupported` inside the fieldset, a `fieldset.sb-format__sub` with the long SRT and WebVTT labels, the info line `p.sb-export-panel__info` ("<ratio> · <seconds> seconds", video only, or the empty-storyboard text), a large Download button (`.sb-export-panel__download`, shown and disabled during a render), then `.sb-render` (progress, `aria-live` meta, message, Cancel), the outcome notice, and the validation error list. `handle` (the ExportHandle) does not read any UI state.
- **AspectRatioPicker**: `fieldset.sb-ratio` with legend "Video shape"; each option is `label.sb-ratio__option[data-ratio]` holding a visually hidden radio with `aria-label="<label> <hint>"`, a `.sb-ratio__shape` sized inline from `SHAPE_MAX_PX = 28`, and the label and hint spans. The Render_Script clicks `.sb-ratio__option[data-ratio="…"]`.
- **Player**: `.sb-player` holds `.sb-player__stage-region` (measured with `useElementSize`; the screen is absolutely positioned and centred with `translate(-50%, -50%)`), `ol.sb-progress`, and `.sb-player__controls` (a `1fr auto auto auto 1fr` grid; `.sb-player__aside` with the position label and the Present_Button, which has `aria-label="Present full screen"`, visible text "Present", and no `title`). In compact, and under `@container (max-width: 519.98px)`, the aside takes its own centred second row. The Play button is 60 px; the other transport buttons 44 px.
- **CSS** (`src/styles/app.css`): base `.sb-panels` rules are the Medium_Layout (two `minmax(320px, 1fr)` columns, rows from `--sb-transcript-need` and `--sb-scenes-min`, areas `'transcript centre' 'scenes centre'`); `.sb-column` is a flex column whose Download_Panel has `max-height: max(var(--sb-download-min), min(50%, 100% - var(--sb-gap) - var(--sb-preview-need)))` in `medium`. Each `.sb-panel` is an unnamed inline-size container with 20 px padding and a 1 px border; `.sb-scroll` adds `padding-bottom: calc(20px + var(--sb-notice-h))`; `.sb-panel[inert] { visibility: hidden }`. The App_Frame pads 8 px top and 12 px bottom, the App_Bar is 44 px plus an 8 px margin, so the Panel area is the viewport height minus 72 px in `wide` and `medium`. `.sb-app[data-layout='wide']` uses 24 px side padding and 20 px gaps, `medium` 16 and 16. No media or container query uses 560, 768, 1279, or 1280 (the existing `max-width: 520px` media queries are unrelated).
- **Defaults**: `defaultLayoutDeps()` reports a fixed 1024x768 viewport, so every `render(<App />)` without a `layout` prop is in the Medium_Layout. Many App tests read the transcript with `screen.getByLabelText('Transcript')` and press "Clear" or "Load sample" with `getByRole`.
- **Render_Script and definitions**: `src/pwa/showcase.ts` N3 is `{ layout: 'compact', ratio: '9:16', panel: 'download', capture: 'frame' }`; `src/content/guideImages.ts` `download-panel` is 512x1002 from a compact Download panel capture and `scene-editing` is 760x540 from the wide Scenes_Panel (382x271 CSS px today); `scripts/screenshots/guideLayouts.ts` holds the tiles and the nominal CSS sizes (`PANEL_CSS`, `STAGE_CSS`, `PLAYER_CSS`). `panelWait('download')` waits for `[data-panel="download"] .sb-export-panel`, and the clean check reads `.sb-export-panel__unsupported`.
- **Theme contrast** (WCAG formula, `src/core/contrast.ts`): accent `#ff8a3d` on accent-soft over `--sb-bg` 6.48:1 and over `--sb-surface` 5.83:1; muted `#a8a196` on `--sb-bg` 7.37:1, on `--sb-surface` 6.79:1, on `--sb-surface-2` 6.19:1; ink on `--sb-surface-2` 13.95:1; accent-ink on accent 8.03:1; accent on `--sb-surface-2` 6.76:1.

### Decisions

Decisions 1 to 7 and the twelve "Choices made in this document" are in requirements.md, with the four resolved questions. Design choices where the requirements are silent:

| Choice | Decision | Reason |
|---|---|---|
| Where the Side_View lives | A `side: 'transcript' \| 'scenes'` field of `PanelState`, updated in `panelReducer` in every Layout_Mode | Criteria 9.5 to 9.7 tie the Side_View and the Active_Panel together; one reducer keeps them in one commit (the same reason `mode` lives there, app-layout design). |
| Visibility source | `visiblePanels(s)` and `panelView(s, panel)` in `panelState.ts`; `AppPanel` receives a `PanelView` instead of computing `compact && !active` | One pure rule for the three modes, so P120 tests it and `AppPanel` stays dumb. `downloadVisible` is rewritten as `visiblePanels(s).includes('download')` with the same results, so P70 is unchanged. |
| Side_Switch placement | A `SideSwitch` component rendered as the first child of `.sb-panels`, only while `mode === 'medium'` | It precedes the Transcript_Panel in the document, which gives the tab order of criterion 7.8 without reordering Panels (the app-layout "one document order" decision). It sits in its own grid area above the side area. |
| Hidden_Side_Panel | Same mechanism as compact tabs: both side Panels share one grid area; the Hidden_Side_Panel gets `inert`, `aria-hidden="true"`, and `visibility: hidden` (existing `.sb-panel[inert]` rule) | Keeps scroll positions, the caret, an open Inline_Editor, and its draft (criteria 7.5, 10.1, 10.2), as app-layout criterion 5.6 does. |
| Side panels as tabpanels | In `medium`, the Transcript_Panel and the Scenes_Panel are `role="tabpanel"` with id `sb-panel-<panel>`, labelled by `sb-side-tab-<panel>`; the Preview_Panel and the Download_Panel stay regions | Criterion 8.2. The ids `sb-panel-*` are free in `medium` because the Tab_Bar exists only in `compact`; the switch ids `sb-side-tab-*` differ from `sb-tab-*` and the step heading ids (criterion 8.3). |
| Default test viewport | `defaultLayoutDeps()` reports 1280x800 (the Wide_Layout) instead of 1024x768 | In the new Medium_Layout the Transcript_Panel is hidden whenever a transcript exists, and its tabpanel is labelled "Transcript", so `getByLabelText('Transcript')` would match two elements and `getByRole('button', { name: 'Clear' })` would find nothing, which breaks most of `App.test.tsx` and parts of `App.persistence.test.tsx` and `App.update.test.tsx`. The Wide_Layout shows every Panel, so those tests keep their meaning unchanged; tests that need `medium` already pass a fake `LayoutDeps` (`App.layout`, `App.webmcp`, `App.help`, `App.presenter`, `App.persistence`). `src/main.tsx` always passes the browser deps, so users see no change. `defaultPresenterDeps()` keeps its 1024x768 screen (it is a presentation screen size, not a layout). |
| Stage at the top without a feedback loop | In `medium` and `compact` the Stage_Frame is placed at the top of the Stage_Region (`top: 0`) and the progress bar and the Transport_Row are moved up by the unused height (`--sb-stage-lift`, set by the Player to `region.height − fit.height`) with `transform: translateY(…)` | The Stage_Region must stay flexible to measure "the height left for the Stage_Frame" (criterion 13.4). Sizing the region to the frame would feed the frame size back into the measurement. A transform does not change layout, so the measured size, `fitStage`, and the scroll height stay as they are, and the leftover height ends up below the Transport_Row (criterion 13.3). |
| Download_Bar heading | `ExportPanel` gets an optional `heading` prop; `App` passes the existing `StepTitle` for step 3 | Criterion 2.2 puts the heading and the Format_Toggles on one row. Passing the node keeps `StepTitle` in `App` and the id `sb-step-3` unchanged; `ExportPanel` tests that render it alone keep working without a heading. |
| Format_Toggles markup | The existing visually hidden radios inside labels, with the label and description spans made visually hidden, an inline SVG icon, and a `title` on the label | Same accessible names, descriptions, `name` group, arrow-key behaviour, and the `formatRadio(…)` lookups of the existing tests (requirements choice 7). |
| Unsupported description | The Video radio's `aria-describedby` points at the visible `p.sb-export-panel__unsupported` while video is unsupported | One element holds the message, so `getByText(UNSUPPORTED_MESSAGE)` keeps finding exactly one node, and the Render_Script clean check still reads that class. |
| Choice_Line text | A pure `choiceLine` function in `src/core/choiceLine.ts` | Core logic stays pure (tech rule); the plural rule and the four texts are unit-tested without React. |
| Render_Row replaces the Download_Button | While rendering, the second row shows the Render_Row and no Download_Button | Criterion 5.1 replaces "the Choice_Line row", which holds the Download_Button (criterion 2.3). The button would only be a disabled duplicate; the Format_Toggles and the Subtitle_Switch stay visible and disabled (criterion 3.10). |
| Ratio picker variant | `AspectRatioPicker` gets `variant: 'cards' \| 'buttons'` (default `cards`), written to `data-variant`; `App` passes `buttons` outside `wide` | The `title` tooltips (criterion 12.3) and the smaller shapes are DOM differences that jsdom tests can see; the CSS keys off `data-variant`, so no Layout_Mode number is repeated. The `cards` default leaves `AspectRatioPicker.test.tsx` and the wide layout unchanged. |
| Shape size | `SHAPE_MAX_PX` 28 for `cards`, 16 for `buttons` | A 28 px tall 9:16 shape would make a Ratio_Button taller than 36 px. |
| Transport_Row | `medium` and `compact`: a wrapping flex row; the first transport button and the aside both take `margin-left: auto`, so the free width splits before the transport group and before the aside. `wide`: the existing grid, with the 520 px rule scoped to `wide` | Five items fit on one row from a 262 px Player (criterion 14.1); the wide arrangement stays (criterion 14.7). |
| Play button size | 52 px in every Layout_Mode (was 60 px) | Criterion 14.6 bounds a one-row Transport_Row to 56 px, which also applies in `wide` from a 520 px Player. The 8 px go to the Stage_Region. |
| Present_Button text | `.sb-player` becomes a named container (`sb-player`); `@container sb-player (width < 22rem)` hides the text span and makes the button 44 px square | Criterion 14.3. The span stays in the DOM, so `textContent` is still "Present" and the accessible name stays the `aria-label`. The unnamed `519.98px` query that targets elements inside the Player now resolves against `.sb-player`, whose width equals the Panel content width, so it matches at the same widths. |
| Tab_Bar badge | Icon above the label; the render percentage moves from after the label to a small badge at the top right of the Download Tab_Icon, where the "New result" dot also sits | With the label under the icon, " 37%" after "Download" would need a third line at 320 to 390 px; a badge keeps the tab 46 px tall and the accessible name "Download 37%" (text inside the button). |
| Medium Download limit | `max-height: max(var(--sb-download-min), 40%)` on the Download_Panel in `.sb-column` | Criterion 7.4. `--sb-preview-need` and `--sb-transcript-need` lose their last uses (the replaced app-layout criteria 4.3 and 4.4) and are removed. |
| Download padding | The Download_Panel uses 1rem padding (was 20 px) and `calc(1rem + var(--sb-notice-h))` at the bottom | 8 px of height and 8 px of content width at 1280, which gives the 340 px row of criterion 2.2 about 18 px of slack. |
| Switch focus on a mode change | If the Side_Switch has focus when the Layout_Mode leaves `medium`, `App` moves focus to the step heading of `focusReturnPanel` of the new state after the commit | The Side_Switch unmounts outside `medium`; without this, focus would fall to `body`. |

### Resolved questions

The owner approved this design and answered its three open questions with the recommended options; the sections below follow these answers.

1. **N3 capture.** `narrow-3-offline` captures the compact Scenes_Panel with the first quote row selected: `{ layout: 'compact', ratio: '9:16', panel: 'scenes', select: 'quote', capture: 'frame' }`, so the Current_Scene shows its edit button (the reset button appears only on edited rows, and this row is not edited) and N3 does not repeat N2 (see "Showcase" under Follow-on Updates).
2. **Subtitle_Switch wrap with a Coarse_Pointer.** With a Coarse_Pointer and Subtitles chosen, the SRT | VTT Subtitle_Switch may wrap to its own line below the Format_Toggles where the top row does not fit (at a 348 px content box it needs about 362 px), giving a Download_Height of about 186 px, within the 188 px bound of criterion 6.2 (see "Download_Bar heights"). With a Fine_Pointer it stays on the row of the Format_Toggles (criterion 3.7).
3. **`scene-editing` size and the image budget.** The `scene-editing` Guide_Image grows from 760x540 to 760x1174 (the taller wide Scenes_Panel), and the Guide_Image_Set totals about 1.81 MiB, inside the 2 MiB budget; the owner accepts this. The final heights still come from the dry run described under "Guide images".

## Architecture

```mermaid
flowchart TB
  subgraph core["src/core (pure)"]
    PS["panelState.ts<br/>+ side, side-chosen<br/>+ visiblePanels · panelView · focusReturnPanel"]
    CL["choiceLine.ts (new)<br/>choiceLine · EMPTY_CHOICE"]
    LM["layoutMode.ts (unchanged)"]
    SF["stageFit.ts (unchanged)"]
    AR["aspectRatio.ts (unchanged)"]
  end
  subgraph ui["src/components"]
    APP["App.tsx<br/>SideSwitch wiring · PanelView per Panel<br/>focus guard · focus return · .sb-preview-head"]
    SS["SideSwitch.tsx (new)"]
    AP["AppPanel.tsx<br/>view: PanelView"]
    TB["TabBar.tsx<br/>+ Tab_Icons, percent badge"]
    EP["ExportPanel.tsx<br/>Download_Bar markup, heading prop"]
    ARP["AspectRatioPicker.tsx<br/>+ variant"]
    PL["Player.tsx<br/>--sb-stage-lift, Present title"]
    IC["icons.tsx<br/>+ Film, Captions, Braces,<br/>Transcript, Preview, Scenes, PanelIcon"]
  end
  CSS["styles/app.css<br/>data-layout + data-variant + container queries"]
  LD["src/layout/deps.ts<br/>default 1280x800"]
  APP --> PS & SS & AP & TB & EP & ARP & PL
  EP --> CL
  ARP --> AR
  PL --> SF
  SS & TB & EP --> IC
  APP --> LD
  CSS -. styles .-> ui
```

### Grid placement per Layout_Mode

| Mode | `.sb-panels` columns and rows | Areas | Side panels | `.sb-column` |
|---|---|---|---|---|
| `wide` | unchanged: `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)`; rows `minmax(var(--sb-scenes-min), 1fr) fit-content(max(var(--sb-download-min), min(60%, 100% - var(--sb-gap) - var(--sb-scenes-min))))` | unchanged: `'transcript preview scenes' 'transcript preview download'` | `grid-area: transcript` and `scenes` (now set in the `wide` rule, since the base rule moves to `side`) | `display: contents` (unchanged) |
| `medium` (base rules) | `340px minmax(0, 1fr)`; rows `auto minmax(0, 1fr)`; `row-gap: 0.5rem`, `column-gap: var(--sb-gap)` | `'switch main' 'side main'` | both in `side`; the Hidden_Side_Panel is inert | `grid-area: main`; flex column; Preview `flex: 1 1 auto; min-height: 0`; Download `flex: 0 0 auto; max-height: max(var(--sb-download-min), 40%)` |
| `compact` | unchanged: one `minmax(0, 1fr)` cell | `'panel'` | every Panel in `panel` | `display: contents` (unchanged) |

The `.sb-side-switch` element has `grid-area: switch` and exists only in `medium`. The 340 px track is the Side_Column border box (criterion 7.2): the Side_Switch fills it, and each side Panel's border box is 340 px wide (content box 298 px).

### Medium sizes (Reference_Conditions, fine pointer, estimates from the CSS)

Panel area = viewport height − 72. Main_Column width = viewport width − 32 (frame padding) − 340 − 16 (gap). Download_Height ≈ 118 (see "Download_Bar heights"). Preview_Panel height = Panel area − 16 − 118; its content box is 42 px smaller in both directions. Preview content other than the stage: Preview_Header 36 (one row) or 72 (two rows) plus a 12 px margin, progress 10 + 4, Transport_Row 10 + 52.

| Viewport | Panel area | Main / Preview content width | Header | Stage_Region (w × h) | 16:9 frame | 9:16 frame height | Side panel height | Storyboard_List Scroll_Region |
|---|---|---|---|---|---|---|---|---|
| 1024x700 | 628 | 636 / 594 | one row | 594 × 328 | 583 × 328 (≥ 544 × 306, crit. 11.1) | 328 (≥ 306) | 580 | ≈ 452 (≥ 400, crit. 11.6) |
| 1024x768 | 696 | 636 / 594 | one row | 594 × 396 | 594 × 334 | 396 (≥ 340) | 648 | ≈ 520 |
| 1080x802 | 730 | 692 / 650 | one row | 650 × 430 | 650 × 366 | 430 (≥ 340) | 682 | ≈ 554 |
| 768x1024 | 952 | 380 / 338 | two rows | 338 × 616 | 338 × 190 (≥ 330, crit. 11.3) | 616 | 904 | ≈ 776 |

The side panel height is the Panel area minus the 42 px Side_Switch and the 8 px row gap. The Storyboard_List estimate subtracts the Scenes_Panel top padding and border (21), the Scenes_Header on two lines at 298 px (52 + 16; scene-list criterion 11.9 allows the wrap below 320 px), and the Count_Line on two lines (30 + 8). The Transcript_Panel at 298 px content width needs about 457 px (intro 104, heading 44, textarea 120, gap 12, footer with the hint and both buttons on two lines 77, footer note 58, padding and border 42), so at 1024x700 (580 px) the textarea gets about 243 px and every button and the "Saved on this device only" note are visible (criterion 11.5).

### Wide sizes after the Download_Bar

| Viewport | Panel area | Download_Panel | Scenes_Panel | Storyboard_List Scroll_Region | Stage_Region (Preview) |
|---|---|---|---|---|---|
| 1280x720 | 648 | 118 | 510 | ≈ 420 (≥ 340, crit. 6.5) | 428 × 376 |
| 1280x800 | 728 | 118 | 590 | ≈ 500 | 428 × 456 (was 448: the Play button is 8 px shorter) |
| 1440x900 | 828 | 118 | 690 | ≈ 600 (≥ 500, crit. 6.6) | 516 × 556 |

The Download row stays the `fit-content()` track of app-layout criterion 4.11 (criterion 6.4); its content is now far below the limit, so the Scenes_Panel takes the rest. At 1280x800 the 16:9 frame stays 428 × 241; 9:16 grows to 256.5 × 456, 4:5 to 364.8 × 456.

### Compact sizes (390x844, coarse pointer)

Panel area 716 (unchanged). Preview content box 332 × 674. Preview_Header two rows: heading 28, gap 8, Ratio_Buttons 44, margin 12 = 92 px from the content box top to the Stage_Frame top (≤ 120, criterion 13.6). Stage_Region 332 × 506 (674 − 92 − 14 − 62); 9:16 frame 285 × 506; 16:9 frame 332 × 187 with a 319 px lift, so the progress bar and the Transport_Row sit 10 px below the frame and the 319 px are below the Transport_Row.

## Components and Interfaces

### `src/core/panelState.ts` (changed)

```ts
export type SidePanelId = 'transcript' | 'scenes';
export const SIDE_PANELS: readonly SidePanelId[] = ['transcript', 'scenes'];
export function isSidePanel(panel: PanelId): panel is SidePanelId;

export interface PanelState {
  mode: LayoutMode;
  active: PanelId;
  /** The Side_View: shown in the Side_Column in 'medium'; tracked in every mode. */
  side: SidePanelId;
  newResult: boolean;
}

export type PanelEvent =
  | { type: 'side-chosen'; panel: SidePanelId } // new: Side_Switch option activated
  | /* the seven existing events, unchanged */;

/** side: 'transcript' for a blank transcript (after trim), else 'scenes' (criterion 9.1). */
export function initialPanelState(mode: LayoutMode, transcript: string): PanelState;

/** Panels shown, in PANELS order: all four in 'wide'; side, preview, download in 'medium'; [active] in 'compact'. */
export function visiblePanels(s: PanelState): readonly PanelId[];

export interface PanelView {
  /** Not visible: inert, aria-hidden, visibility hidden. */
  hidden: boolean;
  /** role="tabpanel" with id `sb-panel-<panel>`. */
  tabpanel: boolean;
  /** 'tab': labelled by `sb-tab-<panel>`; 'side-tab': by `sb-side-tab-<panel>`; 'heading': by the step heading. */
  labelledBy: 'tab' | 'side-tab' | 'heading';
}
/** compact: tabpanel labelled by its tab; medium side panels: tabpanel labelled by the switch option; else heading. */
export function panelView(s: PanelState, panel: PanelId): PanelView;

/** The Panel whose step heading takes focus when focus is lost: s.side in 'medium', s.active otherwise. */
export function focusReturnPanel(s: PanelState): PanelId;

/** Unchanged results: visiblePanels(s).includes('download'). */
export function downloadVisible(s: PanelState): boolean;
```

Transitions (the existing `active`, `mode`, and `newResult` rules are unchanged; `newResult` is still cleared whenever `downloadVisible(next)`):

| Event | `active` | `side` |
|---|---|---|
| `side-chosen p` | `p` (criterion 9.7) | `p` (criteria 8.4, 8.5) |
| `tab-activated p` | `p` | `p` if `isSidePanel(p)`, else unchanged (criterion 9.5) |
| `focus-entered p` | `p` | `p` if `isSidePanel(p)`, else unchanged (criterion 9.4) |
| `launch-applied new-transcript` | `transcript` | `transcript` (criterion 9.2) |
| `launch-applied load-sample` / `share` | `preview` | `scenes` (criterion 9.3) |
| `layout-changed m, f` | unchanged rule (`f` when `m` is compact and `f` is not null) | `f` when `m === 'medium'` and `f` is a side Panel, else unchanged (criterion 9.6) |
| `scene-selected`, `render-progress`, `render-ended` | unchanged | unchanged (criterion 9.8) |

`panelReducer` keeps returning the same object when `mode`, `active`, `side`, and `newResult` are all unchanged.

### `src/core/choiceLine.ts` (new)

```ts
import type { ExportFormat } from './savedWork.ts';

export const EMPTY_CHOICE = 'Add some text first. There is nothing to download yet.';

export interface ChoiceInput {
  format: ExportFormat;     // the effective format
  sceneCount: number;
  ratioLabel: string;       // getAspectRatio(ratio).label, e.g. "16:9"
  seconds: string;          // videoLengthSeconds(...), e.g. "42.5"
}

/**
 * sceneCount 0: EMPTY_CHOICE. video: "<ratio> · <seconds> seconds · no sound".
 * subtitles: "<n> captions, one per scene" ("1 caption, one per scene").
 * storyboard-json: "<n> scenes with text, style, and timing" ("1 scene with text, style, and timing").
 */
export function choiceLine(input: ChoiceInput): string;
```

### `src/components/SideSwitch.tsx` (new)

```tsx
export interface SideSwitchProps {
  side: SidePanelId;
  onChoose(panel: SidePanelId): void;
}
```

```html
<div class="sb-side-switch" role="tablist" aria-label="Side panel">
  <button type="button" role="tab" id="sb-side-tab-transcript" aria-controls="sb-panel-transcript"
          aria-selected="true|false" tabindex="0|-1" class="sb-side-switch__option">
    <svg aria-hidden="true">…TranscriptIcon…</svg><span>Transcript</span>
  </button>
  <button … id="sb-side-tab-scenes" aria-controls="sb-panel-scenes">…ScenesIcon…<span>Scenes</span></button>
</div>
```

Click, Enter, and Space (native button activation) call `onChoose`. Left Arrow and Right Arrow move to the other option, Home to Transcript, End to Scenes; each move focuses the option and calls `onChoose` (criterion 8.5), with `preventDefault`. Only the selected option has `tabIndex={0}` (criterion 8.6). No transition (criterion 8.7). No count or other text (criterion 8.1).

### `src/components/AppPanel.tsx` (changed)

```tsx
export interface AppPanelProps {
  panel: PanelId;
  view: PanelView;          // from panelView(panelState, panel)
  headingId: string;
  scroll: 'panel' | 'inner';
  children?: ReactNode;
}
```

`inert` follows `view.hidden` (layout effect, as today). `role="tabpanel"` and `id="sb-panel-<panel>"` when `view.tabpanel`. `aria-labelledby` is `sb-tab-<panel>`, `sb-side-tab-<panel>`, or `headingId` by `view.labelledBy`. `aria-hidden="true"` when hidden. The `tabId` prop goes away (it is derived from `panel`). In `compact` the output is identical to today; in `wide` too.

### `src/components/App.tsx` (changed)

- Each `AppPanel` gets `view={panelView(panelState, '<panel>')}`.
- `.sb-panels` renders `{mode === 'medium' && <SideSwitch side={panelState.side} onChoose={(panel) => dispatchPanel({ type: 'side-chosen', panel })} />}` before the Transcript `AppPanel`.
- `handleFrameFocus` dispatches `focus-entered` when `panel !== active || (isSidePanel(panel) && panel !== side)`. Focus inside the Side_Switch has no `[data-panel]` ancestor, so it dispatches nothing.
- The Replace_Confirmation focus-return effect focuses `STEP_HEADING_IDS[focusReturnPanel(panelState)]` instead of `STEP_HEADING_IDS[active]` (criterion 10.5). The `inputFocusPendingRef` guard stays, so a `new-transcript` launch still focuses the Transcript_Input.
- `onModeChange` notes whether `document.activeElement` is inside `.sb-side-switch` and the new mode is not `medium`; a layout effect then focuses `STEP_HEADING_IDS[focusReturnPanel(panelState)]` once.
- The Preview_Panel wraps `StepTitle` (step 2) and `AspectRatioPicker` in `<div className="sb-preview-head">`, and passes `variant={mode === 'wide' ? 'cards' : 'buttons'}` to the picker.
- The Download_Panel passes `heading={<StepTitle id="sb-step-3" step={3} title="Download" />}` to `ExportPanel` instead of rendering `StepTitle` before it.
- Nothing else changes: `applyLaunch` already dispatches `launch-applied` before setting `focusRequest`, so the Transcript_Panel is un-inert (AppPanel's layout effect) before the focus effect runs (criterion 9.2). `applyAgentTranscript`, `select`, `setText`, `clear`, and `loadSample` dispatch no Side_View change (criteria 9.8, 10.4). Help and Presenter_Mode make the whole App_Frame inert, which includes the Side_Switch (criterion 10.6); neither dispatches a Panel_State event, and focus returns to the Help_Button (App_Bar) or the Present_Button (Preview_Panel, always visible), so the Side_View is the same after they close (criteria 10.6, 10.7). The Side_Switch has no `disabled` state (criterion 10.8).

### `src/components/ExportPanel.tsx` (changed markup, same behaviour)

New optional prop `heading?: ReactNode`. The ExportHandle, `handleDownload`, `startVideo`, validation, file names, notices, and errors are unchanged (criteria 2.5 to 2.7).

```html
<div class="sb-export-panel sb-download-bar">
  <div class="sb-download-bar__top">
    {heading}                                   <!-- .sb-step with "3" and "Download" -->
    <fieldset class="sb-format" disabled={rendering}>
      <legend class="sb-format__legend sb-visually-hidden">What do you want to download?</legend>
      <div class="sb-format__options">
        <label class="sb-format__option [--checked] [--disabled]" title="Video: A ready-to-post video of your scenes (no sound)">
          <input type="radio" class="sb-format__input sb-visually-hidden" name value="video"
                 aria-labelledby="…-label" aria-describedby="…-desc | unsupported id">
          <svg aria-hidden="true">…FilmIcon…</svg>
          <span id="…-label" class="sb-visually-hidden">Video</span>
          <span id="…-desc" class="sb-visually-hidden">A ready-to-post video of your scenes (no sound)</span>
        </label>
        <!-- Subtitles: CaptionsIcon; Storyboard (JSON): BracesIcon -->
      </div>
    </fieldset>
    <!-- only while effectiveFormat === 'subtitles' -->
    <fieldset class="sb-format__sub" disabled={rendering}>
      <legend class="sb-format__sub-legend sb-visually-hidden">Subtitle file type</legend>
      <label class="sb-format__sub-option [--checked]" title="SRT (works almost everywhere)">
        <input type="radio" class="sb-format__sub-input sb-visually-hidden" value="srt"
               aria-label="SRT (works almost everywhere)">SRT
      </label>
      <label … title="WebVTT (web players and YouTube)">…aria-label="WebVTT (web players and YouTube)">VTT</label>
    </fieldset>
  </div>

  <!-- idle -->
  <div class="sb-download-bar__row">
    <p class="sb-export-panel__info sb-download-bar__choice">{choiceLine(…)}</p>
    <button class="sb-button sb-button--primary sb-export-panel__download"><DownloadIcon/>Download video</button>
  </div>
  <!-- rendering: in place of the row above -->
  <div class="sb-render">
    <progress class="sb-render__bar" max="100" value aria-label="Video export progress"></progress>
    <span class="sb-render__meta" aria-live="polite">
      <span class="sb-render__percent">37%</span> <span class="sb-render__scene">Scene 4 / 12</span>
    </span>
    <button class="sb-button sb-button--soft sb-render__cancel">Cancel</button>
  </div>
  <p class="sb-render__message">Keep this tab open while the video renders. …</p>   <!-- rendering only -->

  <p id="…-unsupported" class="sb-export-panel__unsupported">Video export isn't supported …</p>  <!-- unsupported only -->
  <!-- outcome notice and validation errors, unchanged -->
</div>
```

- While video is unsupported, the Video label's `title` is "Video: " followed by `UNSUPPORTED_MESSAGE`, and its radio's `aria-describedby` is the id of `p.sb-export-panel__unsupported` (criterion 3.6). The unsupported paragraph moves out of the fieldset to below the second row.
- The Subtitle_Switch keeps `subtitleFormat` when it unmounts, as today (criterion 3.9).
- The second row shows `choiceLine({ format: effectiveFormat, sceneCount: storyboard.scenes.length (0 when empty), ratioLabel, seconds })`. The `<strong>` around the ratio is dropped; the text is plain.
- The Download_Button drops `sb-button--large`; its label and icon are unchanged (criterion 4.5).
- `.sb-export-panel` and `.sb-export-panel__unsupported` keep their names for the Render_Script (`panelWait`, clean check).

### `src/components/AspectRatioPicker.tsx` (changed)

```tsx
export interface AspectRatioPickerProps {
  value: AspectRatioId;
  onChange: (ratio: AspectRatioId) => void;
  disabled?: boolean;
  /** 'cards' (Wide_Layout, default) or 'buttons' (Compact_Ratio_Picker). */
  variant?: 'cards' | 'buttons';
}
```

`fieldset.sb-ratio` gets `data-variant`. In `buttons`, each `label.sb-ratio__option` gets `title={`${spec.label} ${spec.hint}`}` (criterion 12.3) and the shape is sized from a 16 px longest side. Everything else (radio values, `aria-label`, `data-ratio`, the label and hint spans, the legend text) is the same markup in both variants; CSS hides the legend and the hint in `buttons` (criterion 12.1). Labels, hints, and shapes still come from `ASPECT_RATIOS` (criterion 12.7).

### `src/components/Player.tsx` (changed)

- `.sb-player` gets `style={{ '--sb-stage-lift': `${lift}px` }}` with `lift = fit && region ? Math.max(0, region.height - fit.height) : 0`. Only the `medium` and `compact` CSS reads it.
- The Present_Button gets `title="Present"` (criterion 14.4); `aria-label`, the icon, and the "Present" span stay.
- No other change: the names, tooltips, and disabled rules of the transport controls and the `aria-live` position label are unchanged (criterion 14.5); the stage still paints with `StageCanvas` at the `fitStage` size (criterion 13.7).

### `src/components/TabBar.tsx` (changed)

Each tab renders `<PanelIcon panel={panel} />` (aria-hidden SVG), then `<span class="sb-tabbar__label">`. The Download tab renders the percent span (`sb-tabbar__percent`, text ` 37%`) and the "New result" dot (`role="img"`, `aria-label="New result"`) as before; CSS places both on the icon. Roles, ids, `aria-controls`, `aria-selected`, roving `tabIndex`, and keys are unchanged (criteria 15.2, 15.6). The accessible names stay "Transcript", "Preview", "Scenes", "Download" (plus " 37%" and "New result"), so `getByRole('tab', { name: /^Download/ })` keeps working.

### `src/components/icons.tsx` (new icons)

`FilmIcon` (frame with sprocket marks), `CaptionsIcon` (rounded rectangle with two caption lines), `BracesIcon` (`{ }`), `TranscriptIcon` (three text lines), `PreviewIcon` (rounded rectangle with a play triangle), `ScenesIcon` (three bullets with lines), and `PanelIcon({ panel })`, which maps `transcript → TranscriptIcon`, `preview → PreviewIcon`, `scenes → ScenesIcon`, `download → DownloadIcon`. All use the shared `base` (20 px, `viewBox 0 0 24 24`, `aria-hidden`, `focusable={false}`) and `currentColor` strokes (criterion 16.8).

### `src/layout/deps.ts` (changed default)

`DEFAULT_LAYOUT_SIZE` becomes `{ width: 1280, height: 800 }` (the Wide_Layout); the doc comment and the `src/presenter/deps.ts` comment that says the screen "matches `defaultLayoutDeps()`" are updated.

## Data Models

- `PanelState` gains `side: SidePanelId`. It is in memory only, never written to `scenebeat:work:v1`; `SavedWork`, `serializeWork`, and `parseWork` do not change (criterion 9.9).
- `PanelEvent` gains `{ type: 'side-chosen'; panel: SidePanelId }`.
- `PanelView` (`hidden`, `tabpanel`, `labelledBy`) is derived, never stored.
- `ChoiceInput` is a plain value object; `choiceLine` returns a string.
- `AppState` (`src/pwa/showcase.ts`) is unchanged; only the N3 value and labels change (see "Follow-on updates").

## Visual Specification

Values are at the Default_Text_Size. "Fine" is the base rule; "coarse" is `@media (pointer: coarse)`. Sizes of text and spacing are in `rem` (criterion 16.7); target minimums with a coarse pointer are `max(44px, …)`.

| Element | Selector | Fine pointer | Coarse pointer | Notes |
|---|---|---|---|---|
| Download_Panel padding | `.sb-panel--download.sb-scroll` | `1rem 1rem calc(1rem + var(--sb-notice-h))` | same | Content box 348 at 1280 wide (382 − 34). |
| Download_Bar | `.sb-download-bar` | `display: grid; gap: 0.625rem` | same | Replaces the 16 px grid gap. |
| Top row | `.sb-download-bar__top` | `display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.625rem` | same | Heading `.sb-step` gets `margin: 0; gap: 0.5rem`. |
| Format_Toggle group | `.sb-format__options` | `display: flex; gap: 0.25rem` | same | Replaces the three-column grid and the 520 px container rule. |
| Format_Toggle | `.sb-format__option` | `2.125rem × 2.125rem` (34 px), `display: grid; place-items: center; padding: 0`, radius `var(--sb-radius-sm)`, `1px solid var(--sb-line)`, background `var(--sb-surface-2)`, icon 1.125rem `var(--sb-ink)` | `max(44px, 2.125rem)` square | No `::before` dot. |
| Format_Toggle checked | `.sb-format__option--checked` | background `var(--sb-accent-soft)`, border `2px solid var(--sb-accent)`, icon `var(--sb-accent)` | same | Fill plus a thicker border: not colour alone (criterion 3.4). |
| Subtitle_Switch | `.sb-format__sub` | `display: inline-flex; padding: 1px; gap: 0; border: 1px solid var(--sb-line); border-radius: 999px; background: var(--sb-bg)` | same | Legend visually hidden. |
| Subtitle segment | `.sb-format__sub-option` | `min-height: 2rem; min-width: 2.75rem; padding: 0 0.5rem; border: 0; border-radius: 999px; font-size: 0.8125rem; font-weight: 600; color: var(--sb-muted)` | `min-height: 44px; min-width: 44px` | 34 px tall with the border and padding. |
| Subtitle segment checked | `.sb-format__sub-option--checked` | background `var(--sb-accent-soft)`, `color: var(--sb-ink)`, `box-shadow: inset 0 0 0 1px var(--sb-accent)` | same | Fill plus ring. |
| Second row | `.sb-download-bar__row` | `display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem` | same | |
| Choice_Line | `.sb-download-bar__choice` | `flex: 1 1 8rem; min-width: 0; font-size: 0.8125rem; line-height: 1.35; color: var(--sb-muted); overflow-wrap: break-word` | same | Muted on surface 6.79:1 (criterion 4.6). Wraps, never truncates. |
| Download_Button | `.sb-download-bar .sb-export-panel__download` | `flex: none; min-height: 2.5rem; padding: 0 1rem; gap: 0.375rem; font-size: 0.875rem`; icon 1.125rem | `min-height: 44px` | `min-width: 200px` is removed. |
| Render_Row | `.sb-download-bar .sb-render` | `display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.625rem; padding: 0; border: 0; background: none` | same | Bar `flex: 1 1 5rem; height: 0.5rem`; percent `1rem` 700; scene text `0.8125rem` muted; Cancel `min-height: 2.5rem; padding: 0 1rem` (coarse 44 px). |
| Render message | `.sb-download-bar .sb-render__message` | `margin: -0.25rem 0 0; font-size: 0.8125rem; line-height: 1.35` | same | Sits 0.375rem below the Render_Row. |
| Side_Switch | `.sb-side-switch` | `grid-area: switch; display: grid; grid-template-columns: 1fr 1fr; gap: 0.125rem; padding: 0.125rem; border: 1px solid var(--sb-line); border-radius: 999px; background: var(--sb-surface)` | same | 42 px tall (≤ 44, criterion 8.8). |
| Side_Switch option | `.sb-side-switch__option` | `min-height: 2.25rem; display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem; border: 0; border-radius: 999px; background: transparent; color: var(--sb-muted); font-size: 0.875rem; font-weight: 600`; icon 1.125rem | `min-height: 44px` | No transition. |
| Side_Switch selected | `[aria-selected='true']` | background `var(--sb-accent-soft)`, `color: var(--sb-accent)`, `box-shadow: inset 0 0 0 1px var(--sb-accent)` | same | Accent on soft over surface 5.83:1. |
| Preview_Header | `.sb-app:not([data-layout='wide']) .sb-preview-head` | `display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; margin-bottom: 0.75rem`; `.sb-step { flex: 1 1 auto; min-width: 0; margin: 0 }`; `.sb-ratio { flex: none; margin: 0 }` | same | Wide: the wrapper is a plain block; spacing as today. |
| Header below 34rem | `@container (width < 34rem)` | `.sb-preview-head > .sb-ratio { flex: 1 1 100% }` and its options `flex: 1 1 0` | same | Two rows (criterion 13.2). The container is the Preview `.sb-panel`. |
| Compact_Ratio_Picker | `.sb-ratio[data-variant='buttons']` | legend and `.sb-ratio__hint` visually hidden; `.sb-ratio__options { display: flex; gap: 0.25rem }` | same | |
| Ratio_Button | `.sb-ratio[data-variant='buttons'] .sb-ratio__option` | `display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; min-height: 2.25rem; min-width: 2.75rem; padding: 0 0.3125rem`; label `0.8125rem` 650 tabular | `min-height: 44px; min-width: 44px` | About 60 px wide, so four fit in 252 px; one row 36 (fine) or 44 (coarse) px tall (criterion 12.4). |
| Ratio_Button checked | `.sb-ratio__option--checked` (existing) | accent border and soft fill, shape filled | same | Existing rule; not colour alone (fill of the shape). |
| Cards (wide) | existing `.sb-ratio` rules, the `width < 26rem` rule scoped to `.sb-ratio[data-variant='cards']` | unchanged | unchanged | Criterion 12.2. |
| Stage placement | `.sb-app:not([data-layout='wide']) .sb-player__screen` | `top: 0; transform: translateX(-50%)` | same | Wide keeps `top: 50%; translate(-50%, -50%)` (criterion 13.5). |
| Lift | `.sb-app:not([data-layout='wide']) :is(.sb-progress, .sb-player__controls)` | `transform: translateY(calc(-1 * var(--sb-stage-lift, 0px)))`; `.sb-progress { margin-top: 0.625rem }`; controls `margin-top: 0.625rem` | same | Gaps of 12, 10, and 10 px (≤ 16, criterion 13.3). |
| Player container | `.sb-player` | `container: sb-player / inline-size` | same | |
| Play button | `.sb-play-button` | `52px × 52px` (was 60); icon 24 px | same | Every mode (criterion 14.6). |
| Transport_Row | `.sb-app:not([data-layout='wide']) .sb-player__controls` | `display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem` ; first child and `.sb-player__aside` `margin-left: auto`; aside `gap: 0.5rem` | same | One row 52 px (≤ 56). Replaces the compact second-row rule. |
| Wide 520 rule | `@container sb-player (max-width: 519.98px)` with `.sb-app[data-layout='wide']` in the selector | aside on its own centred row, as today | same | Criterion 14.7. |
| Icon-only Present | `@container sb-player (width < 22rem)` | `.sb-present-button > span { display: none }`; button `width: 44px; padding: 0` | same | Criterion 14.3. |
| Tab | `.sb-tabbar__tab` | `flex-direction: column; flex-wrap: nowrap; gap: 0.125rem; padding: 0.25rem 0.375rem`; icon 1.25rem; label unchanged (0.8125rem, ellipsis) | unchanged 44 px minimum | About 46 px tall inside the 60 px bar (criterion 15.3). |
| Download badge | `.sb-tabbar__percent` | `position: absolute; top: 0.125rem; left: calc(50% + 0.375rem); padding: 0 0.25rem; border-radius: 999px; background: var(--sb-surface-2); color: var(--sb-ink); font-size: 0.6875rem; line-height: 1.4` | same | Ink on surface-2 13.95:1. |
| New result dot | `.sb-tabbar__dot` | `position: absolute; top: 0.375rem; left: calc(50% + 0.5rem)`; 8 px accent | same | |
| Tab_Icon colours | `currentColor` | muted on `--sb-bg` 7.37:1; selected accent on soft over `--sb-bg` 6.48:1 | same | Criterion 15.7. |

Every focusable control keeps the global `:focus-visible` outline (2 px, offset 2 px). The Download_Panel, the side Panels, and the Preview_Panel keep their 1rem or 20 px padding, and the Scroll_Regions keep `padding-inline: 4px` and `scroll-padding-block: 8px`, so outlines are not cut (criterion 16.4). Format_Toggles and Subtitle segments show the outline on the label through the existing `:has(input:focus-visible)` rules.

### Download_Bar heights

At a 348 px content box (1280 wide, fine pointer):

- Top row: heading 28 + 8 + "Download" ≈ 76 = 112; gap 10; toggles 3 × 34 + 2 × 4 = 110; gap 10; Subtitle_Switch 2 + 2 × 44 = 90. Total ≈ 332, so the switch fits on the row with about 16 px to spare (criterion 3.7). Height 34.
- Second row: "Download storyboard" button ≈ 200 px; the Choice_Line gets ≈ 136 px and takes two lines (2 × 17.6 = 35), below the 40 px button. Height 40.
- Download_Height = 2 (border) + 16 + 34 + 10 + 40 + 16 = **118 px** for each Export_Format (≤ 136, criterion 6.1).
- Coarse: toggles 44, switch 90 wide by 46 tall, button 44. Video and Storyboard: 2 + 16 + 44 + 10 + 44 + 16 = **132**. Subtitles at a 348 px box: the top row needs about 362 px, so the switch wraps to its own line: 2 + 16 + 44 + 8 + 46 + 10 + 44 + 16 = **186** (≤ 188, criterion 6.2).
- Render (fine): 2 + 16 + 34 + 10 + 40 (Render_Row) + 6 + 35 (message on two lines) + 16 = **159** (≤ 168, criterion 6.3). The Render_Row needs about 309 px (bar 80, "100%" 40, "Scene 12 / 12" 85, Cancel 74, gaps 30).
- The empty Choice_Line text takes up to three lines next to "Download video" (53 px row): 131 px.
- Larger text, an export notice, the validation list, or the unsupported message make the bar taller; the Download_Panel is a Scroll_Region and scrolls (criterion 6.7).

## Interaction With Existing State

| Area | Effect of this design |
|---|---|
| Panel_State (`active`, `newResult`, Download tab badge) | Same results for every existing event; `side-chosen` sets `active` like a tab (criterion 9.7). `downloadVisible` is unchanged in value, so `downloadTabBadge` and the "New result" marker work as before; in `medium` the Download_Panel is always visible (criterion 7.6). |
| Scene editor and Editing_Session | The Hidden_Side_Panel stays mounted, so `SceneTextEditor` keeps its draft, `onEditingChange` keeps `editing` true, the Update_Prompt "Reload" stays disabled, and the Tool_Gate reports `editing` (criterion 10.1). |
| Reveal | `revealInScrollRegion` and `onEditorReveal` read the closest `[data-scroll-region]`; the side Panels keep theirs, so reveal works in the Side_View (criterion 10.3). An inert Panel cannot receive focus, so nothing is revealed in the Hidden_Side_Panel. |
| WebMCP ToolHost and Tool_Gate | No change. `select` dispatches `scene-selected` (side unchanged); `setText`, `clear`, `loadSample`, `setOverrides`, and `stopForEdit` dispatch no Panel_State event; handlers never move focus (criterion 10.4). The gate reads `editing`, `confirmationOpen`, `renderStatus`, and `presenterState`, none of which depends on the Side_View. |
| Help gate | No change. The Help_Dialog makes the App_Frame inert (Side_Switch included); closing it focuses the Help_Button in the App_Bar, so no `focus-entered` fires (criterion 10.6). |
| Presenter_Mode | No change. The App_Frame is inert while presenting; on close, focus returns to the Present_Button in the Preview_Panel, which is visible in every mode, so `focus-entered preview` leaves `side` unchanged (criteria 10.6, 10.7). |
| Replace_Confirmation | Opens and closes as today. The focus-return effect uses `focusReturnPanel`: in `medium`, focus lost to `body` or to the Hidden_Side_Panel goes to the Side_View heading (`sb-step-1` or `sb-scenes`); in `compact` and `wide` it is the Active_Panel heading, as before (criterion 10.5). |
| Launch_Intents | `launch-applied` also sets `side` (criteria 9.2, 9.3). The `new-transcript` focus still lands on the textarea, which is visible by then. |
| Saved_Work | Untouched: the Side_View, the Active_Panel, and the Layout_Mode are not saved (criterion 9.9). |
| Render_Job | The Side_Switch stays enabled (criterion 10.8). The Download tab badge and marker logic is unchanged. |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The prework found two groups of testable pure behaviour. Every Side_View criterion (9.1 to 9.8, 9.10) describes `side` as a function of the start transcript and the event history, so one model-based property over event sequences covers them, including the start value and each single-event rule; its second half checks that the rest of the Panel_State still behaves as the app-layout reducer did. The visibility criteria (7.5, 7.6, 9.11) and the focus target of 10.5 are views of one Panel_State, so one property checks them together. The Download tab percentage and marker (15.4, 15.5) stay covered by P70, which runs over the extended event generator. Everything else is a fixed-data component, CSS rule, or manual measurement.

### Property 119: Side_View model

*For any* Layout_Mode, any transcript string (including empty and whitespace-only strings), and any sequence of up to 40 Panel_State events drawn from all eight event kinds (`side-chosen` with either side Panel, `tab-activated` and `focus-entered` with any Panel, `launch-applied` with any intent, `scene-selected`, `render-progress`, `render-ended`, and `layout-changed` with any mode and any focused Panel or none), after every step of `panelReducer` starting from `initialPanelState(mode, transcript)`:

1. `state.side` is `'transcript'` or `'scenes'`, and equals a reference model that starts at `'transcript'` when `transcript.trim() === ''` and `'scenes'` otherwise, and on each event sets it to `p` for `side-chosen p`; to `p` for `tab-activated p` and `focus-entered p` when `p` is `'transcript'` or `'scenes'`; to `'transcript'` for `launch-applied new-transcript` and `'scenes'` for `launch-applied load-sample` and `share`; to `f` for `layout-changed` with mode `'medium'` and a focused Panel `f` that is `'transcript'` or `'scenes'`; and leaves it unchanged for every other event; and
2. `{ mode, active, newResult }` equals the state of a reference copy of the app-layout reducer (the transitions and `newResult` rule of P69 and P70, without `side`) run over the same sequence with every `side-chosen p` read as `tab-activated p`.

**Validates: Requirements 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10**

### Property 120: Panel visibility

*For any* reachable Panel_State (any mode, any Active_Panel, either Side_View, and a `newResult` that is true only when the Download_Panel is not visible):

1. `visiblePanels(s)` lists, in `PANELS` order, all four Panels when `s.mode` is `'wide'`; exactly `s.side`, `'preview'`, and `'download'` when it is `'medium'`; and exactly `s.active` when it is `'compact'`;
2. for every Panel `p`, `panelView(s, p).hidden` is true exactly when `p` is not in `visiblePanels(s)`; `panelView(s, p).tabpanel` is true exactly when the mode is `'compact'`, or the mode is `'medium'` and `p` is `'transcript'` or `'scenes'`; and `labelledBy` is `'tab'` in `'compact'`, `'side-tab'` for those two Panels in `'medium'`, and `'heading'` otherwise;
3. `downloadVisible(s)` equals `visiblePanels(s).includes('download')`; and
4. `focusReturnPanel(s)` is in `visiblePanels(s)`, and equals `s.side` in `'medium'` and `s.active` otherwise.

**Validates: Requirements 7.5, 7.6, 8.2, 9.11, 10.5**

## Error Handling

- **Total pure functions.** `panelReducer`, `visiblePanels`, `panelView`, `focusReturnPanel`, and `choiceLine` never throw. `choiceLine` treats a `sceneCount` of 0 or less, or a non-finite count, as empty and returns `EMPTY_CHOICE`; a count of exactly 1 uses the singular.
- **Unknown events.** `panelReducer` keeps its exhaustive `switch`; TypeScript rejects a missing case, and an unexpected runtime value cannot reach it through typed callers.
- **Focus targets that do not exist.** The focus-return and mode-change effects use `document.getElementById(…)?.focus()`, so a missing heading does nothing. Focus on an inert element fails silently in browsers, which is why the effects check `body` and `[data-panel][inert]` first.
- **No measurement.** Without `ResizeObserver` or layout (jsdom, first paint), `fit` is null, `lift` is 0, and the Player keeps its width-based fallback; the CSS then places the frame at the top of the region with no lift.
- **Text that does not fit.** Every row of the Download_Bar, the Preview_Header, the Transport_Row, and the Ratio_Button row uses `flex-wrap: wrap`; labels and the Choice_Line wrap between words (`overflow-wrap: break-word`), never truncate, and the containing Panels stay Scroll_Regions (criteria 2.4, 6.7, 12.4, 14.2, 16.6).
- **Unsupported video.** The Video Format_Toggle is disabled and described by the visible message; `effectiveFormat` still falls back to Subtitles, as today.
- **Render ends while the Download_Panel is hidden** (compact only): unchanged, the marker shows; in `medium` it never shows because the Download_Panel is always visible.

## Testing Strategy

Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each with the header `// Feature: scenebeat-compact-layout, Property N: <text>` and `// **Validates: Requirements …**`. Component tests use React Testing Library with fake `LayoutDeps`; WebMCP tests use `tests/manualModelContext.ts`. No test touches real browser APIs.

### New property tests

| File | Property | Notes |
|---|---|---|
| `tests/properties/p119-side-view-model.property.test.ts` | P119 | Uses `layoutModeArb`, `transcriptLikeArb`, and `panelEventsArb` (now with `side-chosen`). The reference for part 2 is a small copy of the pre-change transition table inside the test file. |
| `tests/properties/p120-panel-visibility.property.test.ts` | P120 | Uses `panelStateArb` (now with `side`). Reference sets written independently of the implementation. |

### Changes to shared generators (`tests/properties/arbitraries.ts`)

- `panelEventArb` gains `sidePanelIdArb.map((panel) => ({ type: 'side-chosen', panel }))`.
- `panelStateArb` gains `side: sidePanelIdArb`.
- New `sidePanelIdArb = fc.constantFrom('transcript', 'scenes')`.

P69 gains one case (`side-chosen` sets `active` to the panel) so its `switch` covers every event; its statement is otherwise unchanged. P70 runs unchanged over the extended generator.

### New unit and component tests

- `tests/panelState.test.ts`: a `side` column for each existing example; `side-chosen`; `focusReturnPanel` examples per mode; `toEqual` expectations include `side`.
- `tests/choiceLine.test.ts` (new): the four texts, the singular for 1 caption and 1 scene, and the empty text (criteria 4.1 to 4.4).
- `tests/SideSwitch.test.tsx` (new): `role="tablist"` named "Side panel", two tabs "Transcript" and "Scenes" with icons and no other text, `aria-selected`, `aria-controls`, distinct ids, roving `tabIndex`, Left/Right/Home/End focus and choose, click and Enter choose (criteria 8.1 to 8.6).
- `tests/ExportPanel.test.tsx`: new cases for the Format_Toggle names, descriptions, `title` tooltips, checked state, and icons; the visually hidden legend; the Subtitle_Switch visible texts "SRT" and "VTT", names, tooltips, its absence for Video and Storyboard, and the kept choice after switching away and back; each Choice_Line text; the unsupported Video toggle tooltip and description pointing at the visible message; the heading slot rendered first in the top row; during a fake render, the Render_Row (progress, percent, "Scene n / N", Cancel) and the message, no Download_Button, disabled toggles (criteria 2 to 5, 19.1).
- `tests/AspectRatioPicker.test.tsx`: the `buttons` variant keeps the four radio names and values, adds the `title` "label hint" on each option, sets `data-variant`, and sizes shapes within 16 px; the default is `cards` with no `title` (criteria 12.1 to 12.3, 12.7).
- `tests/Player.test.tsx`: the Present_Button `title` "Present" with the name "Present full screen"; `--sb-stage-lift` equals the region height minus the fitted height with a fake `ResizeObserver`, and `0px` without one.
- `tests/TabBar.test.tsx`: each tab holds an `svg[aria-hidden="true"]` before its label; names unchanged; the percent and the marker still inside the Download tab.
- `tests/App.layout.test.tsx` (medium, fake `LayoutDeps` at 1024x768): one `tablist` "Side panel"; the Hidden_Side_Panel inert and `aria-hidden` while mounted; Scenes is the start Side_View with the sample and Transcript after Clear and remount; the side tabpanel labelled by its switch option and the Preview and Download regions; the medium tab order (App_Bar, Side_Switch, Side_View if Transcript, Preview, Download, Side_View if Scenes) by document position; an open Inline_Editor and its draft surviving a switch to Transcript and back; no Tab_Bar in `medium`; no Side_Switch in `wide` and `compact`; `wide → compact → medium` with focus in the Transcript makes Transcript the Side_View; a compact tab choice carried into `medium`; the Compact_Ratio_Picker (`data-variant="buttons"`) in `medium` and `compact` and cards in `wide` (criteria 7, 8, 9, 10.1, 12.1, 12.2, 19.1).
- `tests/App.launch.test.tsx`: in `medium`, `?action=new` shows the Transcript side view and focuses the textarea; `?action=sample` and a share show Scenes; after a confirmed share while focus was in the textarea, focus lands on the "All scenes" heading (criteria 9.2, 9.3, 10.5).
- `tests/App.webmcp.test.tsx`: in `medium` with each Side_View, `select_scene` and `set_scene_text` return the same results as in `compact`, and neither the Side_View (`aria-selected` of the switch) nor `document.activeElement` changes; with an Inline_Editor open and the Transcript side view shown, a Write_Tool reports `editing` (criteria 10.1, 10.4, 19.3).
- `tests/App.help.test.tsx` and `tests/App.presenter.test.tsx`: in `medium` the Side_Switch is inside the inert App_Frame while the Help_Dialog or the Presentation_Surface is open, and the Side_View is the same after close; the Present_Button gets focus back (criteria 10.6, 10.7).
- `tests/App.persistence.test.tsx`: after a Side_Switch change the saved value is byte-equal to the value before it (criterion 9.9).

### CSS rule tests (with `tests/cssRules.ts`)

- `tests/layoutCss.test.ts`: the medium template `340px minmax(0, 1fr)` with areas `'switch main' 'side main'`; both side Panels in `side`; the Download limit `max(var(--sb-download-min), 40%)` in `medium`; no media or container query contains 560, 768, 1279, or 1280 in the whole file (criterion 1.2); `--sb-preview-need` and `--sb-transcript-need` gone; the Coarse_Pointer 44 px minimums of the Format_Toggles, Subtitle segments, Download_Button, Cancel, Ratio_Buttons, Side_Switch options, transport buttons, and tabs (criterion 16.2); no transition or animation on `.sb-side-switch` and its options (criterion 8.7); the `width < 34rem` Preview_Header rule; font sizes of the new blocks in `rem` (criterion 16.7).
- `tests/presenterCss.test.ts`: the Present aside rules become the `wide`-scoped `@container sb-player (max-width: 519.98px)` rule and the `width < 22rem` icon-only rule.
- A contrast test (`tests/compactLayoutContrast.test.ts`, new) computes with `contrastRatio` the pairs of the visual specification: Choice_Line muted on surface, icons ink on surface-2, checked accent on soft over surface, Side_Switch and Tab_Icon colours, and the badge (criteria 4.6, 15.7, 16.5).

### Existing tests that change (selectors and layout expectations this spec replaces, Requirement 20)

| Test | Change | Replaced criterion |
|---|---|---|
| `App.layout.test.tsx` "shows no tablist and no inert Panel in %s" | `wide` only; `medium` gets the new Side_Switch case | app-layout 4.5 (medium part) |
| `App.layout.test.tsx` "medium: Panels are regions named by their headings" | Preview and Download stay regions; the Side_View is a tabpanel | app-layout 4.5, 11.5 (medium) |
| `layoutCss.test.ts` "two-column grid with each column at least 320px (medium)", "sizes the medium Transcript row …", "limits the Download_Panel height only in medium", "declares the four Panel minimums …" | New template, no Transcript row, 40% limit, two minimums | app-layout 4.2, 4.3, 4.4, 4.7 (medium) |
| `layoutCss.test.ts` "… the 520px container rule stacks the format options" | Removed; replaced by Download_Bar rules | app-layout 4.10 |
| `layoutCss.test.ts` "switches to two columns with the Ratio_Platforms shown below 26rem" | Selector scoped to `[data-variant='cards']` | app-layout 16 (medium and compact) |
| `presenterCss.test.ts` "aside on its own centred row in compact" and "below 520 px" | Compact rule removed; 520 rule scoped to `wide` | presenter-mode 1.6 (medium and compact) |
| `ExportPanel.test.tsx` "shows the video info line with ratio and length" | Text `"<ratio> · <seconds> seconds · no sound"` | edit-export 9.4 (visual form) |
| `ExportPanel.test.tsx` "shows progress, locks controls, …" | Expects no Download_Button during the render; it returns after | edit-export 9.1 (visual form) |
| `App.test.tsx` "disables input, editors, picker, format choice, Download, and Player controls until cancelled" | Expects no "Download video" button during the render (Render_Row in its place) and an enabled one after Cancel | edit-export 9.1 (visual form) |
| `appStates.test.ts` `TABLE.N3` and the `download-panel` guide mapping | N3 steps for the compact Scenes tab with the quote row selected; `download-panel` uses the wide Download panel steps | install-showcase 2.2 (N3), help-guide 9.1 |
| `guideImages.test.ts` | New sizes and alt text of `download-panel` and `scene-editing` | help-guide 9.1 |
| `tests/properties/p69-panel-transitions.property.test.ts` | One `side-chosen` case | — |

Tests that render `<App />` without a `layout` prop now run in the Wide_Layout (default 1280x800) and need no change.

### Manual Chrome check (criterion 19.6, added to the README)

1. **Sizes.** With the sample loaded and no notices, at 1280x720, 1440x900, 1024x700, 1024x768, 1080x802, 768x1024, 390x844, 360x780, and 320x568, measure in the Elements panel: the Download_Panel border box for Video, Subtitles, and Storyboard (≤ 136 px with a mouse, ≤ 188 px with touch emulation, ≤ 168 px during a render, for content boxes of at least 340 px); the Storyboard_List Scroll_Region (≥ 340 px at 1280x720, ≥ 500 px at 1440x900, ≥ 400 px at 1024x700 with Scenes shown); the Stage_Frame for all four shapes against criteria 11.1 to 11.3; the Preview_Panel and Download_Panel `scrollHeight` equal to `clientHeight` at every medium size; the Transcript buttons and saved note unclipped; the Compact_Ratio_Picker row (≤ 52 px, one row from 360 px); the Transport_Row (one row ≤ 56 px from 360 px); at 390x844 with touch emulation the stage top within 120 px of the Preview content top for each shape. Record any value that differs from the tables above by more than 8 px and correct the tables.
2. **Coarse pointer.** With device emulation, every control of criterion 16.2 is at least 44 × 44 px; the Side_Switch options are at least 44 px tall.
3. **200% text.** At a 32 px root font size, every control of the Download_Bar, the Side_Switch, the Compact_Ratio_Picker, the Transport_Row, and the Tab_Bar is reachable by scrolling its Panel, with no horizontal scroll and the root at scroll offset 0.
4. **Reduced motion.** The Side_Switch, Format_Toggles, and Tab_Bar change instantly; the Preview fades as before.
5. **Screen reader.** VoiceOver (macOS and iOS) or NVDA: the Side_Switch reads "Side panel, tab list" with "Transcript, tab, selected, 1 of 2"; the Format_Toggles read "What do you want to download?" with each name and description; the Subtitle segments read their full names; the Ratio_Buttons read "16:9 Landscape · YouTube"; Present reads "Present full screen".
6. **Keyboard only.** In each Layout_Mode the tab order follows criterion 7.8 in `medium` and app-layout criterion 10.6 elsewhere; arrow keys move within the Side_Switch, the Tab_Bar, the Format_Toggles, the Subtitle_Switch, and the Ratio_Buttons; focus outlines are not cut at Panel edges.
7. **Editing across the switch.** Open the Inline_Editor of scene 2 in `medium`, type, switch to Transcript and back: the draft is there; the Update_Prompt "Reload" stays disabled meanwhile.

## Follow-on Updates

### Help guide copy (`src/content/guide.ts`, criteria 17.1 to 17.6)

- `getting-started`: the medium bullet becomes "Medium windows show the Preview with Download below it, and a side column that switches between Transcript and Scenes with the " `ui('Transcript')` " and " `ui('Scenes')` " switch." The wide and compact bullets stay.
- `exporting`: the lead stays; new bullets: choose a file type with the `ui('Video')`, `ui('Subtitles')`, and `ui('Storyboard (JSON)')` buttons (point at a button to see what it makes); the line next to the download button says what you get, for example `code('16:9 · 42.5 seconds · no sound')`; for subtitles choose `ui('SRT')` (the default) or `ui('VTT')`; while a video renders, the progress bar, the percentage, the scene number, and `ui('Cancel')` replace the download button. The existing `ui('SRT (works almost everywhere)')` and `ui('WebVTT (web players and YouTube)')` mentions are replaced by the visible names "SRT" and "VTT"; all cited names stay string literals in `src/` (`'SRT'`, `'VTT'`, the format labels).
- `video-shapes`: a bullet "On medium and small screens the shapes are small buttons. Point at one, or press and hold it, to see what the shape is for in its tooltip."
- `presenting`: a bullet "On small screens " `ui('Present')` " shows only its icon."
- `keyboard-shortcuts`: two rows `[['Side panel switch'], ['Other option'], [ArrowLeft, ArrowRight]]` and `[['Side panel switch'], ['First or last option'], [Home, End]]`, after the Tab bar rows.
- `checkGuide` and `tests/guideContent.test.ts` keep passing; the "every UI name is a string literal" test covers the new names.

### Guide images (`src/content/guideImages.ts`, `scripts/screenshots/guideLayouts.ts`, criteria 17.7, 17.8)

- `download-panel`: captures `{ layout: 'wide', ratio: '16:9', panel: 'download', capture: 'panel' }`; size 764 × 236 (the 382 × 118 CSS px panel at dpr 2, one tile at scale 1, display 382 × 118); alt "The Download panel on a desktop screen: the Video, Subtitles, and Storyboard (JSON) buttons, a line saying what the video will be, and the Download video button."; caption "Pick a file type, check the line beside the button, then download. Everything is made in your browser."
- `scene-editing`: the wide Scenes_Panel grows from 382 × 271 to about 382 × 590 CSS px, so the tile becomes 760 × 1174 (contain fill ≈ 0.999).
- `PANEL_CSS`: scenes `{ 382, 590 }`, download `{ 382, 118 }`; `STAGE_CSS`: 9:16 `{ 256, 456 }`, 4:5 `{ 365, 456 }`; `PLAYER_CSS` stays `{ 428, 540 }` (the Preview_Header is unchanged in `wide`, and the region absorbs the shorter Play button).
- The final heights come from a dry run (`pnpm render:screenshots --set guide --guide-out-dir /tmp/guide`); the definition, the tiles, and `tests/guideImages.test.ts` take the measured sizes, rounded to even pixels. Budget estimate from the current bytes per pixel: `download-panel` about 30 KB (was 72 KB), `scene-editing` about 190 KB (was 87 KB), set about 1.81 MiB (≤ 2 MiB).

### Showcase (`src/pwa/showcase.ts`, criteria 18.1 to 18.5)

- W4 label: "The Download panel on desktop: video, subtitle, and storyboard JSON buttons below the scene list".
- N3 App_State: `{ layout: 'compact', ratio: '9:16', panel: 'scenes', select: 'quote', capture: 'frame' }`. Selecting the first quote row (scene 3) shows the Current_Scene with its edit button (no reset button, since the row is not edited), so N3 does not repeat N2 (the Scenes tab scrolled to the top with no selection). Label: "The Scenes tab on a phone with a quote scene selected; transcript and scene edits stay on this device and work offline". Headline "Works offline. Nothing uploaded." and Subline "Install it, and your transcript never leaves your phone." stay; they still fit and match.
- Re-render both sets with `pnpm build && pnpm render:screenshots`, then commit `public/screenshots/` and `public/guide/` with the source change; `pnpm check:pwa` passes.

### README (criterion 19.8)

The "Single-screen layout" table row for Medium, the "Video shapes" and "Video export" sections (Download buttons, Choice_Line, SRT | VTT), the "Presenting" note on the icon-only button, and the manual layout checklist items 1a, 1b, 3a, and 3b (new numbers from the tables above, plus the manual check of this design).

### Steering (criterion 19.7)

- `product.md`: item 8's layout description (preview-first Medium_Layout with the Side_Switch, the Download_Bar, the Compact_Ratio_Picker, the one-row Transport_Row, the Tab_Icons) and scope lines for `scenebeat-compact-layout` (in scope, and its exclusions from requirement 20.4).
- `tech.md`: P119 and P120 are `scenebeat-compact-layout`, next free P121; `choiceLine` in the core module list; `defaultLayoutDeps()` is a fixed 1280x800 viewport (the Wide_Layout).
- `structure.md`: the spec directory; `src/core/choiceLine.ts`; `SideSwitch.tsx`; the changed `panelState.ts` exports; `src/layout/deps.ts` default; the new tests (`choiceLine`, `SideSwitch`, `compactLayoutContrast`, `p119`, `p120`); the next free property number P121.
