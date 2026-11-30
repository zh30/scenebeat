# Design Document: scenebeat-app-layout

## Overview

This design turns SceneBeat's scrolling page into a single-screen app. The Root_Document is locked to the viewport and never scrolls; the App_Frame fills the Visible_Area; the four existing sections become Panels arranged in three columns (Wide_Layout), two columns (Medium_Layout), or one Panel at a time behind a bottom Tab_Bar (Compact_Layout). Long content scrolls inside Scroll_Regions, and the Player stage is fitted to both the width and the height of its region.

It extends `scenebeat-mvp`, `scenebeat-edit-export`, and `scenebeat-pwa`. No core logic, storyboard, subtitle, video, Saved_Work, manifest, or service worker behaviour changes. Every change is in where and at what size existing UI is drawn, plus the Tab_Bar.

The design keeps the existing layering:

- **Pure logic in `src/core/`**: `layoutMode.ts` (Layout_Selector), `stageFit.ts` (Stage_Fitter), `panelState.ts` (Panel_State reducer), `viewportFit.ts` (On_Screen_Keyboard detection and frame offsets), `reveal.ts` (scroll offset that brings an element into view inside a Scroll_Region). Deterministic, no DOM, no React. These carry the correctness properties P66 to P72.
- **Browser layer in `src/layout/`** (new): window size, `visualViewport`, root scroll position and reset, and animation frames arrive through an injected `LayoutDeps` object, the same pattern as `PwaDeps` and `RenderDeps`. Only `src/layout/browserDeps.ts` touches the real globals, and only `src/main.tsx` imports it.
- **UI in `src/components/`**: new `AppBar`, `AppPanel`, `TabBar`; changed `App`, `Player`, `StoryboardList` (no `max-height`), `TranscriptInput` (no resize handle), `NoticeArea` (forwards a ref so its height can be measured).
- **Styles**: plain CSS in `src/styles/app.css`, driven by `data-layout` and `data-keyboard` attributes on the App_Frame. No breakpoint is duplicated in CSS media queries; the Layout_Selector is the single source of the thresholds.

**Amendment (manual Chrome check).** Two follow-up fixes change this design. (1) The column heights in the Wide_Layout and the Medium_Layout follow content needs instead of fixed halves: the Medium_Layout left column gives the Transcript_Panel at least its Transcript_Need (Req 4.4), and the Download_Panel is limited so the Preview_Panel keeps its Preview_Need (Req 4.3, Requirement 15). (2) The Aspect_Ratio picker shows one row of compact Ratio_Options from a 26rem Panel width, with the Ratio_Kind in full and the Ratio_Platforms visually hidden but still named, and two rows of cards below that (Requirement 16). See "Amendment: column heights and Ratio_Options" under "Styling". Neither adds a property; P66 to P72 are unchanged.

**Amendment (wide column widths).** A third follow-up changes the Wide_Layout column proportion from 1 : 1.5 : 1 to 1 : 1.4 : 1.2 and the minimums from 320 / 440 / 320 px to 320 / 470 / 362 px, so that the Scenes list is at least 384 px wide inside its padding at 1440x900 (Req 4.7 to 4.9). See "Wide column widths" under "Grid placement per Layout_Mode". No property changes. The full-width amendment below replaces this proportion.

**Amendment (full-width Wide_Layout).** A fourth change, requested by the user, makes the Wide_Layout fill the screen: `.sb-panels` loses its 1600 px maximum width in `wide`, the side columns get fixed ranges (Transcript 320 to 360 px, Scenes 362 to 434 px), and the centre column (Preview above Download) takes the rest with `minmax(470px, 1fr)`. The Download_Panel content is capped at 45rem and aligned to the start (Req 2.3, 4.7 to 4.10). This replaces the 1 : 1.4 : 1.2 proportion of the previous amendment and its expectation of a 424 px Scenes list from 1600 px. The Medium_Layout and the Compact_Layout do not change. No property changes; P76 stays the next free number.

**Amendment (full-height Preview in the Wide_Layout).** A fifth change, requested by the user ("the picture should be bigger; move Download elsewhere, for example to the right"), changes only the Wide_Layout: the centre column holds only the Preview_Panel at the full Panel area height, and the right column stacks the Scenes_Panel (top, flexible) over the Download_Panel (bottom, content height up to 60% of the Panel area). `.sb-column` becomes `display: contents` in `wide`, as in `compact`, and the Panels are placed with grid areas; the markup and the document order do not change. The Preview_Need-based Download limit now applies only in `medium`, and the 45rem Download content cap is removed (Req 4.1, 4.3, 4.10 to 4.13, 10.6). Column widths are unchanged. See "Wide column heights (full-height Preview)" under "Grid placement per Layout_Mode". No property changes; P76 stays the next free number.

### Decisions

| Decision | Choice | Reason |
|---|---|---|
| Breakpoints | `compact` below 768 px wide, `medium` 768 to 1279, `wide` from 1280; `medium` and `wide` also need a height of at least 560 px (Req 3) | Conventional values (Tailwind `md` = 768, `xl` = 1280; Bootstrap `md` = 768). The height gate keeps landscape phones (844x390) on the Tab_Bar layout. Confirmed by the user. |
| Column minimum widths | `medium`: two columns of at least 320 px each. `wide` (amended twice): Transcript column 320 to 360 px, centre column at least 470 px, Scenes column 362 to 434 px; the side columns grow to their maximums first and the centre column takes all remaining width (Req 4.7, 4.8) | At 768 px with 16 px frame padding on each side and a 16 px gap, two columns get (768 − 32 − 16) / 2 = 360 px each, which leaves 40 px of slack above the 320 px minimum. At 1280 px with 24 px padding and two 20 px gaps, 1192 px are available for 320 + 470 + 362 = 1152 px of minimums (40 px of slack). 470 px is the Preview_Panel border box that gives a 428 px content box (470 − 2 × 21), which keeps the Ratio_Options in one row (26rem = 416 px, Req 16.1) and a 16:9 stage 240 px tall (428 × 9 / 16 = 240.75). 362 px gives the Scenes_Panel the 320 px content width of scene-list Req 11.2. 320 px is the narrowest width the existing Panel content already supports (Req 6.9 and the 520 px phone rules in `app.css`). The breakpoints stay as the user chose; only the minimums were sized to fit them. The maximums (360 and 434 px) come from the user's request for fixed side columns: 434 px gives the Scenes list the 384 px an unedited selected row needs (scene-list Req 5.12), and 360 px keeps the Transcript column close to its previous 328 to 376 px at 1280 to 1440 px. See "Wide column widths". |
| Full-width Wide_Layout (amendment) | `.sb-app[data-layout='wide'] .sb-panels { max-width: none; }`; the base `.sb-panels` rule keeps `max-width: 1600px` and `margin-inline: auto` | The user asked for the whole screen in `wide`. Removing the cap only in the `wide` rule keeps the `compact` layout unchanged on short, very wide windows (for example 1920x500, where one Panel stays capped at 1600 px and centred); the Medium_Layout never reaches 1600 px. Frame padding and the Safe_Area_Insets stay. |
| Download content on wide screens (amendment, replaced) | Was `.sb-app[data-layout='wide'] .sb-export-panel { max-width: 45rem; }`, aligned to the start of the Panel. Removed by the full-height Preview amendment | The cap was for the centre column, which reaches 1678 px at 2560 px. In the right column the Download_Panel content box is 340 to 392 px, below 45rem at any root font size of 16 px or less, and below the 520 px container rule that stacks the format cards, so the rule would do nothing. Removing it keeps one fewer `wide` override. |
| Full-height Preview (amendment) | `wide` only: `.sb-column { display: contents; }`; `.sb-panels` areas `'transcript preview scenes' 'transcript preview download'`, rows `minmax(var(--sb-scenes-min), 1fr) fit-content(max(var(--sb-download-min), min(60%, 100% - var(--sb-gap) - var(--sb-scenes-min))))`; Preview and Download get `grid-area: preview` and `grid-area: download`; the Preview_Need-based Download `max-height` moves from `:not([data-layout='compact'])` to `[data-layout='medium']` | The user chose this arrangement. `display: contents` on the existing wrapper is what `compact` already does, so the markup, the document order, `AppPanel`, and every DOM test stay as they are. The Download row is a `fit-content()` track: it takes the Download_Panel's content height up to the limit, and the Scenes row (`1fr`) takes the rest. The Transcript_Panel and the Preview_Panel span both rows and cross the flexible track, so (CSS Grid track sizing, "spanning items crossing flexible tracks") they never size the `fit-content()` row; both have `min-height: 0`. The limit reuses the medium pattern: `100% − gap − Scenes_Minimum` keeps the Scenes_Panel at least 13rem, and `max(Download_Minimum, …)` keeps the Download heading, the format legend, and the first format card visible. 60% instead of 55%: at 1440x900 the idle Download content (about 478 px) fits in 60% (497 px) but its Download button would be cut by about 23 px at 55% (455 px); at 1280x800 neither fits (content about 496 px; it would need 68%), and the Download_Panel scrolls about 60 px. A Download_Panel above the Scenes_Panel was rejected by the user. A `max-height` on the Download_Panel was rejected because a percentage height inside a content-sized row has nothing definite to resolve against. |
| Where the Layout_Mode is decided | In JavaScript (`selectLayout` from `window.innerWidth`/`innerHeight`), written to `data-layout` on the App_Frame; CSS selects on the attribute | The Tab_Bar, `role="tabpanel"`, and `inert` need the mode in React anyway. One source of thresholds avoids CSS and JS disagreeing at the boundary. `matchMedia` with three queries was considered; resize events give the size directly and are needed for `visualViewport` anyway. |
| Layout_Mode lives in Panel_State | `PanelState.mode` is updated by the `layout-changed` event in the same reducer step that may change the Active_Panel | Switching to `compact` with focus inside a Panel must make that Panel active in the same commit that marks the others `inert`; otherwise the browser blurs the focused element (Req 3.6). |
| Hidden Panels in `compact` | All four Panels stay mounted in one grid cell; inactive ones get the `inert` attribute, `aria-hidden="true"`, and `visibility: hidden` | `display: none` (or the `hidden` attribute) would reset the scroll positions of Scroll_Regions and the Player's measured size. `visibility: hidden` keeps layout boxes, so scroll positions, an open Scene_Editor, and render progress survive (Req 5.6). `inert` removes them from the tab order. `@types/react` 18 has no `inert` prop, so `AppPanel` sets the attribute in a layout effect with `toggleAttribute`. |
| One document order | DOM order is App_Bar, Transcript_Panel, column wrapper (Preview_Panel, Download_Panel), Scenes_Panel, Tab_Bar in every mode; CSS grid places them | Re-ordering DOM nodes on a mode change would blur focus and can reset scroll offsets. Tab order follows the step order (Req 10.6). In `medium` it reads Transcript, Preview, Download, Scenes while the visual left column is Transcript over Scenes; in `wide` (since the full-height Preview amendment) focus goes from the Preview_Panel to the Download_Panel at the bottom right, then up to the Scenes_Panel. Step order is a meaningful order under WCAG 2.4.3, and the Scenes_Panel has no step number, so the document order is kept rather than reordered per mode. |
| Level-1 heading | A visually hidden `h1` with the title text in the App_Bar; the visible title at the top of the Transcript_Panel is a `<p aria-hidden="true">` | The App_Bar is never hidden, so exactly one `h1` is exposed in every mode, even when the Transcript_Panel is inactive (Req 2.7, 2.8). |
| On_Screen_Keyboard | Detected from `visualViewport` (`layoutHeight − visualHeight × scale ≥ 120` while a text field has focus); the App_Frame height shrinks by that inset and is translated by `visualViewport.offsetTop` | Chrome on Android (since 108), Firefox on Android (since 132), and iOS Safari resize only the visual viewport when the keyboard opens ([Chrome blog](https://developer.chrome.com/blog/viewport-resize-behavior), [HTMHell](https://www.htmhell.dev/adventcalendar/2024/4/)). Multiplying by `scale` keeps pinch-zoom from looking like a keyboard. `interactive-widget=resizes-content` in the viewport meta was considered; Safari does not support it, and it would change the viewport tag that the `scenebeat-pwa` tests pin, so one `visualViewport` code path is used for all browsers. |
| Root scroll lock | CSS (`overflow: hidden` on `html`, `overflow: clip` on `body` and `#root`, `overscroll-behavior: none` on all three) plus a reset hook that scrolls the root back to 0 in the next animation frame | `overflow: hidden` stops user scrolling, but focus and `scrollIntoView` can still scroll a hidden root. The reset covers that (Req 1.7). |
| Player fit | `fitStage` gives the Stage_Frame an explicit pixel size from the Stage_Region's measured width and height; the stage scale still comes from the screen's measured `clientWidth` | The existing scaling path (and its tests) stays as it is; only the frame size source changes. With no measurement (jsdom, or before first layout) the Player falls back to today's width-based CSS. |
| Element sizes | `ResizeObserver`, guarded with `typeof ResizeObserver === 'function'`, as `Player.useElementWidth` already does | ResizeObserver delivers sizes after layout and before paint, so the frame is resized before the next frame (Req 7.5). Tests install a fake ResizeObserver or rely on the fallback. |
| Mode change timing | The viewport listener dispatches `layout-changed` inside `flushSync` | Resize is not a discrete event in React 18, so without `flushSync` the new mode could paint one frame late (Req 2.10). |
| Column heights (amendment) | CSS only: four custom properties on `.sb-app` (`--sb-preview-need`, `--sb-transcript-need`, `--sb-scenes-min`, `--sb-download-min`); the Medium_Layout rows become `minmax(min(Transcript_Need, rest), 1fr) minmax(0, 1fr)` and the Download_Panel gets `max-height: max(Download_Minimum, min(50%, 100% − gap − Preview_Need))` | The measured problem was equal rows on the left and a 50% Download cap on the right. The right column was already an independent flex column (`.sb-column` spans both grid rows), so its fix is the Download limit, not new columns. A wrapper element per column was rejected: it would put the Scenes_Panel before the Preview_Panel in the document and break the step tab order (Req 10.6) and the DOM order test. `minmax(min-content, 1fr)` was rejected because it cannot also protect the Scenes_Panel on short windows (at 560 px tall it would leave the Scenes_Panel about 11 px). Measuring the Panels in JavaScript was rejected because the Preview size would feed back into the stage fit. The constants are derived from the CSS and the Chrome measurements in the budget table; a wrong constant only moves height between Panels that all scroll. |
| Ratio_Options (amendment) | Four across in a compact two-line option (shape and label, then the Ratio_Kind) from a Preview_Panel content width of 26rem, two rows of cards below; the hint is split into `.sb-ratio__kind` and `.sb-ratio__platforms` in `AspectRatioPicker`, derived from `ASPECT_RATIOS` | Removes the ellipsis (Req 16.3) and saves about 80 px of height in the Medium_Layout (Req 15). Splitting the existing hint keeps the accessible names and the visible text identical, so `src/core/aspectRatio.ts`, the existing picker tests, and the `radio(/^9:16/)` lookups in the App tests are untouched. The platform list (up to about 210 px wide) cannot fit in a 105 to 150 px option, so it is visually hidden there rather than wrapped onto three lines. |

## Architecture

```mermaid
flowchart TB
  MAIN["src/main.tsx<br/>createBrowserPwaDeps(), createBrowserLayoutDeps()"] --> APP["App"]
  subgraph LAYOUT["src/layout/ (browser APIs injected)"]
    LD["deps.ts<br/>LayoutDeps, defaultLayoutDeps()"]
    BD["browserDeps.ts<br/>window, visualViewport, rAF"]
    UV["useViewport.ts<br/>mode + keyboard + CSS vars"]
    UR["useRootScrollLock.ts"]
    UE["useElementSize.ts"]
  end
  subgraph CORE["src/core/ (pure)"]
    LM["layoutMode.ts<br/>selectLayout"]
    SF["stageFit.ts<br/>fitStage"]
    PS["panelState.ts<br/>panelReducer"]
    VF["viewportFit.ts<br/>fitViewport"]
    RV["reveal.ts<br/>revealScrollTop"]
    AR["aspectRatio.ts (existing)"]
  end
  APP --> UV & UR
  UV --> LM & VF
  APP --> PS
  APP --> UI["AppBar, AppPanel ×4, TabBar,<br/>NoticeArea, ConfirmReplaceDialog"]
  UI --> PL["Player"] --> UE
  PL --> SF --> AR
  APP -. scene editor open / validation .-> RV
  BD --> LD
```

### Frame structure

```mermaid
flowchart TB
  ROOT["#root (viewport size, overflow clip)"]
  ROOT --> FRAME[".sb-app  data-layout data-keyboard<br/>(App_Frame, grid rows: bar · ios row · panels · tabs)"]
  ROOT --> NA[".sb-notice-area (Overlay, fixed)"]
  ROOT --> DLG["ConfirmReplaceDialog (Overlay)"]
  FRAME --> BAR["AppBar: brand, visually hidden h1, Install_UI"]
  FRAME --> IOS["iOS install row (only for ios-instructions)"]
  FRAME --> PANELS[".sb-panels (grid)"]
  PANELS --> T["AppPanel transcript"]
  PANELS --> COL[".sb-column (display: contents in wide and compact)"]
  COL --> P["AppPanel preview"]
  COL --> D["AppPanel download"]
  PANELS --> S["AppPanel scenes"]
  FRAME --> TABS["TabBar (compact only)"]
```

### Grid placement per Layout_Mode

| Mode | `.sb-panels` columns | Areas | Centre wrapper `.sb-column` |
|---|---|---|---|
| `wide` | `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` (amended twice; was `minmax(320px, 1fr) minmax(470px, 1.4fr) minmax(362px, 1.2fr)`, before that `minmax(320px, 1fr) minmax(440px, 1.5fr) minmax(320px, 1fr)`), `max-width: none` (amended; was a 1600 px max content width, centred), so the Panels fill the App_Frame inside its padding and safe areas; rows (full-height Preview amendment) `minmax(var(--sb-scenes-min), 1fr) fit-content(max(var(--sb-download-min), min(60%, 100% - var(--sb-gap) - var(--sb-scenes-min))))` (was one `minmax(0, 1fr)` row) | `"transcript preview scenes" "transcript preview download"` (amended; was `"transcript centre scenes"`) | `display: contents` (amended); Preview `grid-area: preview`, Download `grid-area: download`, no Download `max-height`. Was a flex column with Preview `flex: 1 1 auto` and Download limited by `--sb-preview-need` |
| `medium` | `minmax(320px, 1fr) minmax(320px, 1fr)`; rows `minmax(min(var(--sb-transcript-need), 100% - var(--sb-gap) - var(--sb-scenes-min)), 1fr) minmax(0, 1fr)` (amended; was two `minmax(0, 1fr)` rows) | `"transcript centre" "scenes centre"` | Flex column spanning both rows: Preview `flex: 1 1 auto; min-height: 0`, Download `flex: 0 0 auto; max-height: max(var(--sb-download-min), min(50%, 100% - var(--sb-gap) - var(--sb-preview-need)))` (amended; was `max-height: 50%`; selector `.sb-app[data-layout='medium']` since the full-height Preview amendment) |
| `compact` | `minmax(0, 1fr)`; one row `minmax(0, 1fr)` | Every Panel in area `panel` | `display: contents` |

#### Wide column widths

Added after a Chrome measurement at 1440x900: with 1 : 1.5 : 1 the Scenes `.sb-list__rows` was 344 px (336 px content box), so the selected row's actions did not fit the first line (384 px needed for an unedited row, 424 px for an edited one, scene-list Req 5.11, 5.12) and the Current_Scene's row was 98 px tall. The first fix was the proportion 1 : 1.4 : 1.2. Amended again for the full-width Wide_Layout: the side columns have fixed ranges and the centre column takes the rest. Req 4.7 to 4.10.

Offsets from `app.css`: each Panel has a 1 px border and 20 px inline padding, so its content box is the border box minus 42 px (the Preview_Panel container for the Ratio_Options is that content box). `.sb-list__rows` adds 4 px inline padding on each side inside the Scenes_Panel, so the Scene_List_Width is the Scenes column minus 42 − 8 = 50 px. The Wide_Layout column area is the viewport width, minus 2 × 24 px frame padding, minus 2 × 20 px gaps, with no cap.

Track sizing with `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` (CSS Grid "maximize tracks" before "expand flexible tracks"): every track starts at its minimum (1152 px in total). Free width above that goes to the two side tracks in equal shares until each reaches its maximum; the `1fr` centre track then takes everything left. The side tracks reach 360 and 434 px when the column area is 360 + 470 + 434 = 1264 px, that is at a 1352 px viewport. From there every extra pixel goes to the centre column.

Measured in Chrome (border boxes, user-approved option A):

| Viewport | Columns area | Transcript | Centre (Preview content box) | Scenes (Scene_List_Width) | Download content (full-height Preview amendment: right column) | Checks |
|---|---|---|---|---|---|---|
| 1280 | 1192 | 340 | 470 (428) | 382 (332) | 340 (was 428) | minimums hold (1152 ≤ 1192); ratio picker in one row (428 ≥ 416); 16:9 stage at least 240.75 px tall; selected-row actions on the second line (332 < 384) |
| 1366 | 1278 | 360 | 484 (442) | 434 (384) | 392 (was 442) | side columns at their maximums; unedited selected row on one line |
| 1440 | 1352 | 360 | 558 (516) | 434 (384) | 392 (was 516) | same as 1366 (was 376 / 526 / 451, list 401) |
| 1600 | 1512 | 360 | 718 (676) | 434 (384) | 392 (was 676) | edited selected rows keep the second line (384 < 424; was 454) |
| 1920 | 1832 | 360 | 1038 (996) | 434 (384) | 392 (was 720, capped) | 16:9 stage limited by width since the full-height Preview amendment |
| 2560 | 2472 | 360 | 1678 (1636) | 434 (384) | 392 (was 720, capped) | 16:9 stage limited by width; 9:16, 1:1, and 4:5 limited by height, with empty space on their sides |

Consequences. The Scene_List_Width is 384 px from 1352 px, so an unedited selected row's actions share its first line there; an edited one needs 424 px and uses the second line at every `wide` width. This replaces the previous amendment's expectation of at least 424 px from 1600 px (Req 4.8). The Preview content is at least 428 px everywhere, so the Ratio_Options stay in one row (Req 16.1) and the Preview_Need, a height, is unchanged (Req 15). The Stage_Frame keeps fitting both the width and the height of its Stage_Region and stays centred (`fitStage`, Req 7). On wide, short screens it is height-limited: at 1920x1080, for example, the Stage_Region is a few hundred pixels tall (the Panel area height minus the Download_Panel and about 280 px of Preview controls), so a 16:9 frame is far narrower than the 996 px content and leaves empty space on its sides; this is accepted. The Ratio_Options stretch with the Preview_Panel (four equal columns), which this amendment leaves as it is. The Download_Panel stays under the Preview_Panel in the centre column and widens with it up to the 45rem content cap (Req 4.10); its height limit (Req 4.3) is unchanged, and a wider Panel only makes its content shorter. (Replaced by the full-height Preview amendment: the Download_Panel moves under the Scenes_Panel, the cap is removed, and the stage sizes are those of "Wide column heights (full-height Preview)".)

The previous template (1 : 1.4 : 1.2, capped at 1600 px) gave 328 / 470 / 394 at 1280, 376 / 526 / 451 at 1440, 420 / 588 / 504 at 1600, and 433 / 607 / 520 at 1920. The new template gives the Transcript_Panel 12 px more at 1280 and 16 px less at 1440, and the Scenes list 12 px less at 1280 and 17 px less at 1440, while every extra pixel above 1352 px goes to the Preview_Panel and the Download_Panel.

#### Wide column heights (full-height Preview)

Added for the full-height Preview amendment (Req 4.1, 4.10 to 4.13). Column widths are those of the table above. All values are at the default zoom and 16 px root font, with the sample loaded, no notice, and no iOS row; they are estimates from the CSS and the earlier Chrome measurements, to be confirmed with checklist item 1b.

Offsets. The Panel area height is the viewport height minus 72 px (8 px top and 12 px bottom frame padding, a 44 px App_Bar and its 8 px margin; see the height budget table). The Preview_Panel content other than the stage is about 280 px: 21 px top padding and border, the step 2 heading 28 + 16, the Aspect_Ratio picker in one row about 102 (legend 21 + 8, option 55, margin 14 — the picker is one row at every `wide` width because the Preview content box is at least 428 px), the progress bar 14 + 4, the controls 14 + 60, and 21 px bottom padding and border. So the Stage_Region is (centre − 42) wide and (viewport height − 72 − 280) tall, and `fitStage` returns the largest frame of the Aspect_Ratio inside it.

Stage_Frame sizes (width × height, CSS px; "before" is the centre column with the Download_Panel below the Preview_Panel):

| Viewport | Panel area | Stage_Region | 16:9 | 9:16 | 1:1 | 4:5 | 16:9 before | 9:16 before |
|---|---|---|---|---|---|---|---|---|
| 1280x800 | 728 | 428 × 448 | 428 × 241 (width) | 252 × 448 | 428 × 428 | 358 × 448 | 428 × 241 (Download 180) | 140 × 248 |
| 1440x900 | 828 | 516 × 548 | 516 × 290 (width) | 308 × 548 | 516 × 516 | 438 × 548 | 441 × 248 (Download 280) | 140 × 248 |
| 1920x1080 | 1008 | 996 × 728 | 996 × 560 (width) | 410 × 728 | 728 × 728 | 582 × 728 | ≈ 636 × 358 (Download ≈ 350) | ≈ 201 × 358 |
| 2560x1440 | 1368 | 1636 × 1088 | 1636 × 920 (width) | 612 × 1088 | 1088 × 1088 | 870 × 1088 | ≈ 1276 × 718 (Download ≈ 350) | ≈ 404 × 718 |
| 1280x560 (smallest wide) | 488 | 428 × 208 | 370 × 208 | 117 × 208 | 208 × 208 | 166 × 208 | 213 × 120, Preview scrolls (Download 160) | 68 × 120 |

At 1280x800 the 16:9 frame does not grow because it is limited by the 428 px width; every other shape grows by 80% or more. From 1440 px the 16:9 frame is limited by width at every common size, so the picture uses the whole centre column.

Right column (Download row = min(content, max(160, min(0.6 × area, area − 20 − 208))); Scenes = area − 20 − Download):

| Viewport | Download limit | Download content (video, idle) | Download_Panel | Scenes_Panel |
|---|---|---|---|---|
| 1280x800 | 437 | ≈ 496 (content box 340: the Video and Subtitles descriptions take two lines) | 437, scrolls ≈ 60 px to the Download button | 271 |
| 1440x900 | 497 | ≈ 478 | 478, no scroll | 330 |
| 1920x1080 | 605 | ≈ 478 | 478 | 510 |
| 2560x1440 | 821 | ≈ 478 | 478 | 870 |
| 1280x560 | 260 (Scenes_Minimum binds) | ≈ 496 | 260, scrolls | 208 |

Download content at a 392 px content box: 21 top padding and border, heading 28 + 14, format legend 21 + 10, three stacked cards 74 + 92 + 74 with two 10 px gaps (card: 28 padding, 24 label, 2 gap, 18 per description line, 2 border; the Subtitles description takes two lines), gap 16, details line 21, gap 16, Download button 50, 21 bottom padding and border = 478 px. With "Subtitles" chosen the SRT/WebVTT choice adds about 166 px (≈ 644 px; scrolls up to 1920x1080), and a render in progress adds about 200 px; the Download_Panel scrolls in both cases (Req 6.7). The format cards stack through the existing `@container (max-width: 520px)` rule, whose container is the Download_Panel (`container-type: inline-size` on `.sb-panel`); nothing in `ExportPanel` changes. The 200 px minimum width of the Download button and the two SRT/WebVTT pills (about 250 and 272 px) fit in 340 px.

Other checks:

- **Scene list.** The Scenes column width is unchanged, so the `@container sb-scenes` thresholds (24rem, 25rem, 26.5rem, 28rem on `.sb-list`) give the same row layouts. The list is shorter: about 271 px for the Panel at 1280x800 (heading, counts, and about 185 px of rows) instead of 728 px.
- **Download tab marker.** `downloadVisible` returns `true` for every non-`compact` mode, which stays correct: the Download_Panel is always shown in `wide`, now in the right column (Req 5.13).
- **Focus and reveal.** The document order is unchanged, so `focus-entered`, `panelOf`, the Replace_Confirmation focus return, and `revealScrollTop` (which reads the boxes of the Scroll_Region and the target) work as before. `display: contents` on `.sb-column` removes only its box; `.sb-column` has no focus, role, or scroll of its own.
- **Notices.** The Notice_Area is fixed at the bottom right and up to 380 px wide, so in `wide` it now covers the bottom of the Download_Panel instead of the bottom of the Scenes_Panel. The Download_Panel is a `.sb-scroll` with `--sb-notice-h` bottom padding, so its last controls scroll clear (Req 9.3). The Scenes list keeps its notice padding, which is harmless.
- **Stage fit.** The Stage_Region grows, `useElementSize` reports the new size, and `fitStage` refits before paint (Req 7.5). No feedback loop: the Preview_Panel height comes from the grid rows, not from its content.

### Event flow in the Compact_Layout

```mermaid
sequenceDiagram
  participant V as useViewport
  participant A as App
  participant R as panelReducer
  participant DOM as AppPanel / TabBar
  V->>A: viewport change (size, visualViewport)
  A->>R: layout-changed {mode, focusedPanel} (flushSync)
  R-->>A: {mode, active, newResult}
  A->>DOM: data-layout, inert on inactive Panels, Tab_Bar
  Note over A,R: tab-activated, launch-applied, focus-entered,<br/>render-progress, render-ended, scene-selected
  A->>R: render-ended (renderStatus leaves 'rendering')
  R-->>DOM: newResult → "New result" marker on Download tab
```

## Components and Interfaces

All signatures are TypeScript. Existing types come from `src/core/aspectRatio.ts` (`AspectRatioId`, `getAspectRatio`) and `src/core/renderStatus.ts` (`RenderStatus`).

### `src/core/layoutMode.ts`

```ts
export type LayoutMode = 'wide' | 'medium' | 'compact';
export const MEDIUM_MIN_WIDTH = 768;
export const WIDE_MIN_WIDTH = 1280;
export const MULTI_COLUMN_MIN_HEIGHT = 560;

export interface ViewportSize { width: number; height: number }

/** Total: any number (including NaN, negative, Infinity) maps to exactly one mode. */
export function selectLayout(size: ViewportSize): LayoutMode;
```

### `src/core/stageFit.ts`

```ts
export const MIN_STAGE_HEIGHT = 120;

export interface RegionSize { width: number; height: number }
export interface StageFit {
  width: number;   // CSS px, not rounded
  height: number;  // CSS px, not rounded
  /** True when the largest fitting height was below MIN_STAGE_HEIGHT (Req 7.3). */
  raised: boolean;
}

/** Inputs below 1 px are treated as 1 px; the Player only calls it with measured sizes. */
export function fitStage(region: RegionSize, ratio: AspectRatioId): StageFit;
```

### `src/core/panelState.ts`

```ts
export type PanelId = 'transcript' | 'preview' | 'scenes' | 'download';
export const PANELS: readonly PanelId[] = ['transcript', 'preview', 'scenes', 'download'];
export const TAB_LABELS: Record<PanelId, string> = {
  transcript: 'Transcript', preview: 'Preview', scenes: 'Scenes', download: 'Download',
};

export interface PanelState {
  mode: LayoutMode;
  active: PanelId;      // meaningful for display only in 'compact'; tracked in every mode
  newResult: boolean;   // "New result" marker on the Download tab
}

export type PanelEvent =
  | { type: 'tab-activated'; panel: PanelId }
  | { type: 'launch-applied'; intent: 'new-transcript' | 'load-sample' | 'share' }
  | { type: 'scene-selected' }
  | { type: 'focus-entered'; panel: PanelId }
  | { type: 'render-progress' }
  | { type: 'render-ended' }
  | { type: 'layout-changed'; mode: LayoutMode; focusedPanel: PanelId | null };

export function initialPanelState(mode: LayoutMode, transcript: string): PanelState;
export function panelReducer(s: PanelState, e: PanelEvent): PanelState;

/** The Download_Panel counts as visible when it is active in 'compact', and always otherwise. */
export function downloadVisible(s: PanelState): boolean;

export interface DownloadTabBadge { percent: number | null; newResult: boolean }
/** `renderPercent` is the RenderProgress percent while rendering, else null. */
export function downloadTabBadge(s: PanelState, renderPercent: number | null): DownloadTabBadge;
```

### `src/core/viewportFit.ts`

```ts
export const KEYBOARD_MIN_INSET = 120;

export interface ViewportFitInput {
  layoutHeight: number;                                     // window.innerHeight
  visual: { height: number; offsetTop: number; scale: number } | null;  // window.visualViewport
  textFieldFocused: boolean;                                // textarea or text input has focus
}
export interface ViewportFit {
  keyboardOpen: boolean;
  keyboardInset: number;   // px subtracted from the App_Frame height; 0 when closed
  offsetTop: number;       // px the App_Frame is translated down; 0 when closed
}
export function fitViewport(i: ViewportFitInput): ViewportFit;
```

### `src/core/reveal.ts`

```ts
export const REVEAL_PADDING = 8;

export interface RegionBox { top: number; height: number; scrollTop: number; scrollHeight: number }  // viewport coords + scroll state
export interface TargetBox { top: number; height: number }                                           // viewport coords

/** New scrollTop for the region so the target is visible (Req 10.1). Clamped to [0, scrollHeight − height]. */
export function revealScrollTop(region: RegionBox, target: TargetBox, padding?: number): number;
```

### `src/layout/deps.ts`

```ts
export interface VisualViewportLike { height: number; offsetTop: number; scale: number }

export interface ViewportEnv {
  layoutSize(): ViewportSize;                       // innerWidth, innerHeight
  visualViewport(): VisualViewportLike | null;      // null when unsupported
  /** window resize, orientationchange, visualViewport resize and scroll; returns unsubscribe. */
  onViewportChange(f: () => void): () => void;
  rootScroll(): { x: number; y: number };           // scrollingElement offsets, window.scrollX/Y
  resetRootScroll(): void;                          // scrollingElement.scrollTo(0, 0); window.scrollTo(0, 0)
  /** window 'scroll' (passive); returns unsubscribe. */
  onRootScroll(f: () => void): () => void;
}

export interface FrameScheduler { request(f: () => void): number; cancel(id: number): void }

export interface LayoutDeps { viewport: ViewportEnv; frames: FrameScheduler }

/** Tests and the no-prop default: a fixed 1024x768 viewport (medium), no visualViewport, no events, setTimeout(0) frames. */
export function defaultLayoutDeps(): LayoutDeps;
```

The default size equals jsdom's default `innerWidth`/`innerHeight`, so every existing `App` test renders the Medium_Layout with all Panels visible and no Tab_Bar.

### `src/layout/browserDeps.ts`

`createBrowserLayoutDeps(): LayoutDeps` reads `window.innerWidth/innerHeight`, `window.visualViewport`, `document.scrollingElement`, and `requestAnimationFrame`. Imported only by `src/main.tsx`, which passes it to `App` as `layout`.

### Hooks (`src/layout/`)

```ts
// useViewport.ts: subscribes once; on every change computes selectLayout and fitViewport.
// Calls onModeChange(mode) (App dispatches layout-changed inside flushSync) when the mode differs,
// writes --sb-kb-inset and --sb-vv-top on frameRef directly, and returns keyboardOpen as state.
export function useViewport(
  viewport: ViewportEnv,
  frameRef: RefObject<HTMLElement>,
  opts: { mode: LayoutMode; onModeChange(mode: LayoutMode): void; textFieldFocused: boolean },
): { keyboardOpen: boolean };

// useRootScrollLock.ts: on root scroll or viewport change, if rootScroll() is non-zero and no
// frame is pending, request one frame and call resetRootScroll() (Req 1.7).
export function useRootScrollLock(viewport: ViewportEnv, frames: FrameScheduler): void;

// useElementSize.ts: content-box size via ResizeObserver; { width: 0, height: 0 } when unmeasured.
export function useElementSize(ref: RefObject<HTMLElement>): { width: number; height: number };
```

### UI components

| Component | Props | Behaviour |
|---|---|---|
| `AppBar` (new) | `children` (install slot) | `<header class="sb-appbar">`: brand mark, "SceneBeat", a visually hidden `<h1>` "Turn a transcript into an animated storyboard.", then the slot. In Window_Controls_Overlay it is the Title_Bar_Region (fixed in `titlebar-area-*`, `app-region: drag`, buttons `no-drag`), as today's `.sb-header`. At most 56 px tall otherwise. |
| `AppPanel` (new) | `panel: PanelId`, `mode`, `active: boolean`, `headingId`, `tabId`, `scroll: 'panel' \| 'inner'`, `children` | `<section data-panel={panel} class="sb-panel sb-panel--{panel}">`. In `compact`: `role="tabpanel"`, `id="sb-panel-{panel}"`, `aria-labelledby={tabId}`; inactive: `inert` (set with `toggleAttribute` in a layout effect) and `aria-hidden="true"`. Otherwise: `aria-labelledby={headingId}` (a labelled region landmark, Req 11.5). `scroll: 'panel'` adds `data-scroll-region` and `.sb-scroll` to the section itself. |
| `TabBar` (new) | `active: PanelId`, `onActivate(panel)`, `badge: DownloadTabBadge` | `<nav aria-label="Sections"><div role="tablist">` with four `<button role="tab" id="sb-tab-{panel}" aria-controls="sb-panel-{panel}" aria-selected>` in `PANELS` order; roving `tabIndex` (0 on the active tab, −1 on the others). Left/Right move and wrap, Home/End jump; each move focuses and activates (Req 5.5). The Download tab shows `{percent}%` after its label when `badge.percent !== null`, and a dot `<span role="img" aria-label="New result">` when `badge.newResult`. Each tab at least 44x44 px. |
| `App` (changed) | new optional `layout?: LayoutDeps` (default `defaultLayoutDeps()`) | Owns `panelState` (`useReducer(panelReducer, …, () => initialPanelState(selectLayout(layout.viewport.layoutSize()), start.work.transcript))`). Renders the frame structure above, sets `data-layout={panelState.mode}` and `data-keyboard`. Wiring details in "App wiring". |
| `Player` (changed) | unchanged props | Wraps the screen in `<div class="sb-player__stage-region" ref={regionRef}>`; when `useElementSize(regionRef)` reports both sides ≥ 1, sets the screen's inline `width`/`height` from `fitStage(size, ratio)` and `data-raised` when `raised`. Otherwise keeps today's CSS width. Stage scale stays `screenWidth / spec.width` from `useElementWidth(screenRef)`. |
| `TranscriptInput` (changed) | unchanged props | No markup change; CSS sets `resize: none` and `min-height: 120px`. |
| `StoryboardList` (changed) | new optional `onEditorReveal?(el: HTMLElement)` | Passes `onEditorReveal` to each `SceneEditor` as `onReveal`. `.sb-list__rows` becomes the Scenes Scroll_Region (`data-scroll-region`). `App` applies `revealScrollTop` to the nearest `[data-scroll-region]` of the element (Req 10.3, 10.4). |
| `SceneEditor` (changed) | new optional `onReveal?(el: HTMLElement)` | Calls `onReveal(field)` in the effect that already focuses the text field on open, and `onReveal(message)` in a layout effect when a validation message appears. No other change. |
| `NoticeArea` (changed) | `forwardRef<HTMLDivElement>` | Same markup; `App` measures its height for `--sb-notice-h` (Req 9.3). Rendered as a sibling after the App_Frame. |
| `ConfirmReplaceDialog` | unchanged | Rendered as a sibling after the App_Frame. |
| `AspectRatioPicker` (changed, amendment) | unchanged | Splits each `spec.hint` at the first `" · "` with a local helper: `.sb-ratio__hint` now holds `<span class="sb-ratio__kind">` (text before the separator, or the whole hint) and, when a separator exists, `<span class="sb-ratio__platforms">` (the separator and the rest, for example `" · YouTube"`). The hint's text content, the accessible name ("16:9 Landscape · YouTube"), the radio values, the fieldset, and `SHAPE_MAX_PX` stay as they are (Req 16.4 to 16.7). |
| `AppErrorBoundary` (changed) | unchanged | `.sb-error-boundary` becomes a full-viewport Scroll_Region (`height: 100dvh; overflow-y: auto`) with the safe-area padding (Req 1.8). |

### Panel content and Scroll_Regions

| Panel | Children (in order) | Scroll_Region |
|---|---|---|
| Transcript | intro (title `<p aria-hidden>`, tagline), step 1 heading, `TranscriptInput` (textarea `flex: 1 1 auto; min-height: 120px; resize: none`, saved note, hint and buttons), footer line "Made with Kiro for Kiroween 2026 · MIT licensed" | The whole Panel (`scroll: 'panel'`). When the Panel is tall enough the textarea absorbs the spare height and nothing overflows; when it is not, the textarea stays at 120 px and the Panel scrolls (Req 6.1, 6.2, 6.4). |
| Preview | step 2 heading, `AspectRatioPicker`, `Player` (stage region `flex: 1 1 auto; min-height: 120px`, progress, controls) | The whole Panel; it only overflows when the stage region is held at its 120 px minimum (Req 6.8, 7.3). |
| Download | step 3 heading, `ExportPanel` | The whole Panel (Req 6.7). |
| Scenes | "All scenes" heading and aside, `StoryboardList` summary (fixed), `.sb-list__rows` (`flex: 1 1 auto; min-height: 0`) | `.sb-list__rows` only (`scroll: 'inner'`, Req 6.5, 6.6). |

## Data Models

### Panel_State

| Field | Type | Initial value | Changed by |
|---|---|---|---|
| `mode` | `LayoutMode` | `selectLayout(layoutSize())` at first render | `layout-changed` |
| `active` | `PanelId` | `'transcript'` when the start transcript is empty after trimming, else `'preview'` (Req 5.7) | `tab-activated`, `launch-applied`, `focus-entered`, `layout-changed` with a focused Panel in `compact` |
| `newResult` | `boolean` | `false` | set by `render-ended` when the Download_Panel is not visible; cleared whenever it becomes visible |

Panel_State is in memory only; Saved_Work (`scenebeat:work:v1`) and its serializer are unchanged (Req 5.14).

### `panelReducer` transitions

| Event | `active` after | `mode` after | `newResult` after (before the visibility rule) |
|---|---|---|---|
| `tab-activated {panel}` | `panel` | same | same |
| `launch-applied {new-transcript}` | `'transcript'` | same | same |
| `launch-applied {load-sample \| share}` | `'preview'` | same | same |
| `scene-selected` | same | same | same |
| `focus-entered {panel}` | `panel` | same | same |
| `render-progress` | same | same | same |
| `render-ended` | same | same | `!downloadVisible(s)` |
| `layout-changed {mode, focusedPanel}` | `focusedPanel` when `mode === 'compact'` and `focusedPanel !== null`, else same | `mode` | same |

Then the visibility rule: if `downloadVisible(result)`, `newResult = false`. When nothing changes the same object is returned, so React skips the render.

`downloadTabBadge(s, p)` returns `{ percent: p !== null && !downloadVisible(s) ? p : null, newResult: s.newResult }`.

### App_Frame attributes and CSS custom properties

| Name | Set by | Values | Used for |
|---|---|---|---|
| `data-layout` | `App` from `panelState.mode` | `wide`, `medium`, `compact` | Grid placement, padding, Tab_Bar row |
| `data-keyboard` | `App` from `useViewport().keyboardOpen` | `open`, `closed` | Hides the Tab_Bar in `compact` (Req 8.2) and applies the translate |
| `--sb-kb-inset` | `useViewport`, written on the frame element | px, `0px` when closed | `height: calc(100dvh - var(--sb-kb-inset))` (Req 8.1) |
| `--sb-vv-top` | `useViewport` | px, `0px` when closed | `transform: translateY(var(--sb-vv-top))` while `data-keyboard="open"` |
| `--sb-notice-h` | `App` from `useElementSize(noticeRef)` | px, `0px` with no notices | Bottom padding of Scroll_Regions (Req 9.3) |
| `--sb-tabbar-h` | `:root` constant | `60px` | Notice_Area bottom offset in `compact` (Req 9.2) |
| `data-scroll-region` | `AppPanel`, `StoryboardList` | present | Lookup for `revealScrollTop` and CSS `.sb-scroll` rules |
| `data-panel` | `AppPanel` | a `PanelId` | `panelOf(element)` for `focus-entered` and `layout-changed` |

### Algorithms

**`selectLayout({ width, height })`**

```
if !(height >= 560) or !(width >= 768) → 'compact'     // NaN fails every comparison
if width >= 1280                       → 'wide'
return 'medium'
```

**`fitStage({ width: W, height: H }, ratio)`**

```
W = max(1, W); H = max(1, H); r = spec.width / spec.height
w = min(W, H × r); h = w / r                     // largest box with ratio r inside W×H
if h >= 120 → { w, min(h, H), raised: false }    // clamp: (H × r) / r can round one ULP above H
w = min(W, 120 × r); h = w / r                   // raise to 120 px tall, capped to the width
return { w, h, raised: true }
```

Values are not rounded: rounding the height from a rounded width can move the proportion by up to `r` px (1.78 px for 16:9), which would break the 1 px tolerance of Req 7.2. CSS accepts fractional pixels.

**`fitViewport({ layoutHeight, visual, textFieldFocused })`**

```
if visual === null or !textFieldFocused → closed (0, 0)
inset = layoutHeight − visual.height × visual.scale
if inset < 120 → closed
return { keyboardOpen: true, keyboardInset: inset, offsetTop: max(0, visual.offsetTop) }
```

**`revealScrollTop(region, target, pad = 8)`**

```
y   = target.top − region.top + region.scrollTop       // target top in content coordinates
max = max(0, region.scrollHeight − region.height)
if target.height > region.height − 2·pad: want = y − min(pad, region.height)
                                         // tall: show its top edge; padding shrinks to the region height
else if y < region.scrollTop + pad:      want = y − pad
else if y + target.height > region.scrollTop + region.height − pad:
                                         want = y + target.height − region.height + pad
else                                     want = region.scrollTop      // already visible: no move
return clamp(want, 0, max)
```

**Root scroll lock**: `onRootScroll` and `onViewportChange` call `check()`: if `rootScroll()` is not `{0, 0}` and no frame is pending, `frames.request(() => { pending = false; resetRootScroll(); })`.

## Styling

`src/styles/app.css` keeps its theme, buttons, and component rules. The changes:

```css
/* Root_Document: viewport sized, never scrolls, no overscroll in any display mode (Req 1). */
html, body, #root { width: 100%; height: 100%; margin: 0; overscroll-behavior: none; }
html { overflow: hidden; }
body, #root { overflow: hidden; overflow: clip; }

/* App_Frame (Req 2). */
.sb-app {
  --sb-kb-inset: 0px; --sb-vv-top: 0px; --sb-notice-h: 0px;
  --sb-pad-x: 16px; --sb-gap: 16px;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr) auto;     /* App_Bar · iOS row · Panels · Tab_Bar */
  height: calc(100vh - var(--sb-kb-inset));
  height: calc(100dvh - var(--sb-kb-inset));
  padding: max(8px, env(safe-area-inset-top, 0px)) max(var(--sb-pad-x), env(safe-area-inset-right, 0px))
           max(12px, env(safe-area-inset-bottom, 0px)) max(var(--sb-pad-x), env(safe-area-inset-left, 0px));
  overflow-y: auto;                     /* only when below the minimum frame size (Req 11.3) */
  overscroll-behavior: contain;
}
.sb-app[data-layout='wide'] { --sb-pad-x: 24px; --sb-gap: 20px; }
.sb-app[data-layout='compact'] { --sb-pad-x: 12px; padding-bottom: 0; }   /* the Tab_Bar takes the bottom inset */
.sb-app[data-keyboard='open'] { transform: translateY(var(--sb-vv-top)); }
.sb-app[data-keyboard='open'] .sb-tabbar { display: none; }
.sb-tabbar { min-height: var(--sb-tabbar-h); padding-bottom: env(safe-area-inset-bottom, 0px); }
.sb-tabbar [role='tab'] { min-width: 44px; min-height: 44px; }

.sb-panels { display: grid; gap: var(--sb-gap); min-height: 0; width: 100%; max-width: 1600px; margin-inline: auto; }
/* grid templates per data-layout as in "Grid placement per Layout_Mode" */
/* Full-width Wide_Layout (amendment, Req 2.3, 4.7): no cap, fixed side columns, centre takes the rest.
   Full-height Preview (amendment, Req 4.1, 4.11, 4.12): Preview alone in the centre, Scenes over Download on the right. */
.sb-app[data-layout='wide'] .sb-panels {
  max-width: none;
  grid-template-columns: minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px);
  grid-template-rows:
    minmax(var(--sb-scenes-min), 1fr)
    fit-content(max(var(--sb-download-min), min(60%, 100% - var(--sb-gap) - var(--sb-scenes-min))));
  grid-template-areas:
    'transcript preview scenes'
    'transcript preview download';
}
.sb-app[data-layout='wide'] .sb-column { display: contents; }
.sb-app[data-layout='wide'] .sb-panel--preview { grid-area: preview; }
.sb-app[data-layout='wide'] .sb-panel--download { grid-area: download; }
/* removed: .sb-app[data-layout='wide'] .sb-export-panel { max-width: 45rem; } */
.sb-app[data-layout='compact'] .sb-column { display: contents; }
.sb-app[data-layout='compact'] .sb-panel { grid-area: panel; }
.sb-panel[inert] { visibility: hidden; }

.sb-panel { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; }
.sb-scroll {
  overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain;
  scroll-padding-block: 8px;
  padding-bottom: calc(20px + var(--sb-notice-h));       /* last content clears the notices (Req 9.3) */
}
.sb-transcript__textarea { min-height: 120px; resize: none; }
.sb-list__rows { flex: 1 1 auto; min-height: 0; overflow-y: auto; }   /* max-height 420/560 removed */
.sb-player__stage-region { flex: 1 1 auto; min-height: 120px; display: grid; place-items: center; }
.sb-player__screen { width: 100%; }   /* fallback; inline width/height from fitStage win when measured */
```

Removed: `.sb-app` `min-height: 100dvh` and `max-width: 1200px`, `.sb-app:has(.sb-notice-area > *)` padding, `.sb-main` and the `@media (max-width: 900px)` layout switch, `.sb-header__title`/`.sb-header__tagline` styles, `.sb-wco-intro` (replaced by `.sb-intro`, always shown), `--sb-screen-max-h`, `resize: vertical`, `min-height: 320px`, the `max-height` values of `.sb-list__rows`, and the display-mode-only `overscroll-behavior` rules (now global). Kept: `aspect-ratio: var(--sb-ratio-w) / var(--sb-ratio-h)` on `.sb-player__screen` (an existing test reads it), the 16 px coarse-pointer font size (Req 8.5), `:focus-visible` outlines, and the 520 px component tweaks.

Focus outlines (Req 10.5): each Scroll_Region has 4 px inline padding and `scroll-padding-block: 8px`, enough for the 2 px outline at 2 px offset. Window_Controls_Overlay keeps the `scenebeat-pwa` rules, retargeted from `.sb-header` to `.sb-appbar`, with frame `padding-top: calc(env(titlebar-area-height, 40px) + 8px)`. Reduced motion (Req 11.6): Panel switches have no transition in any case; `TabBar` uses colour-only state changes, so nothing needs a reduced-motion override.

### Amendment: column heights and Ratio_Options

Added after the manual Chrome check (Requirements 4.3, 4.4, 15, 16). Measured at 1080x802 before the fix: `.sb-panels` rows 357 / 357 px; Preview_Panel `scrollHeight` 480 in `clientHeight` 347 with the stage raised to 213x120 and the controls below the fold; Transcript_Panel 461 in 355; Download_Panel 477 in 363.

```css
.sb-app {
  /* existing custom properties … */
  --sb-preview-need: calc(240px + 18rem);    /* Preview_Need: 240 px stage + ≈ 280 px of other content (528 px) */
  --sb-transcript-need: calc(120px + 22rem); /* Transcript_Need: 120 px textarea + ≈ 341 px measured (472 px) */
  --sb-scenes-min: 13rem;                    /* Scenes_Minimum (208 px) */
  --sb-download-min: 10rem;                  /* Download_Minimum (160 px) */
}

/* Medium_Layout (base rule): the Transcript_Panel gets its need when the Scenes_Panel keeps its minimum (Req 4.4). */
.sb-panels {
  grid-template-rows:
    minmax(min(var(--sb-transcript-need), 100% - var(--sb-gap) - var(--sb-scenes-min)), 1fr)
    minmax(0, 1fr);
}

/* Centre column: Download takes its content up to what the Preview_Need leaves, never below 10rem or above 50% (Req 4.3).
   Full-height Preview amendment: the selector is .sb-app[data-layout='medium'], since in wide .sb-column is display: contents. */
.sb-column > .sb-panel--download { flex: 0 0 auto; }
.sb-app[data-layout='medium'] .sb-column > .sb-panel--download {
  max-height: max(var(--sb-download-min), min(50%, 100% - var(--sb-gap) - var(--sb-preview-need)));
}

/* Ratio_Options: one row of compact two-line options (Req 16.1, 16.3, 16.4). */
.sb-ratio__options { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.sb-ratio__option {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas: 'shape label' 'hint hint';
  align-items: center;
  gap: 2px 6px;
  min-height: 44px;
  padding: 6px 8px;
  /* border, background, cursor, transition as today */
}
.sb-ratio__text { display: contents; }
.sb-ratio__shape { grid-area: shape; }
.sb-ratio__label { grid-area: label; }
.sb-ratio__hint { grid-area: hint; color: var(--sb-muted); font-size: 0.75rem; line-height: 1.25;
                  white-space: normal; overflow-wrap: normal; }          /* no nowrap, no text-overflow */
.sb-ratio__platforms { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden;
                       clip: rect(0 0 0 0); white-space: nowrap; }     /* visually hidden, still in the name */

/* Narrow Preview_Panel: two rows of cards with the platforms shown and wrapping (Req 16.2, 16.5). */
@container (width < 26rem) {
  .sb-ratio__options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sb-ratio__option { display: flex; gap: 10px; min-height: 56px; padding: 8px 12px; }
  .sb-ratio__text { display: grid; min-width: 0; }
  .sb-ratio__platforms { position: static; width: auto; height: auto; margin: 0; overflow: visible;
                         clip: auto; white-space: normal; }
}
```

Removed by the amendment: the `max-height: 50%` on `.sb-column > .sb-panel--download` (it also matched in `compact`, where `.sb-column` is `display: contents`, and capped the Download_Panel at half of the Panel area; the new limit applies only outside `compact`, so in `compact` the Download_Panel fills the Panel area as Req 5.1 describes), the two equal `minmax(0, 1fr)` rows of the base `.sb-panels` rule, `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` on `.sb-ratio__hint`, and the `@container (max-width: 480px)` picker rule. The `@media (max-width: 520px)` padding tweak for `.sb-ratio__option` stays. `.sb-player__stage-region` keeps `min-height: 120px` (Min_Stage_Height).

**Why the right column did not need new markup.** `.sb-column` already spans both grid rows of the Medium_Layout and is its own flex column, so the left column's rows never constrained it. The right column was cramped by the 50% Download cap and the tall picker.

**Height budget** (default 16 px root font, values from the CSS and the Chrome measurements):

| Part | Height |
|---|---|
| Frame: 8 px top and 12 px bottom padding, App_Bar 44 px + 8 px margin | 72 px, so the Panel area is 730 px at 802 px and 696 px at 768 px |
| Preview_Panel padding | 2 × 20 = 40 px (plus a 2 px border) |
| Step 2 heading | 28 + 16 = 44 px |
| Picker before: legend 21 + 8, two rows of cards 74 + 8 + 58, margin 14 | 183 px (checks: 40 + 44 + 183 + 120 + 18 + 74 = 479 ≈ the measured 480) |
| Picker after: legend 29, one row of options (1 + 6 + 28 + 2 + 15 + 6 + 1), margin 14 | 102 px |
| Progress bar, controls | 14 + 4 = 18 px; 14 + 60 = 74 px |
| Preview without the stage, after | 278 px (+ 2 px border); Preview_Need with a 240 px stage = 520 px; `--sb-preview-need` = 528 px (8 px slack) |
| Transcript_Need | 461 px measured; `--sb-transcript-need` = 472 px (11 px slack) |
| Scenes_Minimum | 20 px top padding + ≈ 42 px header + 23 px Count_Line + 120 px list + 2 px border ≈ 207 px; `--sb-scenes-min` = 208 px |

Results (Preview_Panel content width 474 px at 1080 and 446 px at 1024, so the picker is one row by Req 16.1 and every stage below is limited by height):

| Window | Left column (Transcript / Scenes) | Right column (Preview / Download) | Stage height |
|---|---|---|---|
| 1080x802 medium | 472 / 242 (was 357 / 357) | 528 / 186 (was 351 / 363) | 528 − 280 = 248 px (Req 15.1: ≥ 240) |
| 1024x768 medium | 472 / 208 | 520 / 160 | 240 px (Req 15.2: ≥ 220) |
| 1279x800 medium | 472 / 240 | 528 / 184 | 248 px |
| 768x1024 medium (portrait) | 472 / 464 | 528 / 408; the Preview_Panel content is 318 px wide, so the picker uses two rows (≈ 183 px) | ≈ 528 − 361 = 167 px (was raised to 120 px) |
| 1280x800 wide | — | 528 / 180 | 248 px (was raised to 120 px; full-height Preview amendment: 448 px Stage_Region, see "Wide column heights") |
| 1440x900 wide | — | 528 / 280 | 248 px (full-height Preview amendment: 548 px Stage_Region) |
| any medium window 560 px tall | 264 / 208 (Transcript scrolls, Req 6.4) | 312 / 160 | raised to 120 px; the Preview_Panel scrolls (Req 7.3) |

The Download_Panel shows its heading and the start of the format choice at 160 to 190 px and scrolls the rest (Req 6.7, 15.4). With a larger root font the `rem` parts of the constants grow with the text, so the Preview_Panel and the Transcript_Panel keep their needs and the Download_Panel keeps at least 10rem.

**Ratio_Option widths.** One-row option width is (Panel content − 3 × 8) / 4: 105 px at 1024 (medium), 112 px at 1080 (medium), 111 px at 1280 and 129 px at 1440 (wide). Its first line needs shape 28 + gap 6 + "16:9" at 650 weight (≈ 36) = 70 px, its second line the longest Ratio_Kind "Portrait post" at 0.75rem (≈ 72 px), plus 16 px padding and 2 px border, so 90 px per option, 384 px for the row. The 26rem (416 px) threshold leaves about 8 px per option; below it a Ratio_Kind may wrap between words but never clips. The Ratio_Platforms are up to about 210 px wide ("· TikTok, Reels, Shorts, 抖音"), wider than any one-row option, so they are hidden there and shown in the two-row cards.

## App wiring

1. **Deps**: `App({ pwa, layout })`; `layout` defaults to `defaultLayoutDeps()` (one object per mount, as `pwa` does). `src/main.tsx` passes `createBrowserLayoutDeps()`.
2. **Panel_State**: `useReducer(panelReducer, …)` initialised from `selectLayout(layout.viewport.layoutSize())` and `start.work.transcript`.
3. **Viewport**: `useViewport(layout.viewport, frameRef, { mode, onModeChange, textFieldFocused })`. `onModeChange(mode)` runs `flushSync(() => dispatch({ type: 'layout-changed', mode, focusedPanel: panelOf(document.activeElement) }))`. `textFieldFocused` is tracked with `onFocus`/`onBlur` on the frame (`textarea`, `input[type=text]`).
4. **Root lock**: `useRootScrollLock(layout.viewport, layout.frames)`.
5. **Focus**: frame `onFocus` (React's bubbling `focusin`) dispatches `focus-entered` with `panelOf(e.target)` when it differs from `active` (Req 3.6, 10.2). Inert Panels cannot receive focus, so this only fires for visible Panels or for focus moved programmatically after a `launch-applied`.
6. **Launch**: `applyLaunch` dispatches `launch-applied` (`new-transcript` when `r.focusInput`, `load-sample` when `r.transcript === SAMPLE_TRANSCRIPT`, else `share`) before the existing `setFocusRequest`, so the Transcript_Panel is active when the focus effect runs (Req 5.8, 5.9).
7. **Replace_Confirmation close**: after `pendingReplace` becomes `null`, a layout effect checks `document.activeElement`; when it is `body` or inside an `[inert]` Panel, it focuses the active Panel's step heading (`tabIndex={-1}`), unless a `new-transcript` focus request is pending (Req 9.5).
8. **Render**: an effect watches `renderStatus.phase`; a change from `rendering` to `idle` dispatches `render-ended`. The Download tab badge is `downloadTabBadge(panelState, renderStatus.phase === 'rendering' ? renderStatus.progress.percent : null)` (Req 5.11, 5.12).
9. **Scenes**: `select` from `usePlayback` is wrapped to also dispatch `scene-selected` (identity, Req 5.10). `StoryboardList.onEditorReveal(el)` finds `el.closest('[data-scroll-region]')` and sets `scrollTop = revealScrollTop(...)` from `getBoundingClientRect()` values.
10. **Notices**: `useElementSize(noticeRef).height` is written to `--sb-notice-h` on the frame style.
11. **Install_UI**: `InstallButton` renders in the App_Bar slot for `install-available` and in the iOS row below the App_Bar for `ios-instructions` (Req 2.6).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Numbering continues the global sequence: `scenebeat-pwa` ends at P65, so this spec uses P66 to P72.

### Property 66: Layout selection thresholds and monotonicity

*For any* width and height (non-negative finite numbers, plus NaN, negative values, and Infinity), `selectLayout` returns exactly one of `wide`, `medium`, `compact` without throwing, and equals the reference rule: `wide` when width ≥ 1280 and height ≥ 560, `medium` when 768 ≤ width < 1280 and height ≥ 560, `compact` otherwise; and *for any* non-negative finite size and non-negative increments of width and height, the result for the larger size ranks at least as high as the result for the smaller size in the order `compact` < `medium` < `wide`.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

File: `tests/properties/p66-layout-select.property.test.ts`

### Property 67: Stage fit invariant

*For any* Stage_Region width and height of at least 1 CSS pixel and any of the four Aspect_Ratios for which `min(width, height × r) / r ≥ 120` (where `r` is the ratio's width over height), `fitStage` returns `raised: false`, a width at most the region width, a height at most the region height, `|width − height × r| ≤ 1`, and either `width ≥ regionWidth − 1` or `height ≥ regionHeight − 1`.

**Validates: Requirements 7.1, 7.2**

File: `tests/properties/p67-stage-fit.property.test.ts`

### Property 68: Minimum stage height

*For any* Stage_Region width and height of at least 1 CSS pixel and any Aspect_Ratio for which `min(width, height × r) / r < 120`, `fitStage` returns `raised: true`, a width equal to `min(regionWidth, 120 × r)` (within 1e-9 relative error), a height equal to that width divided by `r`, and therefore a height of exactly 120 whenever `120 × r ≤ regionWidth`.

**Validates: Requirements 7.3**

File: `tests/properties/p68-stage-min-height.property.test.ts`

### Property 69: Panel transitions

*For any* Panel_State and any single Panel_State event, `panelReducer` produces: `active = panel` for `tab-activated` and `focus-entered`; `active = 'transcript'` for `launch-applied new-transcript`; `active = 'preview'` for `launch-applied load-sample` and `share`; an unchanged state (same `active`, `mode`, `newResult`) for `scene-selected` and `render-progress`; for `layout-changed`, `mode` equal to the event's mode and `active` equal to `focusedPanel` when the mode is `compact` and `focusedPanel` is not null, otherwise unchanged. *For any* transcript string, `initialPanelState(mode, transcript).active` is `'transcript'` exactly when `transcript.trim() === ''`, and `'preview'` otherwise.

**Validates: Requirements 3.6, 5.4, 5.7, 5.8, 5.9, 5.10, 10.2**

`panelStateArb` generates reachable states only: `newResult` is true only when `mode === 'compact'` and `active !== 'download'`, because `panelReducer` clears the marker whenever Download is visible.

File: `tests/properties/p69-panel-transitions.property.test.ts`

### Property 70: Active Panel and New result marker invariant

*For any* initial mode and transcript and any sequence of Panel_State events, after every step `active` is one of the four `PANELS`; `newResult` is true exactly when at least one `render-ended` has occurred and `downloadVisible` has been false at every step since the most recent `render-ended` (checked against a reference that replays the history); and *for any* render percent `p` in 0 to 100 or `null`, `downloadTabBadge(state, p).percent` equals `p` when `p !== null` and the Download_Panel is not visible, and `null` otherwise.

**Validates: Requirements 5.11, 5.12, 5.13**

File: `tests/properties/p70-panel-marker.property.test.ts`

### Property 71: Reveal offset brings the target into view

*For any* Scroll_Region box (height ≥ 1, `scrollHeight ≥ height`, `scrollTop` in `[0, scrollHeight − height]`) and any target box that lies within the region's content, `revealScrollTop` returns a value in `[0, scrollHeight − height]`; after scrolling to it, the target lies fully inside the region's visible range when `target.height ≤ region.height − 2 × padding`, and the target's top edge lies inside the visible range otherwise; and when the target was already fully inside the padded visible range, the result equals the current `scrollTop`.

**Validates: Requirements 10.1, 10.3, 10.4**

File: `tests/properties/p71-reveal-offset.property.test.ts`

### Property 72: Viewport fit for the On_Screen_Keyboard

*For any* layout height, visual viewport (`null`, or height, `offsetTop`, and `scale` > 0), and text-field focus flag, `fitViewport` reports `keyboardOpen` exactly when a visual viewport is present, a text field has focus, and `layoutHeight − visual.height × visual.scale ≥ 120`; when open, `keyboardInset` equals that difference and `offsetTop` equals `max(0, visual.offsetTop)`; when closed, both are 0.

**Validates: Requirements 8.1, 8.2, 8.4**

File: `tests/properties/p72-viewport-fit.property.test.ts`

## Error Handling

| Situation | Behaviour | Requirement |
|---|---|---|
| `window.visualViewport` missing (older browsers) | `fitViewport` reports the keyboard closed; the frame uses `100dvh` (or `100vh`); the browser's own focus scrolling plus the root reset keep the field reachable | 8.1, 1.7 |
| No dynamic viewport units | The preceding `height: calc(100vh - …)` declaration applies | 2.1 |
| `ResizeObserver` missing | `useElementSize` reports `0 × 0` once; the Player keeps today's width-based CSS frame; `--sb-notice-h` stays `0px` (notices may cover the last few pixels of a region) | 7.4, 9.3 |
| NaN, negative, or `-Infinity` viewport size reported | `selectLayout` returns `compact`; `+Infinity` passes the `>=` comparisons like any large size (so `width = Infinity, height ≥ 560` gives `wide`) | 3.4 |
| Region measured below 1 px (hidden or detached) | The Player skips `fitStage` and keeps the last applied size | 7.2 |
| Root scrolled by focus, `scrollIntoView`, or iOS keyboard panning | Reset to 0 in the next animation frame; one pending frame at most | 1.7 |
| Mode switches to `compact` while focus is on `body` or the App_Bar | `focusedPanel` is `null`; the Active_Panel stays as it was | 3.6 |
| Focused element ends up in an inert Panel after the Replace_Confirmation closes | Focus moves to the Active_Panel's step heading | 9.5 |
| `inert` unsupported (very old browsers) | `aria-hidden` and `visibility: hidden` still hide the Panel from view and assistive technology, and `visibility: hidden` content is not focusable, so the tab order stays correct | 5.6 |
| Visible_Area smaller than App_Bar + Tab_Bar + 120 px Panel | Grid minimums make the frame content taller than the frame; `.sb-app` scrolls as one Scroll_Region; the root stays at 0 | 11.3 |
| Render error boundary triggered | `.sb-error-boundary` fills the viewport and scrolls its own content | 1.8 |
| A height constant is too small or too large for the real content (fonts, translations, a later content change) | Height moves between the Panels of one column; every Panel still scrolls its own overflow, and the Stage_Region keeps its 120 px minimum, so nothing is clipped. The manual checklist re-measures the budget | 4.3, 4.4, 6.4, 6.7, 7.3 |
| `min()` / `max()` in `grid-template-rows` or `max-height` unsupported | The declaration is invalid and the previous one applies: equal rows and no Download limit (supported in every browser that supports the container queries this app already uses) | 4.3, 4.4 |
| Container queries unsupported | The base rules apply: four Ratio_Options in one row with the platforms hidden | 16.1 |

## Testing Strategy

PBT applies to the pure modules in `src/core/` (`layoutMode`, `stageFit`, `panelState`, `viewportFit`, `reveal`). It does not apply to CSS layout, real scrolling, paint timing, or browser keyboard behaviour; those use CSS text assertions, component tests with fake deps, and a manual Chrome checklist.

### What jsdom cannot verify, and how it is covered

jsdom does not load `app.css` into layout, computes no sizes (every `getBoundingClientRect` and `clientWidth` is 0), never scrolls on its own, has no `visualViewport`, and does not enforce `inert`. So:

- **Layout maths** lives in pure functions (P66 to P72), tested directly.
- **Browser inputs** (viewport size, visual viewport, root scroll, frames, element sizes) arrive through `LayoutDeps` and a fake `ResizeObserver`, so component tests drive mode changes, keyboard state, and scroll resets deterministically.
- **CSS rules** that carry requirements are asserted by reading `src/styles/app.css` as text, the way `tests/Player.test.tsx` and `tests/sceneLayout.test.ts` already do.
- **Real layout and scrolling** are checked by hand with the checklist below.

### Property tests

- fast-check, `{ numRuns: 100 }` minimum, one property per file, `tests/properties/p66-layout-select.property.test.ts` to `p72-viewport-fit.property.test.ts` (file names listed with each property).
- Each file carries `Feature: scenebeat-app-layout, Property N: <text>` and `**Validates: Requirements X.Y**`.
- New generators in `tests/properties/arbitraries.ts`: `viewportSizeArb` (biased to 0, 559, 560, 767, 768, 1279, 1280, and 320 to 3840 px), `regionSizeArb` (1 to 4000 px, biased to small heights near 120), `aspectRatioIdArb` (the four ids), `panelEventArb` and `panelEventsArb` (all seven event kinds), `panelStateArb`, `transcriptLikeArb` (reuses the existing transcript generator plus whitespace-only strings), `scrollGeometryArb` (consistent region and target boxes), `visualViewportArb` (null or height/offsetTop/scale with scale in 0.5 to 5).

### Unit and component tests (`tests/*.test.ts(x)`)

| File | Covers |
|---|---|
| `tests/layoutMode.test.ts` | Boundary examples 767/768, 1279/1280, 559/560; NaN and negative → `compact` (3.1 to 3.4) |
| `tests/stageFit.test.ts` | Each ratio in a 1000x500 and a 300x900 region; the raised case at 100x50 and 1000x60 (7.1 to 7.3) |
| `tests/panelState.test.ts` | One example per transition row; marker set and cleared; badge percent hidden while Download is active (5.4 to 5.13) |
| `tests/viewportFit.test.ts`, `tests/reveal.test.ts` | Keyboard open/closed examples incl. pinch zoom (scale 2) not counted as keyboard; reveal above, below, tall target, at content end (8.1, 10.1) |
| `tests/useRootScrollLock.test.ts` | Fake `ViewportEnv` and `FrameScheduler`: a scroll event with y = 40 requests one frame and calls `resetRootScroll`; repeated events before the frame request no second frame; y = 0 requests nothing (1.7, 13.6) |
| `tests/layoutCss.test.ts` | From `app.css` text: `html, body, #root` rule with `height: 100%` and `overscroll-behavior: none` outside any `@media` block; `overflow: hidden` on `html`; `.sb-app` declares `100vh` then `100dvh` and `env(safe-area-inset-*)` on four sides; no `min-height: 100dvh` on `.sb-app`; no `resize: vertical`; `.sb-transcript__textarea` has `resize: none` and `min-height: 120px`; no `max-height` on `.sb-list__rows`; no `62vh`; `.sb-scroll` has `overflow-x: hidden`, `overscroll-behavior: contain`, and uses `--sb-notice-h`; the medium grid has two `minmax(320px` columns and the wide grid is exactly `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` (amended twice, 12.2 then 13.2) and the wide `.sb-panels` rule sets `max-width: none` (13.2); `.sb-panel[inert]` is `visibility: hidden`; `.sb-tabbar` hidden under `[data-keyboard='open']`; no transition or animation on `.sb-panel` (1.1 to 1.4, 2.1, 2.2, 4.7, 4.9, 6.3, 6.9, 8.2, 11.6, 13.4) |
| `tests/TabBar.test.tsx` | Four tabs in order with `role="tab"`, `aria-selected`, `aria-controls`; roving `tabIndex`; Left/Right wrap, Home, End focus and activate; percent text and the "New result" image name (5.2, 5.3, 5.5, 5.11, 5.12) |
| `tests/App.layout.test.tsx` | Fake `LayoutDeps`: compact shows one tablist with four tabs and three inactive Panels with `inert` and `aria-hidden`; wide and medium show no tablist; exactly one `h1` in each mode; start Panel Preview with the sample, Transcript after Clear and remount; switching tabs keeps an open Scene_Editor and its unsaved text; a viewport change wide → compact → medium keeps transcript text, caret position, ratio, export choice, and focus, and makes the focused Panel active; DOM order of Panels is Transcript, Preview, Download, Scenes in every mode; Panels are named regions in medium and named tabpanels in compact; keyboard open with a focused textarea sets `data-keyboard="open"`; `--sb-notice-h` follows a fake ResizeObserver size of the Notice_Area; title, tagline, and footer are inside the Transcript_Panel (2.4, 2.7 to 2.10, 3.5, 3.6, 4.5, 5.1, 5.6, 5.7, 8.2, 9.3, 10.6, 11.5, 13.5) |
| `tests/App.launch.test.tsx` (extended) | In compact: `?action=new` activates Transcript and focuses the textarea; `?action=sample` and share activate Preview; after "Replace" with focus previously in the Scenes_Panel, focus lands on the Preview step heading (5.8, 5.9, 9.5) |
| `tests/App.install.test.tsx` (extended) | iOS instructions render in the row below the App_Bar, the install button inside it (2.6) |
| `tests/Player.test.tsx` (extended) | With a fake ResizeObserver reporting a 600x300 region, the screen gets inline width/height equal to `fitStage`; changing the ratio updates them; with no measurement the inline size is absent (existing scale test unchanged) (7.4, 7.5) |
| `tests/SceneEditor.test.tsx` (extended) | `onReveal` is called with the text field on open and with the `role="alert"` message on a validation error (10.3, 10.4) |
| `tests/App.persistence.test.tsx` (extended) | Switching tabs and modes writes nothing new; the stored Saved_Work has the same keys as before (5.14) |
| Existing tests | Keep passing. Expected touch points: selectors for `.sb-header` (now `.sb-appbar`) and `.sb-wco-intro` (now `.sb-intro`), if any test uses them (13.7) |
| `tests/AspectRatioPicker.test.tsx` (amendment) | Existing cases unchanged (names `^<id>\s*<hint>$`, label text contains the id and the hint). New: per option, `.sb-ratio__kind` reads "Landscape", "Portrait", "Square", "Portrait post"; `.sb-ratio__platforms` reads " · YouTube", " · TikTok, Reels, Shorts, 抖音", is absent for 1:1, and reads " · Instagram"; `.sb-ratio__hint` text content equals the `ASPECT_RATIOS` hint (16.3 to 16.8) |
| `tests/layoutCss.test.ts` (amendment) | `.sb-app` declares `--sb-preview-need: calc(240px + 18rem)`, `--sb-transcript-need: calc(120px + 22rem)`, `--sb-scenes-min: 13rem`, `--sb-download-min: 10rem`; the base `.sb-panels` `grid-template-rows` uses `var(--sb-transcript-need)`, `var(--sb-scenes-min)`, and `1fr`; the rule `.sb-app:not([data-layout='compact']) .sb-column > .sb-panel--download` has a `max-height` using `var(--sb-download-min)`, `50%`, and `var(--sb-preview-need)`, and no other `.sb-panel--download` rule sets `max-height`; `.sb-player__stage-region` keeps `min-height: 120px`; no rule styling a `sb-ratio` class sets `text-overflow: ellipsis`; the base `.sb-ratio__options` has `repeat(4`; an `@container` rule with `26rem` sets `.sb-ratio__options` to `repeat(2` and `.sb-ratio__platforms` to `position: static`; the base `.sb-ratio__platforms` is clipped; the base `.sb-ratio__option` has `min-height: 44px` (4.3, 4.4, 15.6, 16.1, 16.2, 16.4 to 16.6, 16.8) |
| `tests/layoutCss.test.ts` (amendment, full-width Wide_Layout) | The rule `.sb-app[data-layout='wide'] .sb-panels` has `grid-template-columns` exactly `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` (whitespace-normalised) and `max-width: none`; no rule that applies in `wide` keeps a `1600px` max width on `.sb-panels` other than the base rule it overrides; `.sb-app[data-layout='wide'] .sb-export-panel` has `max-width: 45rem` and no `margin-inline: auto`. Width arithmetic from the parsed template (columns area = width − 48 − 40, no cap; tracks start at their minimums, side tracks grow in equal shares up to their maximums, the centre takes the rest) at 1280, 1366, 1440, 1920, and 2560 gives the table of "Wide column widths": Transcript ≥ 320 and ≤ 360, Preview content (centre − 42) ≥ 416, Scenes content (Scenes − 50) = 332 at 1280 and 384 from 1366, the three widths plus 88 equal the viewport width (4.7 to 4.10) |
| `tests/layoutCss.test.ts` (amendment, full-height Preview) | The rule `.sb-app[data-layout='wide'] .sb-panels` has `grid-template-areas` with exactly two rows, `transcript preview scenes` and `transcript preview download` (quotes and whitespace normalised), and `grid-template-rows` containing `var(--sb-scenes-min)`, `1fr`, `fit-content(`, `var(--sb-download-min)`, and `60%`; `.sb-app[data-layout='wide'] .sb-column` has `display: contents`; `.sb-app[data-layout='wide'] .sb-panel--preview` has `grid-area: preview` and `.sb-app[data-layout='wide'] .sb-panel--download` has `grid-area: download`; the only rule with a `max-height` on `.sb-panel--download` is `.sb-app[data-layout='medium'] .sb-column > .sb-panel--download` (using `var(--sb-download-min)`, `50%`, and `var(--sb-preview-need)`), so no Download cap applies in `wide`; no rule selecting `.sb-export-panel` under `[data-layout='wide']` sets `max-width`; the base `@container (max-width: 520px)` rule still sets `.sb-format__options` to one column. Replaces the 45rem case and the `:not([data-layout='compact'])` selector of the column-heights case (4.3, 4.10 to 4.13, 15.6) |
| `tests/App.layout.test.tsx` (amendment, full-height Preview) | In `wide` (fake 1440x900 viewport): the Preview and Download Panels are still children of `.sb-column`, and the Panel DOM order is still Transcript, Preview, Download, Scenes; Tab from the last control of the Preview_Panel reaches the Download_Panel before the Scenes_Panel (checked with `compareDocumentPosition`, since jsdom has no layout) (10.6) |

### Manual Chrome checklist

Run `pnpm build && pnpm preview`, open DevTools device toolbar, and for each size check that `[scrollX, scrollY, document.scrollingElement.scrollTop]` in the console stays `[0, 0, 0]` after scrolling with wheel, trackpad, touch emulation, and Space/Page Down outside the Panels.

1. Sizes: 320x320 (and 200% zoom), 375x667, 390x844, 844x390 (landscape phone: compact), 767x1024 (compact), 768x1024 (medium), 820x1180 (medium), 1024x768 (medium), 1279x800 (medium), 1280x800 (wide), 1440x900, 1920x1080, 2560x1440 (wide, Panels fill the window inside the frame padding; amended, was "content capped at 1600 px, centred"). In each: the frame ends at the viewport bottom, no root scrollbar, the right Layout_Mode, column widths at or above their minimums.
1a. Wide column widths (amended for the full-width Wide_Layout, Req 4.7 to 4.10): at 1280x800, 1366x768, 1440x900, 1600x900, 1920x1080, and 2560x1440 measure the Panel border boxes and `.sb-list__rows` `clientWidth` minus its 8 px padding in the Elements panel. Expected Transcript / centre / Scenes widths: 340 / 470 / 382 (1280), 360 / 484 / 434 (1366), 360 / 558 / 434 (1440), 360 / 718 / 434 (1600), 360 / 1038 / 434 (1920), 360 / 1678 / 434 (2560); Scene_List_Width about 332 at 1280 and 384 from 1366. From 1366 with the sample loaded the Current_Scene's row is one line tall (54 px) when unedited; an edited Current_Scene's row puts its actions on the second line at every wide size. The ratio picker is one row and the 16:9 stage is at least 240 px tall at 1280x800; at 1920x1080 and 2560x1440 the stage is centred and limited by height (full-height Preview amendment: the 16:9 stage is limited by width there; see item 1b). The Download_Panel content (`.sb-export-panel`) is at most 720 px wide and starts at the Panel's left padding, with the three format cards in one row. (Full-height Preview amendment: replaced by item 1b; the Download_Panel is in the right column and its cards are stacked.)
1b. Full-height Preview (amendment, Req 4.1, 4.10 to 4.12): at 1280x800, 1440x900, 1920x1080, 2560x1440, and 1280x560 with the sample loaded and no notices, check that the centre column holds only the Preview_Panel from the top to the bottom of the Panel area and the right column shows the Scenes_Panel above the Download_Panel. Measure `.sb-player__stage-region` and `.sb-player__screen` for each Aspect_Ratio; expected screen sizes (± 4 px): 16:9 428 × 241, 9:16 252 × 448, 1:1 428 × 428, 4:5 358 × 448 (1280x800); 516 × 290, 308 × 548, 516 × 516, 438 × 548 (1440x900); 996 × 560, 410 × 728, 728 × 728, 582 × 728 (1920x1080); 1636 × 920, 612 × 1088, 1088 × 1088, 870 × 1088 (2560x1440); 370 × 208 for 16:9 at 1280x560 with no Preview scroll. If the Stage_Region height differs from "viewport height − 352" by more than 8 px, record the measured Preview content height and correct the table in "Wide column heights". Expected Download_Panel / Scenes_Panel heights with "Video" chosen: 437 / 271 (1280x800, Download scrolls about 60 px to its button), 478 / 330 (1440x900, Download button visible without scrolling), 478 / 510 (1920x1080), 478 / 870 (2560x1440), 260 / 208 (1280x560). The three format cards are stacked in one column, the SRT/WebVTT pills wrap without clipping, and choosing "Subtitles" or starting a render makes the Download_Panel scroll while the Scenes_Panel shrinks to no less than 208 px. Tab from the Player's Next button goes to the first Download control, then to the Scenes_Panel. With the offline-ready notice shown, the Download button scrolls clear of it. The scene rows look as before at 1366x768 and 1440x900 (same widths). Medium (1024x768, 1080x802) and compact (390x844) look as before.
2. Each Scroll_Region scrolls on its own, shows a scrollbar, and stops at its ends without moving the page (Transcript with a long transcript, Scenes with 100 scenes, Download with all notices, Preview at a short height).
3. Player: all four ratios fill the stage region by width or height; at a very short window the Preview_Panel scrolls and the stage stays 120 px tall.
3a. Medium fit (amendment, Req 15): at 1080x802 and 1024x768 with the sample loaded and no notices, measure in the Elements panel: the stage is at least 240 px (1080x802) and 220 px (1024x768) tall for each ratio; the Preview_Panel `scrollHeight` equals its `clientHeight` (controls and position visible); the Transcript_Panel shows "Load sample", "Clear", and the saved note without scrolling; the Scenes_Panel is at least 208 px and the Download_Panel at least 160 px tall and scrolls. Compare the measured Preview content without the stage (expected about 280 px) and the Transcript content (461 px) with `--sb-preview-need` and `--sb-transcript-need`, and adjust the constants if they differ by more than their slack. Repeat at 1280x800 and 1440x900 (wide) and at 768x1024 (medium portrait) and check nothing is clipped.
3b. Ratio_Options (amendment, Req 16): at 1024, 1080, 1280, 1440, and 1920 px wide the picker is one row with "16:9 Landscape", "9:16 Portrait", "1:1 Square", "4:5 Portrait post" in full and no "…"; at 390x844 and in a 768x1024 window it is two rows of two with the platform lists wrapping; VoiceOver reads "16:9 Landscape · YouTube" in both arrangements; in `compact` the Download_Panel fills the Panel area (the old 50% cap is gone).
4. Compact: tabs switch Panels; an open Scene_Editor with unsaved text survives switching; start a render, switch to Scenes, watch the Download tab percentage, and the "New result" dot after it ends.
5. Keyboard (real Android Chrome and iOS Safari devices): focus the transcript and a scene editor field; the field stays visible above the keyboard, the Tab_Bar hides, and after closing the keyboard the Tab_Bar returns and the page is not shifted.
6. Notices: trigger the offline-ready notice and the update toast; the last controls of each bottom Scroll_Region can scroll clear of them; in compact the notices sit above the Tab_Bar.
7. Replace_Confirmation: open via `./?text=Hello.` with a transcript present; the page does not scroll; focus returns as in Req 9.5.
8. Installed window, Window_Controls_Overlay on and off; iOS standalone with notch and home indicator.
9. Sub-path: `pnpm exec vite preview --base /scenebeat/`, repeat step 1 at two sizes, then `pnpm check:pwa`.
10. Keyboard-only pass in wide, medium, and compact: tab order follows Req 10.6 (in wide: Transcript, Preview, Download at the bottom right, then Scenes), focus outlines are not cut at Scroll_Region edges, and arrow keys move between tabs.

## Repository and Documentation Changes

| Path | Change |
|---|---|
| `src/core/` | New: `layoutMode.ts`, `stageFit.ts`, `panelState.ts`, `viewportFit.ts`, `reveal.ts` |
| `src/layout/` | New: `deps.ts`, `browserDeps.ts`, `useViewport.ts`, `useRootScrollLock.ts`, `useElementSize.ts` |
| `src/components/` | New: `AppBar.tsx`, `AppPanel.tsx`, `TabBar.tsx`. Changed: `App.tsx` (frame structure, `layout` prop, Panel_State wiring), `Player.tsx` (stage region and `fitStage`), `StoryboardList.tsx` and `SceneEditor.tsx` (`onReveal`), `NoticeArea.tsx` (`forwardRef`), and (amendment) `AspectRatioPicker.tsx` (hint split into Ratio_Kind and Ratio_Platforms) |
| `src/main.tsx` | Passes `createBrowserLayoutDeps()` as `layout` |
| `src/styles/app.css` | "Styling" section above, including "Amendment: column heights and Ratio_Options" and the full-width Wide_Layout rules |
| `index.html` | Unchanged (viewport tag, no `maximum-scale`) |
| `tests/` | New and extended tests listed above; new generators in `tests/properties/arbitraries.ts` |
| `package.json` | Unchanged; no new dependencies |
| `README.md` | Short note on the single-screen layout and the manual layout checklist; (full-width amendment) the "Wide" row of the layout table, layout checklist items 1 and 1a, and scene-list checklist item 1 follow "Wide column widths"; (full-height Preview amendment) the "Wide" row of the layout table says Preview fills the centre column and Scenes sits above Download on the right, item 1a drops the 720 px Download check, new item 1b follows the design's item 1b, and item 10 covers the wide tab order |
| `.kiro/steering/tech.md` | Add the `src/layout/` injection rule (`LayoutDeps`, only `browserDeps.ts` touches window size, `visualViewport`, root scroll, and `requestAnimationFrame` for layout) and the property range P66 to P72 for `scenebeat-app-layout`; next free number P73 |
| `.kiro/steering/structure.md` | Add `src/layout/`, the new core modules and components, and the spec folder `scenebeat-app-layout/` (Properties 66 to 72) |
| `.kiro/steering/product.md` | Describe the single-screen layout (three, two, or one Panel with the Tab_Bar) in item 8 "App-like layout"; (full-width amendment) say the wide columns fill the window, with fixed-width side columns and the centre column taking the rest; (full-height Preview amendment) "(Transcript | Preview | Scenes above Download)" for the wide columns |
