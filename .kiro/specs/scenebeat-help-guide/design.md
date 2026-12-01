# Design Document: scenebeat-help-guide

## Overview

This feature adds an in-app user guide. A question-mark Help_Button at the right end of the App_Bar opens the Help_Dialog: a modal dialog with a fixed header, a Table_Of_Contents, and one long Guide_Article in its own Scroll_Region. The article is typed TypeScript data (twelve Guide_Sections) rendered by a small React renderer, with eight Guide_Images captured from the real Production_Build by the existing Render_Script. It adds:

- `src/core/guide.ts`: the Guide_Content types, the Key_Name labels, the Table_Of_Contents derivation (`tableOfContents`, `sectionHeadingId`), and the Guide_Checker (`checkGuide`). Pure.
- `src/core/helpGate.ts`: the Help_Gate state machine (`helpGateStep`, `helpGateView`). Pure.
- `src/core/guideScroll.ts`: scroll arithmetic of the Article_Region (`sectionScrollTop`, `activeSectionIndex`, `scrollKeyTarget`). Pure.
- `src/content/guide.ts`: the Guide_Content (`GUIDE_SECTIONS`), English copy only.
- `src/content/guideImages.ts`: the Guide_Image_Definition (`GUIDE_IMAGES`), pure data shared by the app, the Render_Script, `pnpm check:pwa`, and the tests.
- Components `HelpButton`, `HelpDialog`, `GuideContents`, `GuideArticle`, `GuideFigure`, five inline icons, and a "Help guide" block in `src/styles/app.css`.
- Render_Script extensions: a `--set showcase|guide` option, three App_State additions (`panel` and `player` capture targets, `retemplate`), a keyboard step, a guide composition (`scripts/screenshots/guideLayouts.ts`, `guideComposition.ts`), a two-directory atomic swap, and `public/guide/`.
- `scripts/guideImageRules.ts` (Guide_Image_Checker) and two new `checkBuild` rules (Guide_Image rules on `dist/guide/`, precache coverage of every Guide_Image).

The scene pipeline, the Storyboard JSON, Saved_Work, the exports, the layout breakpoints, the Tab_Bar, the panels, the Player, Presenter_Mode, the Web_App_Manifest, the Showcase_Set and its rules, and the Service_Worker strategy do not change. No dependency is added and no network request is added to app code. `vite.config.ts` does not change: its precache glob already includes `guide/*.png`.

### Starting point (from reading the code)

- **App_Bar** (`src/components/AppBar.tsx`): `<header class="sb-appbar">` with `.sb-brand` (mark and name), a visually hidden `h1`, and `children` (the Install_UI slot). `App` passes `<InstallButton>` only in the `install-available` state; the iOS hint renders in `.sb-ios-row` below. CSS: `.sb-appbar` is a flex row (`gap: 12px`, `min-height: 44px`); `.sb-appbar .sb-install { margin-left: auto }` pushes the install UI right. Under `@media (display-mode: window-controls-overlay)` the bar becomes the Title_Bar_Region (`position: fixed`, `height: env(titlebar-area-height, 40px)`, `app-region: drag`) and `.sb-appbar button` already gets `app-region: no-drag`.
- **Replace_Confirmation** (`ConfirmReplaceDialog.tsx`): decides once per opening whether `HTMLDialogElement.prototype.showModal` exists; native path listens to `cancel` (prevents default, treats it as "Keep current"); fallback path renders `.sb-dialog-backdrop` with `role="dialog" aria-modal="true"` and handles Escape and a two-button Tab cycle itself. It focuses "Keep current" in a `useEffect` and restores the previously focused element on close if it is still connected. It renders outside `.sb-app`, after the Notice_Area.
- **Modal state in `App`**: `presenting` comes from `usePresenter`; a `useLayoutEffect` toggles `inert` on the App_Frame (`frameRef`) and the Notice_Area (`noticeRef`) while presenting; another layout effect focuses the Present_Button when `presenter.closeCount` grows. `useLaunchIntent(pwa.launch, { onConfirm: setPendingReplace, renderInProgress: locked || presenting, … })` opens the Replace_Confirmation; it already defers intents during a render and during Presenter_Mode.
- **Presenter keys**: `usePresenterKeys` subscribes to `deps.onKeyDown` only while `PresentationSurface` is mounted, so no Key_Map listener exists outside Presenter_Mode.
- **Editing_Session**: `SceneTextEditor` closes only on Save, Cancel, Enter, or Escape; it does not close on blur, so moving focus into a dialog keeps the draft.
- **Template_Chip** is a native `<select class="sb-chip" data-template data-row-control="chip">`; the row button (`.sb-list__row`, `data-row-control="select"`) precedes it in tab order. Edited rows carry `data-edited` and the Current_Scene `data-current` on `.sb-list__item`.
- **Theme tokens** (`:root` in `app.css`): `--sb-bg #121110`, `--sb-surface #1b1a18`, `--sb-surface-2 #242220`, `--sb-line #2f2c29`, `--sb-ink #f4f0e8`, `--sb-muted #a8a196`, `--sb-faint #6f6a62`, `--sb-accent #ff8a3d`, template colours (`--sb-c-big-number #ffb547`, `--sb-c-keyword-highlight #4fd1b5`, `--sb-c-quote #ff7a90`, `--sb-c-timeline #6cb4ff`), `--sb-radius 16px`, `--sb-radius-sm 10px`, `--sb-ease`, `--sb-font` (system stack). Global `:focus-visible { outline: 2px solid var(--sb-accent) }`. The `sb-dialog-in` keyframes (opacity 0 and scale 0.97 to none, 180 ms) and a reduced-motion rule (150 ms fade) exist for `.sb-dialog`. Container queries are already used (`@container sb-scenes`).
- **Contrast of the proposed colours** (WCAG formula, as `src/core/contrast.ts` computes it): ink on surface 15.30:1, muted on surface 6.79:1, muted on bg 7.37:1, accent on surface 7.42:1, faint on surface 3.24:1 (so faint is never used for text). On 8% tinted note backgrounds: teal 7.93:1, amber 8.50:1, accent 6.55:1, and ink at least 13.1:1.
- **Precache**: `vite.config.ts` has `globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}']` and `globIgnores: ['og-image.png', 'screenshots/**']`, so `dist/guide/*.png` is precached with no config change. Workbox's default `maximumFileSizeToCacheInBytes` is 2 MiB per file, above the 512 KiB Guide_Image limit.
- **Build_Checker** (`scripts/check-pwa-build.ts`): pure `checkBuild(files)` with six numbered checks; `precacheUrls(sw)`, `normalise` (drops `./`), and a `main` that prints problems. Precache coverage is checked only for `.html/.js/.css` and `icons/`.
- **Render_Script** (`scripts/render-screenshots.ts`): checks `dist/index.html`, finds Chrome, runs static `checkComposition`, starts the Capture_Server (`sw.js` blocked), launches Chrome, and for each `ShowcaseEntry` runs `planCapture` per App_State (fresh load per state), proves a settled frame (two equal captures 300 ms apart), composes in the same page (`Page.setDocumentContent`, dpr 1), checks with `checkScreenshots`, and swaps `public/screenshots/` with `replaceDirectory` (one directory). `--out-dir` writes the Showcase_Set elsewhere.
- **App_State** (`src/pwa/showcase.ts`): `{ layout, ratio, panel?, select?, present?, listAtTop?, capture: 'frame' | 'stage' | 'surface' }`; `captureViewport(state, form)` gives 1280x800, 1280x720 (wide presentation), or 390x844, always dpr 2. `CAPTURE_SELECTOR` maps the three targets to `:root`, `.sb-player__screen`, `.sb-present`.
- **Wide geometry at 1280x800** (README manual layout checklist): Transcript, centre, and Scenes columns are 340, 470, and 382 CSS px wide; Scenes is 271 px and Download 437 px tall; Stage_Frames are 428x241 (16:9), 252x448 (9:16), 428x428 (1:1), and 358x448 (4:5). The Player (`section.sb-player`) holds the stage region, the progress dots, and the controls.
- **Measured PNG sizes** of the current Showcase_Set: `wide-2-styles.png` (four Stage_Frames, 1280x720) 527 KB, `wide-3-present.png` (mostly stage) 481 KB, `wide-1-instant.png` and `wide-4-export.png` (mostly UI) 227 and 241 KB. Film grain makes stage pixels expensive (about 0.75 byte per pixel after a 2× downscale) while flat UI costs about 0.25 byte per pixel. These numbers set the Guide_Image sizes below.
- **Sample transcript**: scene 1 is `timeline` ("… Kiroween 2026."), scene 2 `keyword-highlight` ("Tonight we talk about spooky prototypes and spec-driven development."), scene 3 `quote`, scene 4 `big-number` ("… 45% fewer bugs …").

### Decisions

Decisions 1 to 9 and the eleven "Choices made in this document" are in requirements.md. The two Open Questions are resolved by the owner:

| # | Decision | Effect on the design |
|---|---|---|
| D10 (was Open Question 1) | Precache the Guide_Images, within the 2 MiB Guide_Image_Budget. | `dist/guide/*.png` stays in the Workbox glob; `checkBuild` reports any Guide_Image missing from the precache; image sizes are chosen so the set is estimated at 1.70 MiB (1.75 MiB as committed). |
| D11 (was Open Question 2) | The `ai-assistant` Guide_Section ships with or after the WebMCP tools; `scenebeat-webmcp` is designed in parallel and both specs ship in the same release. | The section text names the Tool_Catalog's tool names from `scenebeat-webmcp` requirement 3.1, and the test that pins them to the real catalog is ordered after the catalog task. If WebMCP slips out of the release, the section and its entry in the order test are removed until it ships (the requirements' recommended default). |

Design choices where the requirements are silent:

| Choice | Decision | Reason |
|---|---|---|
| Where the content lives | Types and pure functions in `src/core/guide.ts`; copy in `src/content/guide.ts`; image definition in `src/content/guideImages.ts` | Core logic stays pure in `src/core/` (tech rule); `src/content/` holds data only, so editing copy never touches logic. `guideImages.ts` has no `node:` import (criterion 10.9) and only `import type` from `src/pwa/showcase.ts`. |
| Bundling | Static import of the guide into the main bundle (about 30 KB of text before compression) | A dynamic `import()` would add a Suspense state and a loading path for about 10 KB gzipped; the precache holds the bundle anyway. |
| Image format and composition | Every Guide_Image is composed: each App_Capture is scaled with `contain` into a fixed tile on the `#121110` background, in a page rendered at dpr 1 and the exact output size | Element sizes vary with CSS, but the definition fixes pixel sizes (criteria 9.2, 10.5). Scaling down (never up) also keeps grain-heavy stages inside the byte budget. |
| Capture of the edited row | Select scene 2, press Tab to reach its chip, type `q` (type-ahead to "Quote") | A native `<select>` popup is not drawn in headless Chrome; type-ahead on a closed `<select>` changes the value and fires `change`, a user-equivalent keyboard action. |
| Two sets, one swap | `replaceDirectories` stages both sets and swaps them together, rolling back the first swap if the second fails | Criterion 10.6 requires both directories unchanged on any failure. |
| Dialog lifetime | Mounted only while open; the Article_Region scroll offset is kept in an `App` ref | Unmounting matches the Replace_Confirmation pattern and guarantees no image request before the first opening (criterion 9.6); the ref restores the position within the page load (criterion 2.10). |
| Table_Of_Contents placement | One DOM: the `nav` is the first child of the Article_Region; a container query on the dialog (`min-width: 720px`, not in compact) turns the region into two columns with the `nav` sticky | Criteria 4.4 and 4.5 without duplicating the list; the 720 px threshold is a dialog width, not a Layout_Mode breakpoint (criterion 4.3). |
| Section tracking | The Contents_Link of the section under the top of the Article_Region gets `aria-current="location"` (scroll spy computed from heading offsets on `scroll`) | Shows where the reader is in the long article; pure `activeSectionIndex` keeps it testable. |
| Keyboard scrolling | The Article_Region is focusable (`tabIndex=0`); while focus is on the dialog title, scroll keys scroll the Article_Region (`scrollKeyTarget`) | Focus starts on the title, which sits outside the scroller; without this, Arrow and Page keys would do nothing until the reader tabs into the article (criterion 3.3). |
| Help_Button size | 40x40 CSS px with a fine pointer, 44x44 with a coarse pointer, 32x32 inside the Window_Controls_Overlay title bar | Meets criterion 1.3 and matches the install dismiss button (40 px); the title bar is about 33 px tall. |
| Narrow App_Bar | The App_Bar is an inline-size container; below 23rem of bar width, when the Install_UI is shown, the brand name becomes visually hidden (the mark stays) and gaps shrink to 8 px | At 320 to 375 px the brand, "Install app", its dismiss button, and the Help_Button need about 358 px; collapsing the name keeps one unclipped line (criterion 1.8). |
| WebMCP and help | Any Replace_Confirmation (Launch_Intent or Agent_Confirmation) and any Presenter_Mode start (button or `start_presentation`) closes the Help_Dialog | The WebMCP Tool_Gate does not know the Help_Dialog, so the Help_Gate enforces one modal surface at a time from the app side (criteria 3.5, 3.9). |

## Architecture

```mermaid
flowchart TB
  subgraph content["src/content (data)"]
    GC["guide.ts<br/>GUIDE_SECTIONS"]
    GI["guideImages.ts<br/>GUIDE_IMAGES · guideImageUrl · displaySize"]
  end
  subgraph core["src/core (pure)"]
    G["guide.ts<br/>types · KEY_LABELS · tableOfContents · sectionHeadingId · checkGuide"]
    HG["helpGate.ts<br/>helpGateStep · helpGateView"]
    GS["guideScroll.ts<br/>sectionScrollTop · activeSectionIndex · scrollKeyTarget"]
    KM["presenterKeys.ts (unchanged)<br/>NEXT_KEYS · PREVIOUS_KEYS"]
    AR["aspectRatio.ts · exportFilename.ts (unchanged)"]
  end
  subgraph ui["src/components"]
    APP["App.tsx<br/>help gate wiring · inert · focus return"]
    HB["HelpButton.tsx"]
    HD["HelpDialog.tsx"]
    TOC["GuideContents.tsx"]
    ART["GuideArticle.tsx"]
    FIG["GuideFigure.tsx"]
  end
  SHOW["src/pwa/showcase.ts<br/>AppState (+ panel, player, retemplate)"]
  subgraph scripts["scripts/"]
    RULES["guideImageRules.ts<br/>checkGuideImages"]
    IMG["imageSize.ts (unchanged)"]
    CHK["check-pwa-build.ts<br/>+ guide rules, guide precache"]
    LAYG["screenshots/guideLayouts.ts<br/>GUIDE_LAYOUTS · NOMINAL_CAPTURE"]
    COMPG["screenshots/guideComposition.ts<br/>checkGuideComposition · buildGuideImageHtml"]
    PLAN["screenshots/appStates.ts<br/>+ key step · retemplate · captureSelector"]
    PAGE["screenshots/page.ts<br/>+ press"]
    WR["screenshots/writeSet.ts<br/>+ replaceDirectories"]
    CLI["render-screenshots.ts<br/>+ --set · guide set"]
  end
  PUB["public/guide/*.png (committed)"]
  GC --> G
  GI --> SHOW
  APP --> HB & HD & HG
  HD --> TOC & ART & GS
  ART --> FIG & G & GC
  FIG --> GI
  TOC --> G
  RULES --> IMG & GI
  CHK --> RULES
  COMPG --> LAYG --> GI
  CLI --> PLAN & PAGE & COMPG & RULES & WR & GI
  CLI --> PUB
  FIG -. "./guide/<file> (lazy, precached)" .-> PUB
```

### Module boundaries

- `src/core/guide.ts`, `helpGate.ts`, `guideScroll.ts`: no React, DOM, clock, or I/O; every function is total (no throw) for any input, including malformed values typed as `unknown` at the boundary of `checkGuide`.
- `src/content/*.ts`: data plus two tiny pure helpers; `guideImages.ts` imports only types (`AppState` from `src/pwa/showcase.ts`). Nothing in `src/content/` imports React or `node:`.
- Components receive data through props with defaults (`sections = GUIDE_SECTIONS`, `images = GUIDE_IMAGES`), so tests can pass small fixtures.
- `scripts/` may import `src/`; `src/` never imports `scripts/`. The Guide_Image_Checker lives in `scripts/` because it reads image headers with `scripts/imageSize.ts`; the app never needs it.
- No test launches Chrome, binds a port, or runs the Render_Script (install-showcase criterion 8.8 unchanged).

### Opening and closing

```mermaid
sequenceDiagram
  participant U as User
  participant HB as HelpButton
  participant APP as App (helpGate reducer)
  participant HD as HelpDialog
  participant R as Article_Region
  U->>HB: click / Enter / Space
  HB->>APP: dispatch open-help
  APP->>APP: helpGateStep → help: true (ignored while confirm or presenting)
  APP->>HD: render open (outside .sb-app)
  HD->>HD: useLayoutEffect: showModal() (or fallback), restore R.scrollTop from memory
  HD->>HD: title.focus({ preventScroll: true })
  APP->>APP: useLayoutEffect: inert on App_Frame and Notice_Area
  U->>HD: Escape / "Close guide"
  HD->>APP: onClose → dispatch close-help (userCloses + 1)
  HD->>HD: cleanup: save R.scrollTop to memory, dialog.close()
  APP->>APP: inert off, then focus HelpButton (userCloses changed)
  Note over APP,HD: Launch_Intent needs confirmation: dispatch confirm-opened → help false (no focus return); ConfirmReplaceDialog focuses "Keep current"
```

### Render run (changes only)

```mermaid
sequenceDiagram
  participant CLI as render-screenshots main
  participant PG as CDP page session
  participant FS as public/screenshots + public/guide
  CLI->>CLI: parse --set (all | showcase | guide) else exit 1
  CLI->>CLI: dist check, Chrome lookup (unchanged)
  CLI->>CLI: static checks: checkComposition (showcase), def rules of checkGuideImages + checkGuideComposition(nominal) (guide)
  loop each selected entry, each App_State (memoised by form + state)
    PG->>PG: planCapture steps (+ key presses for retemplate), settle, clean check, stable capture of captureSelector(state)
  end
  loop each Guide_Image
    CLI->>CLI: checkGuideComposition(real capture sizes) → buildGuideImageHtml
    PG->>PG: viewport = image size at dpr 1, setContent, decode images, captureScreenshot (png)
    CLI->>CLI: readImageSize = definition size?
  end
  CLI->>CLI: checkScreenshots (showcase) and checkGuideImages(GUIDE_IMAGES, staged guide) → any problem: exit 1
  CLI->>FS: replaceDirectories([screenshots?, guide?]) (all or nothing)
  CLI->>CLI: print each file, size, KB, and the guide total against 2048 KB
```

## Components and Interfaces

### `src/core/guide.ts` (new): Guide_Content model, Table_Of_Contents, Guide_Checker

```ts
/** Inline text: plain strings and four marked kinds. */
export type Inline =
  | string
  | { readonly k: 'strong'; readonly text: string }
  | { readonly k: 'code'; readonly text: string }
  /** A UI name exactly as the app shows it, e.g. "Load sample" (criterion 6.4). */
  | { readonly k: 'ui'; readonly text: string }
  /** One key or a chord, as KeyboardEvent.key values: ['ArrowRight'], ['Alt', 'ArrowDown']. */
  | { readonly k: 'keys'; readonly keys: readonly string[] };

export type RichText = readonly Inline[];

export type NoteTone = 'tip' | 'limit' | 'privacy';

export type GuideBlock =
  | { readonly kind: 'paragraph'; readonly text: RichText; readonly lead?: boolean }
  | { readonly kind: 'subheading'; readonly title: string }
  | { readonly kind: 'list'; readonly style: 'bullets' | 'steps'; readonly items: readonly RichText[] }
  | {
      readonly kind: 'table';
      /** Stable id for tests and the caption id, kebab-case, e.g. 'presenter-keys'. */
      readonly id: string;
      readonly caption: string;
      readonly header: readonly string[];
      readonly rows: readonly (readonly RichText[])[];
      /** The first cell of each row is a row header (`th scope="row"`). */
      readonly rowHeaders?: boolean;
    }
  | { readonly kind: 'note'; readonly tone: NoteTone; readonly title?: string; readonly text: RichText }
  /** Names a Guide_Image by file; alt text and caption come from the Guide_Image_Definition. */
  | { readonly kind: 'figure'; readonly file: string };

export interface GuideSection {
  readonly id: string;   // Section_Id
  readonly title: string;
  readonly blocks: readonly GuideBlock[];
}

/** The minimal image view the checker needs (GuideImage satisfies it). */
export interface GuideImageRef {
  readonly file: string;
  readonly alt: string;
  readonly caption: string;
}

/** Glyph shown in the key cap and the name read by assistive technology. */
export interface KeyLabel { glyph: string; name: string }
/** ArrowRight → { '→', 'Right arrow' }, ' ' → { 'Space', 'Space' }, PageDown → { 'Page Down', 'Page Down' }, Escape → { 'Esc', 'Escape' }, … */
export const KEY_LABELS: Readonly<Record<string, KeyLabel>>;
/** KEY_LABELS[key], else { glyph: key, name: key }. Total. */
export function keyLabel(key: string): KeyLabel;
/** Default note titles: tip "Tip", limit "Browser support", privacy "Privacy". */
export const NOTE_TITLES: Readonly<Record<NoteTone, string>>;

export const SECTION_ID_PATTERN: RegExp; // /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const HEADING_ID_PREFIX = 'sb-guide-';
/** `sb-guide-<id>`. */
export function sectionHeadingId(sectionId: string): string;

export interface ContentsEntry { id: string; title: string; headingId: string }
/** One entry per section, in order (criteria 5.1, 5.6). Total: non-array input gives []. */
export function tableOfContents(sections: readonly GuideSection[]): ContentsEntry[];

export type GuideRule =
  | 'duplicate-id' | 'id-format' | 'empty-title' | 'empty-subheading' | 'empty-section'
  | 'ragged-table' | 'unknown-figure'
  | 'empty-alt' | 'long-alt' | 'empty-caption' | 'unused-image';

export interface GuideProblem {
  /** The Section_Id for section rules (or `#<index>` when the id is not a string); the file for image rules. */
  subject: string;
  rule: GuideRule;
  message: string;
}

export const MAX_ALT_LENGTH = 250; // code points

/** Pure, deterministic, never throws (criteria 6.6 to 6.9). */
export function checkGuide(sections: unknown, images: unknown): GuideProblem[];
/** `guide <subject>: [<rule>] <message>`. */
export function formatGuideProblem(p: GuideProblem): string;
```

`KEY_LABELS` covers every key the guide names: `ArrowRight`, `ArrowLeft`, `ArrowUp`, `ArrowDown` (glyphs `→ ← ↑ ↓`, names "Right arrow" and so on), `PageDown`, `PageUp`, `' '` ("Space"), `Enter`, `Backspace`, `Home`, `End`, `Escape` ("Esc", read "Escape"), `Tab`, `Alt`, `Shift`. Storing `KeyboardEvent.key` values in the content lets the tests compare a table cell with `NEXT_KEYS` directly.

### `src/core/helpGate.ts` (new): Help_Gate

```ts
export interface HelpGateState {
  readonly help: boolean;        // Help_Dialog open
  readonly confirm: boolean;     // a Replace_Confirmation is open
  readonly presenting: boolean;  // Presenter_Mode is open
  /** Closes requested by the user (Escape, "Close guide"); each one returns focus to the Help_Button. */
  readonly userCloses: number;
}

export type HelpGateEvent =
  | { type: 'open-help' }
  | { type: 'close-help' }
  | { type: 'confirm-opened' } | { type: 'confirm-closed' }
  | { type: 'presenter-opened' } | { type: 'presenter-closed' }
  /** Mirrors the live app state: applies the opened/closed events that differ, confirm first. */
  | { type: 'sync'; confirm: boolean; presenting: boolean };

export const INITIAL_HELP_GATE: HelpGateState; // all false, userCloses 0

/** Pure; returns the same object when nothing changes. */
export function helpGateStep(s: HelpGateState, e: HelpGateEvent): HelpGateState;

export interface HelpGateView {
  buttonShown: boolean;   // !presenting (criterion 3.1)
  buttonEnabled: boolean; // always true when shown (criterion 1.7)
  dialogOpen: boolean;    // help && !confirm && !presenting
}
export function helpGateView(s: HelpGateState): HelpGateView;
```

| Event | Rule |
|---|---|
| `open-help` | sets `help` only when `!confirm && !presenting`; otherwise unchanged |
| `close-help` | when `help`: `help = false`, `userCloses + 1`; otherwise unchanged |
| `confirm-opened` | ignored while `presenting` (Launch_Intents are deferred then); else `confirm = true`, `help = false` (no `userCloses` change, criterion 3.6) |
| `confirm-closed` | `confirm = false` |
| `presenter-opened` | ignored while `confirm` (the Present_Button is inert and WebMCP blocks `start_presentation`); else `presenting = true`, `help = false` |
| `presenter-closed` | `presenting = false` |
| `sync` | the `confirm-*` event when `confirm` differs, then the `presenter-*` event when `presenting` differs |

### `src/core/guideScroll.ts` (new)

```ts
export interface RegionMetrics { scrollTop: number; clientHeight: number; scrollHeight: number }

/** Clamped scrollTop that puts a heading at `headingOffset` (px from the region's content top) `gap` px below the region top (criterion 5.2). */
export function sectionScrollTop(headingOffset: number, gap: number, m: RegionMetrics): number;

/** Index of the last heading whose offset ≤ scrollTop + threshold; 0 when none; -1 for an empty list. */
export function activeSectionIndex(headingOffsets: readonly number[], scrollTop: number, threshold: number): number;

export interface ScrollKey { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }
/**
 * New scrollTop for a scroll key pressed while focus is outside the Article_Region:
 * ArrowDown/ArrowUp ± 40, PageDown/PageUp and Space/Shift+Space ± (clientHeight − 40),
 * Home 0, End scrollHeight − clientHeight; null for other keys or with Alt/Ctrl/Meta. Clamped.
 */
export function scrollKeyTarget(k: ScrollKey, m: RegionMetrics): number | null;
```

### `src/content/guide.ts` (new): Guide_Content

```ts
import type { GuideSection } from '../core/guide.ts';
/** The twelve Guide_Sections of criterion 7.1, in order. Text outline: Data Models. */
export const GUIDE_SECTIONS: readonly GuideSection[];
```

### `src/content/guideImages.ts` (new): Guide_Image_Definition

```ts
import type { AppState } from '../pwa/showcase.ts';

export type GuideImageId =
  | 'transcript-panel' | 'scene-styles' | 'scene-editing' | 'video-shapes'
  | 'preview-desktop' | 'preview-phone' | 'presenting' | 'download-panel';

export interface GuideImage {
  readonly id: GuideImageId;
  /** File name under public/guide/, e.g. 'scene-styles.png'. */
  readonly file: string;
  /** Pixel size of the PNG; Display_Size is half of each. */
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly caption: string;
  /** App_States in tile order (one per tile of its guide layout). */
  readonly captures: readonly AppState[];
}

/** In the order the figures appear in the Guide_Content. */
export const GUIDE_IMAGES: readonly GuideImage[];
export const GUIDE_IMAGE_DIR = 'guide';
/** `./guide/<file>` (criterion 9.5). */
export function guideImageUrl(file: string): string;
/** `{ width: width / 2, height: height / 2 }` (criterion 9.2). */
export function displaySize(image: Pick<GuideImage, 'width' | 'height'>): { width: number; height: number };
export function guideImageByFile(file: string, images?: readonly GuideImage[]): GuideImage | undefined;
```

### `src/pwa/showcase.ts` (changed): App_State additions

```ts
export type CaptureTarget = 'frame' | 'stage' | 'surface' | 'panel' | 'player';

export interface AppState {
  // … existing fields unchanged …
  /** After `select`: Tab from the row to its Template_Chip and type the first letter of this template's label. */
  retemplate?: SceneTemplate;
  /** 'panel' crops `[data-panel="<panel>"]` (panel required); 'player' crops `.sb-player`. */
  capture: CaptureTarget;
}
```

The Showcase_Definition entries do not change; `showcaseScreenshots()` output is byte-identical.

### Components (new)

```ts
// HelpButton.tsx
export interface HelpButtonProps { onOpen(): void }
/** `<button class="sb-help-button" aria-label="Help" title="Help">` with QuestionIcon; forwards its ref. */
export const HelpButton: React.ForwardRefExoticComponent<HelpButtonProps & React.RefAttributes<HTMLButtonElement>>;

// HelpDialog.tsx
export const HELP_TITLE = 'SceneBeat guide';
export const CLOSE_LABEL = 'Close guide';
export interface HelpDialogProps {
  open: boolean;              // nothing is rendered while false
  layout: LayoutMode;         // written to data-layout (criterion 4.3)
  onClose(): void;            // Escape, "Close guide", or a UA-initiated close
  /** Article_Region scrollTop kept for the page lifetime (criterion 2.10). */
  scrollMemory: { current: number };
  sections?: readonly GuideSection[]; // default GUIDE_SECTIONS
  images?: readonly GuideImage[];     // default GUIDE_IMAGES
}
export function HelpDialog(props: HelpDialogProps): JSX.Element | null;

// GuideContents.tsx
export interface GuideContentsProps {
  entries: readonly ContentsEntry[];
  activeIndex: number;                 // aria-current="location" on that link
  onNavigate(entry: ContentsEntry): void;
}
/** `<nav aria-label="Guide contents">` with an `ol` of `<a href="#sb-guide-<id>">`. */
export function GuideContents(props: GuideContentsProps): JSX.Element;

// GuideArticle.tsx
export interface GuideArticleProps { sections: readonly GuideSection[]; images: readonly GuideImage[]; labelledBy: string }
/** `<article>` of `<section aria-labelledby>` blocks; text content only (criterion 6.3). */
export function GuideArticle(props: GuideArticleProps): JSX.Element;

// GuideFigure.tsx
export interface GuideFigureProps { image: GuideImage | undefined; file: string }
/** `figure` with a reserved box, a lazy `img`, and `figcaption`; alt text in the box on load error (criterion 9.7). */
export function GuideFigure(props: GuideFigureProps): JSX.Element;
```

`icons.tsx` gains `QuestionIcon` (circle, question hook, dot), `CloseIcon` (two strokes), `TipIcon` (light bulb), `InfoIcon` (circled i), and `LockIcon`, all in the existing 24-unit, `aria-hidden`, `currentColor` style.

#### HelpDialog DOM

```html
<dialog class="sb-help" data-layout="wide" aria-labelledby=":r1:">   <!-- or .sb-help-backdrop > div.sb-help.sb-help--fallback[role=dialog][aria-modal=true] -->
  <header class="sb-help__header">
    <span class="sb-help__mark" aria-hidden="true"></span>
    <h2 id=":r1:" class="sb-help__title" tabindex="-1">SceneBeat guide</h2>
    <button class="sb-help__close" aria-label="Close guide" title="Close guide"><CloseIcon/></button>
  </header>
  <div class="sb-help__region" data-scroll-region tabindex="0" role="region" aria-label="Guide article">
    <div class="sb-help__layout">
      <nav class="sb-help__toc" aria-label="Guide contents">…</nav>
      <article class="sb-guide" aria-labelledby=":r1:">
        <section class="sb-guide__section" aria-labelledby="sb-guide-getting-started">
          <p class="sb-guide__eyebrow" aria-hidden="true">01</p>
          <h3 id="sb-guide-getting-started" class="sb-guide__h3" tabindex="-1">Getting started</h3>
          …blocks…
        </section>
      </article>
    </div>
  </div>
</dialog>
```

#### HelpDialog behaviour

- **Native or fallback** (criterion 2.2): decided once per opening with the same `nativeModalSupported()` test as `ConfirmReplaceDialog`.
- **Open** (`useLayoutEffect`, so it runs before `App`'s inert effect): `showModal()` (catching errors as `ConfirmReplaceDialog` does), set `region.scrollTop = scrollMemory.current`, then `title.focus({ preventScroll: true })` (criterion 2.4).
- **Close**: Escape on the native path arrives as `cancel` (default prevented, then `onClose`); a `close` event that React did not request (Chrome closes without a cancelable `cancel` on a repeated Escape) also calls `onClose`. Fallback path: Escape in `onKeyDown`. Cleanup stores `region.scrollTop` in `scrollMemory` and calls `dialog.close()`. Focus return is done by `App` (below), not by the dialog.
- **Focus trap** (criterion 2.5), both paths: on Tab, the focusables are `button:not([disabled]), a[href], [tabindex="0"]` inside the dialog in DOM order (close button, Contents_Links, Article_Region); Tab on the last moves to the first, Shift+Tab on the first (or on the title) moves to the last, and Tab from outside the list moves to the first.
- **Contents_Link** (criteria 5.2, 5.3): a plain primary click calls `preventDefault()`, sets `region.scrollTop = sectionScrollTop(offset, 16, metrics)` (smooth only through the CSS `scroll-behavior`, criterion 2.12), then focuses the `h3` with `preventScroll: true`. Clicks with a modifier key or a middle button keep the browser default (open in a new tab), which never changes this page's URL or history. No `scrollIntoView` is used, because it can scroll the `overflow: hidden` root.
- **Scroll keys** (criterion 3.3): `onKeyDown` on the dialog calls `scrollKeyTarget` only when `event.target` is the title or the dialog element; other targets (links, buttons, the region itself, a table container) keep native behaviour.
- **Scroll spy**: a passive `scroll` listener on the region reads each section heading's `offsetTop` (the region is `position: relative`) and sets `activeIndex = activeSectionIndex(offsets, scrollTop, 24)` when it changes.
- **No state access**: the dialog receives no app state and calls nothing but `onClose` (criterion 2.9).

#### GuideArticle rendering (criterion 6.2)

| Block | HTML |
|---|---|
| `paragraph` | `<p class="sb-guide__p">` (`sb-guide__lead` when `lead`) |
| `subheading` | `<h4 class="sb-guide__h4">` |
| `list` bullets / steps | `<ul class="sb-guide__list">` / `<ol class="sb-guide__steps">` of `<li>` |
| `table` | `<div class="sb-guide__table-wrap" role="region" tabindex="0" aria-labelledby="<captionId>"><table class="sb-guide__table"><caption id="<captionId>">…</caption><thead><tr><th scope="col">…</th></tr></thead><tbody><tr><th scope="row">…</th><td>…</td></tr></tbody></table></div>`; caption id `sb-guide-table-<id>` |
| `note` | `<aside class="sb-guide__note" data-tone="<tone>" aria-labelledby="<noteTitleId>">` with the tone icon and `<p class="sb-guide__note-title">` |
| `figure` | `<GuideFigure>` |
| inline `strong` / `code` | `<strong>` / `<code>` |
| inline `ui` | `<strong class="sb-guide__ui">` |
| inline `keys` | `<kbd class="sb-key-combo">` of `<kbd class="sb-key"><span aria-hidden="true">→</span><span class="sb-visually-hidden">Right arrow</span></kbd>` joined by `+` |

Every string is a React text child; the renderer has no `dangerouslySetInnerHTML`, no `innerHTML`, and no `href` other than the in-page `#sb-guide-…` Contents_Links (criteria 6.3, 6.5).

#### GuideFigure

```html
<figure class="sb-guide__figure">
  <div class="sb-guide__mat">
    <div class="sb-guide__frame" style="aspect-ratio: 760 / 540; max-width: 380px" data-state="loading|loaded|error">
      <img src="./guide/scene-editing.png" width="380" height="270" alt="…" loading="lazy" decoding="async">
      <!-- error: <p class="sb-guide__fallback">alt text</p> instead of the img -->
    </div>
  </div>
  <figcaption class="sb-guide__caption">…</figcaption>
</figure>
```

`width` and `height` are the Display_Size (criterion 9.2). An unknown `file` renders the box with the text "Image not available" (the Guide_Checker test keeps this from shipping).

### `src/components/App.tsx` (changed)

- State: `const [helpState, dispatchHelp] = useReducer(helpGateStep, INITIAL_HELP_GATE)`. During render, `const gate = helpGateStep(helpState, { type: 'sync', confirm: confirmOpen, presenting })` where `confirmOpen` is true for every open Replace_Confirmation (today `pendingReplace !== null`; the WebMCP design adds its Agent_Confirmation to the same flag); a layout effect dispatches the same `sync` when `gate !== helpState`. Rendering always uses `helpGateView(gate)`, so no commit shows two modal surfaces.
- `onConfirm` passed to `useLaunchIntent` stays `setPendingReplace`; the `sync` closes the Help_Dialog in the same commit that mounts the Replace_Confirmation (criterion 3.5). The Help_Dialog's cleanup runs before the confirmation's mount effect, so "Keep current" receives focus (criterion 3.6).
- Inert: the existing layout effect becomes `const modal = presenting || view.dialogOpen` for both the App_Frame and the Notice_Area (criteria 2.1, 3.2, 3.4 via the native modal or the confirmation's own modality).
- Focus return: a layout effect after the inert effect focuses `helpButtonRef` when `gate.userCloses` grows (criterion 2.7).
- Rendering: `<AppBar>{install}{view.buttonShown && <HelpButton ref={helpButtonRef} onOpen={() => dispatchHelp({ type: 'open-help' })} />}</AppBar>` (last child, criterion 1.1); `<HelpDialog open={view.dialogOpen} layout={mode} onClose={() => dispatchHelp({ type: 'close-help' })} scrollMemory={helpScrollRef} />` after `ConfirmReplaceDialog`.
- Nothing else changes: playback, panels, Saved_Work, and the Render_Job are not touched by opening or closing (criterion 2.9). `usePwa` is unchanged, so the Update_Prompt's Reload rules stay as they are.

### `src/styles/app.css` (changed): App_Bar and the Help guide block

Visual specification (all sizes in `rem` follow the browser text size; the root `font-size` stays `100%`):

| Element | Style |
|---|---|
| `.sb-appbar` | adds `container: sb-appbar / inline-size` |
| `.sb-help-button` | 40x40 (44x44 under `@media (pointer: coarse)`), `border-radius: 999px`, transparent, `color: var(--sb-muted)` (7.37:1 on bg), `margin-left: auto`; hover (fine pointer) `background: var(--sb-surface-2)`, `color: var(--sb-ink)`; `.sb-install + .sb-help-button { margin-left: 0 }`; WCO: 32x32 |
| narrow bar | `@container sb-appbar (width < 23rem)`: `.sb-appbar:has(.sb-install)` gap 8 px and `.sb-brand__name` visually hidden |
| `.sb-help` (wide, medium) | `width: min(960px, 100vw - 48px)`; `height: min(100dvh - 48px, 60rem)`; `max-width/max-height: none`; `margin: auto`; `padding: 0`; `display: flex; flex-direction: column`; `overflow: hidden`; `border: 1px solid var(--sb-line)`; `border-radius: 20px`; `background: var(--sb-surface)`; `box-shadow: 0 32px 80px rgba(0,0,0,.6)`; `container: sb-help / inline-size` |
| `.sb-help::backdrop`, `.sb-help-backdrop` | `rgba(8, 7, 6, 0.72)`; fallback backdrop fixed, `z-index: 100`, grid centring |
| `.sb-help[data-layout='compact']` | `width: 100%; height: 100%` (`100dvh`, `100vh` fallback), `margin: 0`, `border: 0`, `border-radius: 0` |
| `.sb-help__header` | `flex: none`, `min-height: 3.5rem`, flex row, gap 12 px, padding `0 12px 0 20px` (compact: plus `env(safe-area-inset-top)` on top and the left/right insets), `border-bottom: 1px solid var(--sb-line)`, `background: radial-gradient(120% 140% at 0% 0%, rgba(255,138,61,.08), transparent 55%), var(--sb-surface)` |
| `.sb-help__mark` | 18x18 accent rounded square (the brand mark at a smaller size) |
| `.sb-help__title` | `1rem`, weight 650, `letter-spacing: -0.01em`, margin 0; `:focus-visible` outline offset 4 px |
| `.sb-help__close` | 40x40 round ghost button (44 coarse), `margin-left: auto`, muted icon, ink on hover |
| `.sb-help__region` | `flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; position: relative; container: sb-help-region / size`; padding `2rem 2.5rem 3rem` (compact `1.25rem max(1rem, insets) calc(2rem + env(safe-area-inset-bottom))`); `@media (prefers-reduced-motion: no-preference) { scroll-behavior: smooth }`; `:focus-visible` outline `inset` |
| `.sb-help__layout` | stacked by default (TOC card, then article), `max-width: 72ch` centred |
| TOC column | `@container sb-help (min-width: 720px)`: `.sb-help:not([data-layout='compact']) .sb-help__layout { display: grid; grid-template-columns: min(14rem, 26%) minmax(0, 72ch); gap: 3rem; max-width: none; justify-content: center }`, and `.sb-help__toc { position: sticky; top: 0; align-self: start; max-height: 100cqb; overflow-y: auto }` |
| `.sb-help__toc` (stacked) | card: `background: var(--sb-surface-2)`, 1 px line border, radius 14 px, padding 1rem 1.25rem, margin-bottom 2.5rem; the `ol` in two columns when `@container sb-help-region (min-width: 34rem)` |
| TOC label and links | label "Contents" `0.75rem`, weight 700, uppercase, `letter-spacing: .08em`, muted; links `0.9375rem/1.4`, muted, no underline, padding `.375rem .75rem`, `border-left: 2px solid transparent`; number span tabular, `0.8125rem`; hover ink; `[aria-current='location']` ink with accent left border (column mode only) |
| `.sb-guide__section` | `+ .sb-guide__section`: `margin-top: 3rem; padding-top: 2.5rem; border-top: 1px solid var(--sb-line)` |
| `.sb-guide__eyebrow` | `0.75rem`, weight 700, accent, `letter-spacing: .1em`, tabular numbers, margin `0 0 .375rem` |
| `.sb-guide__h3` | `1.5rem/1.25`, weight 700, `letter-spacing: -0.015em`, margin `0 0 1rem`, `scroll-margin-top: 1rem` |
| `.sb-guide__h4` | `1.0625rem/1.35`, weight 650, margin `2rem 0 .5rem` |
| `.sb-guide__p`, lists | `1rem/1.65`, ink, margin `0 0 1rem`, `max-width: 68ch`; `.sb-guide__lead` `1.125rem/1.6` |
| `.sb-guide__list` | `padding-left: 1.25rem`; `li + li` margin `.375rem`; `li::marker` accent |
| `.sb-guide__steps` | `list-style: none`, CSS counter; each `li` has `padding-left: 2.25rem` and a `::before` number in a 1.5rem circle (`--sb-surface-2`, 1 px line border, accent `0.75rem` weight 700), like the app's step numbers |
| `.sb-guide__table-wrap` | `overflow-x: auto; overscroll-behavior-x: contain`, 1 px line border, radius 12 px, margin `1.25rem 0 1.5rem` |
| `.sb-guide__table` | `width: 100%; min-width: 30rem; border-collapse: collapse; font-size: .9375rem; line-height: 1.5`; `caption` `caption-side: top; text-align: left`, `0.875rem` weight 600 muted, padding `.75rem 1rem .25rem`; `th[scope=col]` `0.75rem` uppercase `.06em` muted weight 650, `background: #211f1d`, padding `.625rem 1rem`; cells padding `.625rem 1rem`, `vertical-align: top`, row borders 1 px line; `th[scope=row]` ink weight 600, `white-space: nowrap` |
| `kbd.sb-key` | inline-flex, `min-width: 1.75em`, `padding: .1em .45em`, `font: 600 .8125em/1.4 var(--sb-font)`, ink, `background: linear-gradient(#2a2826, #201e1c)`, `border: 1px solid #3a3632`, `border-bottom-width: 2px`, `border-radius: 6px`, `box-shadow: inset 0 -1px 0 rgba(0,0,0,.35)`; ink on the key face 12.92:1; `.sb-key-combo` gap .25em with a muted `+` |
| `code` | `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` at `.875em`, `background: var(--sb-surface-2)`, padding `.1em .35em`, radius 5 px, `overflow-wrap: anywhere` (long file names reflow at 200%) |
| `.sb-guide__ui` | weight 600, ink |
| `.sb-guide__note` | grid `auto 1fr`, gap 12 px, padding `.875rem 1rem`, radius 12 px, `border-left: 3px solid <tone>`, background `<tone>` at 8% over the surface; title `0.875rem` weight 650 in the tone colour; body ink; tones: tip `--sb-c-keyword-highlight`, limit `--sb-c-big-number`, privacy `--sb-accent` |
| `.sb-guide__figure` | `margin: 1.75rem 0 2rem` |
| `.sb-guide__mat` | `display: flex; justify-content: center; padding: clamp(.5rem, 3cqi, 1.25rem)`, `background: radial-gradient(100% 80% at 50% 0%, rgba(255,138,61,.06), transparent 70%), var(--sb-bg)`, 1 px line border, radius 14 px |
| `.sb-guide__frame` | `width: 100%` with the inline `max-width` and `aspect-ratio`, radius 8 px, `overflow: hidden`, `background: var(--sb-surface-2)`, `box-shadow: 0 0 0 1px rgba(255,255,255,.06), 0 12px 32px rgba(0,0,0,.45)`; `img { display: block; width: 100%; height: 100% }` |
| `.sb-guide__fallback` | fills the frame, centred, padding 1rem, `0.875rem/1.5` muted |
| `.sb-guide__caption` | `0.875rem/1.5` muted, margin-top `.75rem`, `max-width: 60ch` |
| entrance | `.sb-help[open], .sb-help--fallback { animation: sb-dialog-in 180ms var(--sb-ease) both }`; `@media (prefers-reduced-motion: reduce) { animation: none }`; no exit animation (criteria 2.12, 2.13) |
| WCO | `@media (display-mode: window-controls-overlay)`: non-compact `.sb-help` gets `margin-top: calc(env(titlebar-area-y, 0px) + env(titlebar-area-height, 0px) + 16px)` and a height reduced by the same amount; compact header padding-top `max(env(safe-area-inset-top, 0px), env(titlebar-area-height, 0px))`, so the close button never sits under the window controls |

No rule in the block uses a `@media` width or height query, and the dialog follows `data-layout` (criterion 4.3). The only width threshold is the container query at 720 px of dialog width (criterion 4.4).

### `scripts/screenshots/appStates.ts` and `page.ts` (changed)

```ts
// appStates.ts
export type Step =
  | /* … existing kinds … */
  | { kind: 'key'; key: string; text?: string; label: string };   // Input.dispatchKeyEvent keyDown (+ char) and keyUp

export interface CleanExpectation {
  // … existing fields …
  /** The Current_Scene row must be edited (`.sb-list__item[data-current][data-edited]`). */
  editedCurrent?: boolean;
}

/** frame ':root', stage '.sb-player__screen', surface '.sb-present', panel `[data-panel="<panel>"]`, player '.sb-player'. */
export function captureSelector(state: AppState): string;
```

`CAPTURE_SELECTOR` keeps its three entries for the Showcase_Set. For `retemplate`, `planCapture` appends after the select steps: `{ kind: 'key', key: 'Tab', label: 'Tab to Template_Chip' }`, `{ kind: 'key', key: 'q', text: 'q', label: 'Type-ahead Quote' }` (the first letter of `TEMPLATE_LABELS[template]`, lowercased), and `{ kind: 'wait-for', selector: '.sb-list__item[data-current][data-edited]', label: 'Edited current row' }`, then `park` and `blur`; `expect.editedCurrent = true`. The `CLEAN_CHECK_SOURCE` gains one clause for `editedCurrent`.

```ts
// page.ts
export interface CapturePage {
  // … existing methods …
  /** keyDown (with `text` when given, so type-ahead sees a character), then keyUp. */
  press(key: string, label: string, text?: string): Promise<void>;
}
```

### `scripts/screenshots/guideLayouts.ts` and `guideComposition.ts` (new)

```ts
// guideLayouts.ts
export interface GuideTile { box: Rect; radius: number }  // output px; capture i fills tile i
export interface GuideLayout { tiles: readonly GuideTile[] }
export const GUIDE_LAYOUTS: Readonly<Record<GuideImageId, GuideLayout>>;
/** Nominal CSS sizes for the static check: per capture target, panel, and ratio (Data Models). */
export function nominalCapture(state: AppState): CaptureSize;
export const GUIDE_BACKGROUND = '#121110';
export const MIN_TILE_SCALE = 0.25;  // at most 4× downscale from device pixels
export const MIN_TILE_FILL = 0.95;   // contained capture area / tile area

// guideComposition.ts
export type GuideCompositionRule = 'tile-count' | 'tile-bounds' | 'overlap' | 'upscale' | 'downscale' | 'fill';
export interface GuideCompositionProblem { rule: GuideCompositionRule; subject: string; message: string }

/** Contained placement: scale = min(tile w / capture w, tile h / capture h) in device px; centred. */
export function placeContained(tile: GuideTile, capture: CaptureSize): { scale: number; left: number; top: number; width: number; height: number };

/** Pure; rule table in Data Models. The 'fill' message names the tile size that would fit the capture exactly. */
export function checkGuideComposition(image: GuideImage, layout: GuideLayout, captures: readonly CaptureSize[]): GuideCompositionProblem[];

/** A complete HTML document of image.width × image.height px: background, one overflow-hidden tile per capture with its data: URL image. Deterministic; escapes nothing user-supplied (no text). */
export function buildGuideImageHtml(image: GuideImage, layout: GuideLayout, captures: readonly { size: CaptureSize; png: Uint8Array }[]): string;
```

### `scripts/guideImageRules.ts` (new): Guide_Image_Checker

```ts
export const MAX_GUIDE_IMAGE_BYTES = 524_288;   // 512 KiB
export const MAX_GUIDE_SET_BYTES = 2_097_152;   // 2 MiB
export const MAX_GUIDE_SIDE = 1600;

export type GuideImageRule =
  | 'missing-file' | 'format' | 'size' | 'odd-side' | 'max-side' | 'file-size'
  | 'total-size' | 'duplicate-file' | 'extra-file';

export interface GuideImageProblem { subject: string; rule: GuideImageRule; message: string }

/** Subset of GuideImage the checker reads. */
export interface GuideImageSpec { file: string; width: number; height: number }

/**
 * Pure and total. `files` maps every file name in the guide directory (public/guide/ or
 * dist/guide/, names without the directory) to its bytes (criteria 11.1, 11.2, 11.8).
 */
export function checkGuideImages(specs: unknown, files: ReadonlyMap<string, Uint8Array>): GuideImageProblem[];
/** `guide/<subject>: [<rule>] <message>`. */
export function formatGuideImageProblem(p: GuideImageProblem): string;
/** Rules that need no files: odd-side, max-side, duplicate-file (used before capturing). */
export const DEFINITION_RULES: readonly GuideImageRule[];
```

### `scripts/check-pwa-build.ts` (changed): Build_Checker

`checkBuild(files, options?: { guideImages?: readonly GuideImageSpec[] })` (default `GUIDE_IMAGES`) keeps checks 1 to 6 and their messages, and appends:

7. **Guide images** (criterion 11.5): `checkGuideImages(guideImages, files under 'guide/' with the prefix removed)`, each as `formatGuideImageProblem(p)`.
8. **Guide precache** (criteria 11.4, 11.5): for each spec whose `guide/<file>` is not a normalised precache URL: `sw.js: Guide_Image not precached: guide/<file>`.

Check 4 (screenshots and `og-image.png` excluded) is unchanged (criterion 11.7). The module comment lists checks 7 and 8.

### `scripts/screenshots/writeSet.ts` (changed)

```ts
export interface DirectoryJob {
  target: string;
  files: ReadonlyMap<string, Uint8Array>;
  staging: string;
  old: string;
}
/**
 * Writes every job's staging directory, then swaps the jobs in order. If a swap fails,
 * every job already swapped is moved back (target → staging, old → target) and the
 * failing job's old directory is restored; then the error is rethrown. On success every
 * old directory is removed (failures to remove are ignored).
 */
export function replaceDirectories(jobs: readonly DirectoryJob[], fs: FsOps): Promise<void>;
```

`replaceDirectory(target, files, dirs, fs)` becomes `replaceDirectories([{ target, files, ...dirs }], fs)` with the same behaviour and tests.

### `scripts/render-screenshots.ts` (changed)

```ts
export type RenderSet = 'all' | 'showcase' | 'guide';
/** `--set showcase`, `--set=guide`, absent → 'all'; any other value → null. */
export function parseSet(argv: readonly string[]): RenderSet | null;

export interface RenderOptions {
  root?: string;
  env?: { CHROME_PATH?: string };
  outDir?: string;       // Showcase_Set directory, default public/screenshots (unchanged)
  guideOutDir?: string;  // Guide_Image_Set directory, default public/guide (CLI --guide-out-dir)
}
```

Order of work (additions in bold), each failure printing one line naming the entry or Guide_Image id and file and returning 1:

0. **`parseSet` null → "Unknown --set value. Use --set showcase or --set guide." (before the dist check).**
1. `dist/index.html` missing (unchanged). 2. Chrome lookup (unchanged).
3. Static checks: `checkComposition` for the Showcase_Set when selected; **for the guide, `checkGuideImages(GUIDE_IMAGES, new Map())` filtered to `DEFINITION_RULES`, a layout check that every id has a `GUIDE_LAYOUTS` entry whose tile count equals its `captures` length, and `checkGuideComposition` with `nominalCapture` sizes.**
4. Captures. **App_States are memoised by `JSON.stringify([form, state])`, so W2 and `scene-styles` share their four Stage_Frame captures. A guide App_State's form is `narrow` for `layout: 'compact'`, else `wide`; its viewport is `captureViewport(state, form)` (criterion 10.3). The clip is `captureSelector(state)`'s rectangle (criterion 10.4).**
5. Showcase compositions (unchanged). **Guide compositions: `checkGuideComposition` with the real sizes, `buildGuideImageHtml`, viewport `image.width × image.height` at dpr 1, `setContent`, decode, `captureScreenshot` PNG, `readImageSize` equals the definition (criterion 10.5).**
6. `checkScreenshots` (unchanged); **`checkGuideImages(GUIDE_IMAGES, staged guide files)` (criterion 10.5).**
7. **`replaceDirectories` with the jobs of the selected sets (criterion 10.6).**
8. Print each Showcase file (unchanged); **print `public/guide/<file> <w>x<h> <n> KB` per Guide_Image and `Guide_Image_Set: <n> KB of 2048 KB` (criterion 10.7).**

The cleanup chain also removes `.guide-staging-<pid>` and `.guide-old-<pid>` (both under the repository root; `.gitignore` gains `.guide-*/`).

## Data Models

### Guide_Image_Definition (`GUIDE_IMAGES`)

All captures at device pixel ratio 2, reduced motion off, `./?action=sample`, playback paused, at least 1500 ms after the last interaction (criterion 10.2, inherited from `planCapture`).

| # | id / file | Section | App_State(s) | Viewport (CSS) | Capture target | Pixel size | Display_Size |
|---|---|---|---|---|---|---|---|
| 1 | `transcript-panel` / `transcript-panel.png` | getting-started | wide, 16:9, panel `transcript` | 1280x800 | panel `[data-panel="transcript"]` (340x708) | 512x1064 | 256x532 |
| 2 | `scene-styles` / `scene-styles.png` | scene-styles | 4× wide, 16:9, select `big-number`, `quote`, `timeline`, `keyword-highlight` | 1280x800 | stage (428x241) ×4 | 912x520 | 456x260 |
| 3 | `scene-editing` / `scene-editing.png` | editing-scenes | wide, 16:9, select `keyword-highlight` (scene 2), retemplate `quote`, panel `scenes` | 1280x800 | panel `[data-panel="scenes"]` (382x271) | 760x540 | 380x270 |
| 4 | `video-shapes` / `video-shapes.png` | video-shapes | 4× wide, select `big-number` (scene 4), ratio 16:9, 9:16, 1:1, 4:5 | 1280x800 | stage (428x241, 252x448, 428x428, 358x448) | 1272x296 | 636x148 |
| 5 | `preview-desktop` / `preview-desktop.png` | preview-playback | wide, 16:9, select `big-number` | 1280x800 | player `.sb-player` (about 428x540) | 658x830 | 329x415 |
| 6 | `preview-phone` / `preview-phone.png` | preview-playback | compact, 9:16, panel `preview`, select `big-number` | 390x844 | frame (390x844) | 468x1012 | 234x506 |
| 7 | `presenting` / `presenting.png` | presenting | wide, 16:9, select `quote`, present | 1280x720 | surface `.sb-present` (1280x720) | 896x504 | 448x252 |
| 8 | `download-panel` / `download-panel.png` | exporting | compact, 9:16, panel `download` | 390x844 | panel `[data-panel="download"]` (366x716) | 512x1002 | 256x501 |

Alt texts (each one or two sentences, at most 250 characters) and captions:

| id | Alt text | Caption |
|---|---|---|
| `transcript-panel` | The Transcript panel on a desktop screen, with the bilingual sample transcript in the text box and the Load sample and Clear buttons below it. | The Transcript panel. Paste your text into the box, or press Load sample to try the built-in example. |
| `scene-styles` | Four 16:9 scenes from the sample transcript: a big number showing 45%, a quote about haunted projects, a timeline scene for 2026, and a keyword highlight with a marker sweep. | Top row: big number and quote. Bottom row: timeline and keyword highlight. Each sentence gets its style from its own text. |
| `scene-editing` | The Scenes panel with the second scene selected. Its chip now reads Quote, an Edited marker follows the text, and the edit and reset buttons sit on the row. | An edited scene. The chip shows the chosen style, and Edited marks scenes you changed. |
| `video-shapes` | The same big-number scene in four video shapes side by side: 16:9 landscape, 9:16 portrait, 1:1 square, and 4:5 portrait post. | One scene, four shapes. In 9:16 the text stays clear of the top and bottom of the frame, where apps put their buttons. |
| `preview-desktop` | The desktop Preview: a big-number scene on the 16:9 stage, with the Previous, Play, and Next buttons, the scene position, and the Present button below it. | The preview plays the same frames as the exported video. |
| `preview-phone` | SceneBeat on a phone: the Preview tab is selected in the tab bar at the bottom, and a big-number scene fills the 9:16 stage. | On small screens one panel shows at a time. Switch panels with the tab bar. |
| `presenting` | A presentation in full screen: a quote scene fills the screen, with the presenter controls at the bottom: previous, position, next, Auto-advance, and Exit presentation. | The controls hide after 2 seconds without mouse movement. Move the mouse or press Tab to bring them back. |
| `download-panel` | The Download panel on a phone, with the Video, Subtitles, and Storyboard (JSON) options and the Download video button. | Choose what to download, then press the download button. Everything is made in your browser. |

### Guide layouts (`GUIDE_LAYOUTS`, output px)

| id | Tiles (x, y, w, h; radius) | Contained scale per tile (nominal) | Fill |
|---|---|---|---|
| `transcript-panel` | 0, 0, 512, 1064; 0 | 0.751 | 99.8% |
| `scene-styles` | 0, 0 · 464, 0 · 0, 268 · 464, 268, each 448x252; 12 | 0.523 | 99.9% |
| `scene-editing` | 0, 0, 760, 540; 0 | 0.995 | 99.8% |
| `video-shapes` | 0, 0, 526, 296 · 542, 0, 166, 296 · 724, 0, 296, 296 · 1036, 0, 236, 296; 12 | 0.614, 0.329, 0.346, 0.329 | ≥ 99.6% |
| `preview-desktop` | 0, 0, 658, 830; 0 | 0.768 | about 100% (box set from the measured Player) |
| `preview-phone` | 0, 0, 468, 1012; 0 | 0.600 | 99.9% |
| `presenting` | 0, 0, 896, 504; 0 | 0.350 | 100% |
| `download-panel` | 0, 0, 512, 1002; 0 | 0.699 | about 100% |

Nominal capture sizes for the static check (CSS px, times dpr 2): frame = viewport; surface = 1280x720; stage per ratio 428x241, 252x448, 428x428, 358x448; panel `transcript` 340x708, `scenes` 382x271, `download` 382x437, `preview` 470x708 in the wide layout, and 366x716 for any panel in the compact layout (390x844); player 428x540. The Player height was the least certain; the first real run reported the exact tile height in the `fill` message, and `preview-desktop`'s `height` and its tile were updated together (task 9.1).

### Guide composition rules (`checkGuideComposition`)

| Rule | Reported when | Subject |
|---|---|---|
| `tile-count` | `captures.length ≠ layout.tiles.length` or `≠ image.captures.length` | `layout` |
| `tile-bounds` | a tile has non-positive size or lies outside `[0, image.width] × [0, image.height]` | `tile <i>` |
| `overlap` | two tiles intersect with positive area | `tile <j>` |
| `upscale` | contained scale > 1 (the capture would be enlarged) | `tile <i>` |
| `downscale` | contained scale < 0.25 | `tile <i>` |
| `fill` | contained width × height < 0.95 × tile area | `tile <i>` |

### Byte budget (criterion 11.2, D10)

Estimates use the measured Showcase_Set rates: 0.75 byte per stage pixel, 0.25 per UI pixel, about 0.1 per empty background pixel.

| id | Pixels | Stage share | Estimate |
|---|---|---|---|
| `transcript-panel` | 545 k | 0% | 136 KB |
| `scene-styles` | 474 k | 95% | 339 KB |
| `scene-editing` | 410 k | 0% | 103 KB |
| `video-shapes` | 377 k | 96% | 272 KB |
| `preview-desktop` | 546 k | 45% | 258 KB |
| `preview-phone` | 474 k | 22% | 170 KB |
| `presenting` | 452 k | 100% | 339 KB |
| `download-panel` | 513 k | 0% | 128 KB |
| **Total** | | | **1745 KB (1.70 MiB of 2 MiB)** |

Every file is estimated below 512 KiB. The first reduction step, `presenting` at 896x504 instead of 1024x576, is already applied (task 9.1). The committed set measures 1795 KiB in total, with `presenting.png` the largest at 415 KiB. If a later run exceeds a limit, reduce in this order and render again: `scene-styles` tiles to 400x225 (image 816x466), `video-shapes` height to 256 (image 1108x256).

### Guide_Image rules (`checkGuideImages`)

`D` is a spec, `F = files.get(D.file)`, `I = readImageSize(F)`.

| Rule | Reported when | Subject |
|---|---|---|
| `missing-file` | `F` undefined | `D.file` |
| `format` | `F` defined and `I.format ≠ 'image/png'` | `D.file` |
| `size` | `I` is a PNG and `(I.width, I.height) ≠ (D.width, D.height)` | `D.file` |
| `odd-side` | `D.width` or `D.height` is not an even positive integer | `D.file` |
| `max-side` | `D.width > 1600` or `D.height > 1600` | `D.file` |
| `file-size` | `F.length > 524 288` | `D.file` |
| `duplicate-file` | an earlier spec has the same `file` (reported on the later one) | `D.file` |
| `extra-file` | a name in `files` that no spec names | that name |
| `total-size` | the sum of `F.length` over distinct spec files present exceeds 2 097 152 | `set` |

Problems are ordered by spec index (table order within a spec), then `extra-file` in sorted name order, then `total-size`. A non-array `specs` or a spec that is not an object with a string `file` gives one `missing-file` problem with subject `#<index>` and no other rule for it; nothing throws.

### Guide_Checker rules (`checkGuide`)

| Rule | Reported when | Subject |
|---|---|---|
| `duplicate-id` | a section id equals an earlier section's id (one problem per later occurrence) | the id |
| `id-format` | the id is not a string matching `SECTION_ID_PATTERN` | the id, or `#<index>` |
| `empty-title` | the section title is not a string with a non-whitespace character | section subject |
| `empty-subheading` | a `subheading` block's title is empty or only whitespace | section subject |
| `empty-section` | `blocks` is not a non-empty array | section subject |
| `ragged-table` | a table row's cell count differs from `header.length` (one problem per row; message names the table id and row index) | section subject |
| `unknown-figure` | a `figure` block's file is not the `file` of any image | section subject (message names the file) |
| `empty-alt` | an image's `alt` is empty or only whitespace | the file |
| `long-alt` | an image's `alt` has more than 250 code points | the file |
| `empty-caption` | an image's `caption` is empty or only whitespace | the file |
| `unused-image` | no `figure` block in any section names the image's file | the file |

Section problems come first, in section order; image problems follow, in image order. `empty-title` and `empty-subheading` together implement "a Guide_Section or subheading title is empty" (criterion 6.6).

### Guide content outline (`GUIDE_SECTIONS`)

Each section starts with its eyebrow number and `h3`; `####` lines below are `subheading` blocks; "Table" and "Note" lines are `table` and `note` blocks; quoted names are `ui` inlines; key names are `keys` inlines. The copy follows `README.md` in plain English; tasks write the final sentences from these facts.

**01 `getting-started` Getting started**
- Lead: SceneBeat turns a podcast or video transcript into a storyboard of animated scenes, right in your browser.
- Steps: (1) paste Chinese and/or English text into the Transcript box, or press "Load sample"; (2) SceneBeat rebuilds the scenes 300 ms after you stop typing; (3) watch them in the Preview and adjust them in the Scenes list; (4) download a video, subtitles, or the storyboard.
- Figure `transcript-panel.png`.
- #### How text becomes scenes: one scene per sentence; splits at `. ! ?` and `。 ！ ？ ； …` and at line breaks; runs such as `?!` or `……` count once; closing quotes stay with their sentence; decimals such as `3.5` are not split.
- #### The four panels: Transcript, Preview, Scenes, Download; three columns on wide windows, two columns on medium windows, one panel at a time with the tab bar on small screens or short windows; the page never scrolls, each panel scrolls on its own.
- Note (tip): the "Help" button (question mark) at the top right opens this guide again at any time (criterion 7.14).

**02 `scene-styles` Scene styles**
- Lead: each sentence gets one of four styles, chosen from its text; the first rule that matches wins.
- Table `style-rules` (Style | Chosen when the sentence has | Example), in order: Quote (text in `"…"`, `“…”`, `「…」`, `『…』`; the sample's guest quote); Timeline (a year from 1000 to 2999, a date, or a sequence word such as `first`, `then`, `next`, `finally`, `after that`, `首先`, `然后`, `接着`, `最后`, `之后`, `2025年`; `首先，我们把需求写成清晰的验收标准。`); Big number (a number, percentage, currency amount, or a Chinese numeral with `万`, `亿`, `倍`, or `%`; "Teams that wrote specs shipped 45% fewer bugs this season."); Keyword highlight (anything else; 1 to 3 keywords).
- Figure `scene-styles.png`.
- #### Big number: currency, percent with a bar that fills to the value, multiplier, scaled count (`万`, `亿`, `million`), or plain; the number counts up; an up or down arrow when the sentence says the value rose or fell.
- #### Quote: short quotes centred under a large quote mark; long quotes left-aligned beside a drawn rule; a named speaker ("Lisa Su said", "张老师说") becomes the attribution line; pronouns such as "she" or "她" don't count.
- #### Timeline: a year; a date (year above, day as the hero); a sequence step on a track with three nodes; or plain.
- #### Keyword highlight: a statement or a question; the first keyword gets a marker sweep, the others an underline.
- Paragraph: no settings; the look comes from the sentence and adds nothing to the storyboard file. Change a style with the chip (next section).

**03 `editing-scenes` Editing scenes**
- Lead: fix any scene in its row of the Scenes list; the transcript box itself never changes.
- Figure `scene-editing.png`.
- #### Choose a style: click or tap the coloured chip on any row and pick one of the four styles from the browser's picker; a chosen style always wins over the automatic one; choosing the style already shown changes nothing; keyboard: Tab to the chip, then Space, Enter, or Alt+Down.
- #### Edit the text: select the row, press "Edit text" (pencil); "Save" or Enter keeps the change, "Cancel" or Escape discards it; line breaks become spaces; the scene stays one scene even with several sentences; its duration is recomputed; empty text is refused with "Scene text can't be empty."
- #### Undo edits: on the selected edited row, "Reset to automatic" removes all edits of that scene; other scenes keep theirs.
- #### What keeps an edit: edited rows show "Edited"; an edit belongs to its sentence (and to which copy, for repeated sentences), so it stays when other sentences change; changing or deleting that sentence, "Clear", or "Load sample" drops it.
- Note (tip): while a video renders, chips and edit buttons are disabled, but rows can still be selected.

**04 `video-shapes` Video shapes**
- Lead: pick the shape above the Preview; the preview and the exported video always match.
- Table `aspect-ratios` (Shape | Size (pixels) | Good for): from `ASPECT_RATIOS`: 16:9, 1920 × 1080, Landscape · YouTube; 9:16, 1080 × 1920, Portrait · TikTok, Reels, Shorts, 抖音; 1:1, 1080 × 1080, Square; 4:5, 1080 × 1350, Portrait post · Instagram (criterion 7.5).
- Figure `video-shapes.png`.
- Bullets: 16:9 is chosen the first time, and SceneBeat remembers your choice; changing the shape keeps edits and the playback position; in 9:16 the text stays clear of the top 12% and the bottom 20%, where TikTok and Reels put their buttons; text that doesn't fit shrinks in steps and, if it still doesn't fit, ends with `…`.

**05 `preview-playback` Preview and playback**
- Lead: the Preview plays your scenes as they will look in the video.
- Figure `preview-desktop.png`.
- Bullets: "Play" and "Pause", "Previous" and "Next"; the position label ("3 / 12"); click a row in the Scenes list to jump to that scene; each scene lasts its reading time: 1 second plus 0.25 second per English word and 0.2 second per Chinese character, from 2 to 8 seconds; elements enter one after another, then stay still while you read, and every scene but the last leaves in a quick 240 ms exit; the preview uses the same renderer as the video, so the frames are the same.
- Figure `preview-phone.png`, with a sentence: on small screens, open the Preview tab in the tab bar.
- Note (tip) "Reduced motion": when your system asks for reduced motion, the preview only fades between scenes; the exported video always has full motion.
- Paragraph: if the browser can't draw on a canvas, the preview shows the scene text without motion.

**06 `presenting` Presenting full screen**
- Lead: "Present" shows the scenes full screen on black, one at a time.
- Steps: select the scene to start from; press "Present" (next to the position label); move between scenes with the keys below or a presentation clicker; leave with Escape or "Exit presentation".
- Figure `presenting.png`.
- Table `presenter-keys` (Action | Keys): Next scene (`NEXT_KEYS`: Right arrow, Down arrow, Page Down, Space, Enter); Previous scene (`PREVIOUS_KEYS`: Left arrow, Up arrow, Page Up, Backspace); First scene (Home); Last scene (End); Leave the presentation (Esc).
- Bullets: "Present" is disabled with no scenes and while a video renders; text typed a moment ago is turned into scenes first; each scene plays its entrance and then stays until you move on (manual advance, the default); a held key moves one scene; keys with Ctrl, Cmd, or Alt are left to the browser; a clicker's start-show key (F5) doesn't reload the page; clicking the stage only shows the controls; "Auto-advance" plays the scenes with their preview timing, stops on the last scene, and turns off when you switch to another tab or app; the controls and the pointer hide after 2 seconds without mouse movement and come back with mouse movement or Tab, not with clicker presses; after leaving, the Player shows the scene you ended on, paused, and focus returns to "Present".
- Note (limit): where the browser has no full screen for web pages (for example on iPhone), the presentation covers the whole window instead, and Escape and "Exit presentation" work the same; SceneBeat asks the browser to keep the screen on while presenting, and where the browser doesn't allow that, the screen dims as usual.

**07 `exporting` Exporting**
- Lead: the Download panel makes three kinds of files, all in your browser.
- Figure `download-panel.png`.
- Table `export-files` (Export | File name | What you get), names for a render at 20:30:00 on 31 October 2026, formed exactly as `src/core/exportFilename.ts` forms them: Video `scenebeat-video-16x9-20261031-203000.mp4` (or `.webm`; `16x9`, `9x16`, `1x1`, or `4x5` for the shape); Subtitles `scenebeat-subtitles-20261031-203000.srt` (or `.vtt`); Storyboard `scenebeat-storyboard-20261031-203000.json`. A paragraph explains the `YYYYMMDD-HHmmss` part.
- #### Video: choose "Video", then "Download video"; MP4 (H.264) where the browser can record it, otherwise WebM; no sound; rendering takes real time (a 60-second storyboard takes about 60 seconds); a progress bar shows the percentage and the current scene, and "Cancel" stops it; keep the tab visible, because a hidden tab stops the export; on small screens the Download tab shows the percentage and a dot marks a new result.
- Note (limit): if the browser can't record video, the Video option is disabled with an explanation, and subtitles and the storyboard still work.
- #### Subtitles: choose "Subtitles", then SRT (works almost everywhere, the default) or WebVTT (web players and YouTube); one caption per scene, timed from the scene durations; UTF-8.
- Table `subtitle-imports` (Editor | How to import): CapCut / 剪映 (Text → Local captions → Import, choose the `.srt` file); Premiere Pro (File → Import, then drag the file onto the timeline); DaVinci Resolve (File → Import → Subtitle, then drag it from the Media Pool onto the timeline); YouTube (YouTube Studio → Subtitles → Add → Upload file → With timing).
- Note (tip): put the subtitles at the start of the timeline together with the SceneBeat video, so the times match.
- #### Storyboard (JSON): every scene with its text, style, duration, and whether you chose the style; checked before download; for developers and other tools.

**08 `install-offline` Install and offline**
- #### Install the app: the "Install app" button at the top (Chrome or Edge on desktop and Android) or the browser's install icon; dismissing the button hides it for good; on iPhone and iPad, open SceneBeat in Safari, tap Share, then Add to Home Screen (SceneBeat shows this hint).
- #### Offline: after the first visit the whole app, this guide and its pictures included, works without a connection, video export too; a one-time "Ready to work offline" notice says when.
- #### Updates: "New version available" with "Reload" and "Later"; SceneBeat never reloads on its own; "Reload" is disabled while a video renders, while a scene text editor is open, and while presenting.
- #### Shortcuts and sharing: in the installed app, "New transcript" and "Load sample" from the dock, taskbar, or home-screen icon; on Android and ChromeOS, share text from another app into SceneBeat; when a different transcript is open, SceneBeat asks "Replace your current transcript?" with "Replace" and "Keep current"; shortcuts and shares wait until a running render finishes.
- Note (limit): installing, shortcuts, and sharing depend on the browser and the operating system.

**09 `saved-work-privacy` Saved work and privacy**
- Bullets: SceneBeat runs entirely in your browser; nothing is uploaded, and there is no account; your transcript, scene edits, video shape, and export choices are saved in this browser's local storage, on this device only, and restored next time; they are not synced to other devices; "Clear" empties the transcript and the edits and removes the saved copy; very large transcripts (over about one million characters) are not saved, and a notice says so; if the browser blocks storage, a notice says "Your work can't be saved in this browser"; with two SceneBeat windows open, the last change wins.
- Note (privacy): nothing you type leaves your device unless you download a file and share it yourself.

**10 `ai-assistant` Using with an AI assistant**
- Lead: some browsers let an AI assistant work with web pages through a feature called WebMCP; where your browser supports it, SceneBeat offers the assistant a set of tools.
- Table `assistant-tools` (You can ask it to | Tools): read your scenes, settings, and status (`get_storyboard`, `get_settings`, `get_status`); replace the transcript, load the sample, or clear it (`set_transcript`, `load_sample`, `clear_transcript`); change a scene's style or text, or reset it (`set_scene_template`, `set_scene_text`, `reset_scene`); choose the video shape (`set_aspect_ratio`); move through the preview (`select_scene`, `play`, `pause`); start or end a presentation (`start_presentation`, `stop_presentation`); download subtitles or the storyboard (`export_subtitles`, `export_storyboard_json`); start or cancel a video export (`start_video_export`, `cancel_video_export`). The tool names are the Tool_Catalog of `scenebeat-webmcp` criterion 3.1.
- Bullets: the results are the same as doing it yourself, and changes are saved the same way; before the assistant replaces a different transcript, SceneBeat asks you, and "Keep current" refuses; the assistant can't change anything while a video renders, while a presentation is open (it can still end it), while the replace question is open, or while a scene text editor is open; during a presentation you move between scenes yourself; your browser may ask you before the assistant replaces text or downloads a file.
- Note (limit): where the browser doesn't support WebMCP, SceneBeat works exactly the same, and there is nothing to turn on or off (criterion 8.2). No browser, product, version, or date is named (criterion 8.4).
- Note (privacy): SceneBeat itself sends nothing to a server; text you or the assistant pass to the assistant is handled by the assistant's provider under that provider's terms; scene text the assistant reads is your own content (criterion 8.3).

**11 `keyboard-shortcuts` Keyboard shortcuts**
- Table `keyboard-shortcuts` (Where | Action | Keys), row header "Where": Presenting: Next scene (`NEXT_KEYS`), Previous scene (`PREVIOUS_KEYS`), First scene (Home), Last scene (End), Leave the presentation (Esc), Show the controls (Tab); Scene text editor: Save (Enter), Cancel (Esc); Template chip: Open the picker (Space, Enter, Alt+Down), Choose (arrows, then Enter), Close without a change (Esc); Tab bar on small screens: Previous or next tab (Left arrow, Right arrow), First or last tab (Home, End); Dialogs: Close this guide (Esc), Keep the current transcript in the replace question (Esc).
- Paragraph: in this guide, the arrow keys, Page Up, Page Down, Space, Home, and End scroll the article.

**12 `faq` FAQ and troubleshooting** (each question a `subheading`, each answer one or two paragraphs)
- Why is the Video option disabled? The browser can't record video; subtitles and the storyboard still work; recent Chrome, Edge, Firefox, and Safari can record.
- My WebM video shows no length. Chrome's WebM files have no duration in their header; some players show an unknown length or can't seek until loaded; most editors open them; convert to MP4 (for example with HandBrake or your editor's export) before posting to Instagram or TikTok.
- Why didn't the presentation go full screen on my iPhone? Safari on iPhone has no full screen for web pages, so the presentation covers the window; Escape and "Exit presentation" still close it.
- Why did my video export stop? The tab was hidden (another tab, a minimized window, or a locked screen); browsers pause drawing in hidden tabs; start again with the tab in front.
- Why wasn't my transcript saved? It is over about one million characters, the browser blocks storage (some private modes), or you opened SceneBeat in another browser or on another device; work is saved only in this browser on this device.
- A scene got the wrong style. The first matching rule wins (Scene styles); pick another style with the chip.
- How do I start over? Press "Clear"; it removes the transcript, the edits, and the saved copy. "Load sample" also replaces the transcript.
- The guide's pictures are missing. If a picture can't load (for example offline before the app finished its first visit), its description is shown instead.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework reflection: the four candidate properties of the requirements are kept and numbered P115 to P118 (P105 to P114 belong to `scenebeat-webmcp`). Criteria 6.6 to 6.9 are rules of one function and form one model property (P115); the no-throw and determinism parts of 6.9 and 11.8 are folded into P115 and P117 instead of separate properties. Criteria 5.1, 5.5, and 5.6 all describe `tableOfContents` and `sectionHeadingId`, so they are one property (P116). Criteria 3.1, 3.5, and 3.9 are one state machine invariant (P118); criterion 3.6 (no focus return on a superseded close) is the `userCloses` part of it. The scroll helpers (`sectionScrollTop`, `activeSectionIndex`, `scrollKeyTarget`) and the guide composition checker are small arithmetic with few branches and are covered by example unit tests. The rest of the criteria are fixed data, components, CSS, or manual checks (see Testing Strategy).

### Property 115: Guide checker model

*For any* generated Guide_Content (0 to 14 sections whose ids are valid kebab-case, invalid strings, non-strings, or repeats; titles that are text, empty, or whitespace; block lists that are empty or mix paragraphs, subheadings with empty or non-empty titles, lists, tables with rows of matching and differing cell counts, notes, and figures naming known and unknown files) and *for any* generated image list (files used or unused, alt texts empty, whitespace, at most 250 or more than 250 code points including astral characters, captions empty or not), `checkGuide` does not throw, returns equal lists when called twice with the same values, and returns a set of `(subject, rule)` pairs equal to the set computed by a reference implementation of the Guide_Checker rule table; in particular the list is empty exactly when the reference finds no broken rule, and every problem's subject is the offending Section_Id (or `#<index>`) or file.

**Validates: Requirements 6.6, 6.7, 6.8, 6.9**

### Property 116: Table of contents derivation

*For any* Guide_Content (generated sections with arbitrary ids and titles, including duplicates), `tableOfContents` returns exactly one entry per section, in section order, whose `id` and `title` equal that section's and whose `headingId` equals `sectionHeadingId(id)`; and *for any* Guide_Content whose Section_Ids are distinct and match `SECTION_ID_PATTERN`, the heading ids are pairwise distinct, all start with `sb-guide-`, and none equals an id in the fixed set of other SceneBeat page ids (`sb-step-1`, `sb-step-2`, `sb-step-3`, `sb-scenes`, and `sb-tab-<panel>` for every Panel), even when a Section_Id equals one of those ids without its prefix.

**Validates: Requirements 5.1, 5.5, 5.6**

### Property 117: Guide image checker model

*For any* generated list of 0 to 10 Guide_Image specs (file names drawn from a small pool so duplicates occur; widths and heights even, odd, zero, around 1600, and up to 2000) and *for any* file map (header-only PNGs from `encodePngHeader` with the declared size or another size, JPEG headers, unknown bytes, missing files, extra files not named by any spec, and files padded to sizes around 524 288 bytes and to totals around 2 097 152 bytes), `checkGuideImages` does not throw, returns equal lists when called twice, and returns a set of `(subject, rule)` pairs equal to the set computed by a reference implementation of the Guide_Image rule table; in particular the list is empty exactly when every rule of criteria 11.1 and 11.2 holds, and every file-level problem names its file.

**Validates: Requirements 11.1, 11.2, 11.3, 11.8**

### Property 118: Help gate

*For any* sequence of 0 to 40 Help_Gate events (`open-help`, `close-help`, `confirm-opened`, `confirm-closed`, `presenter-opened`, `presenter-closed`, and `sync` with generated flags) applied with `helpGateStep` from `INITIAL_HELP_GATE`, after every event at most one of `help`, `confirm`, and `presenting` is true; `helpGateView(s).buttonShown` equals `!s.presenting` and `dialogOpen` implies `buttonShown`; an event that opens a Replace_Confirmation or Presenter_Mode while the Help_Dialog is open leaves `help` false and `userCloses` unchanged; `userCloses` grows by exactly one on each `close-help` applied while `help` is true and never otherwise; and `open-help` while `confirm` or `presenting` is true returns the same state.

**Validates: Requirements 3.1, 3.5, 3.6, 3.9**

## Error Handling

- **Unknown figure file at run time**: `GuideFigure` renders the reserved box with "Image not available" and the article continues; `tests/guideContent.test.ts` runs the Guide_Checker so this never ships (criteria 6.6, 12.1).
- **Image fails to load** (offline before the precache finished, a deleted file): `onError` switches the frame to `data-state="error"`; the box keeps its aspect ratio and shows the alt text in muted text; the caption stays (criterion 9.7).
- **`showModal()` throws** (dialog not connected, or already modal elsewhere): caught; the element gets the `open` attribute, as `ConfirmReplaceDialog` does, and the `inert` frame keeps the background unreachable.
- **UA closes the native dialog** without a cancelable `cancel` (repeated Escape): the `close` listener calls `onClose`, so React state follows.
- **Help requested while blocked** (Replace_Confirmation or Presenter_Mode open): `open-help` is ignored; the Help_Button is unreachable or hidden in those states anyway.
- **A modal opens over help** (Launch_Intent, Agent_Confirmation, `start_presentation`): the `sync` event closes the Help_Dialog in the same commit; focus is left to the opening surface (criteria 3.5, 3.6).
- **Missing heading on a Contents_Link** (content edited without a test run): the click does nothing beyond `preventDefault`.
- **Render_Script, `--set` invalid**: exit 1 with the usage line before any other work.
- **Render_Script, definition problems** (odd or oversized sides, duplicate file names, a missing layout, a tile count that differs from the App_State count): exit 1 before Chrome starts, naming the Guide_Image id and file.
- **Edited row does not appear** (type-ahead not applied by the Chrome build): `wait-for .sb-list__item[data-current][data-edited]` fails after 10 s with "Edited current row not found"; the fix is noted in Risks.
- **Composition `fill`, `upscale`, or `downscale` problem with real sizes** (CSS changed a panel or the Player): exit 1 with the capture size and the tile size that would fit; the implementer updates `GUIDE_IMAGES` and `GUIDE_LAYOUTS` together.
- **Output size mismatch** (Chrome rounding): exit 1 with the expected and actual sizes (criterion 10.5).
- **Byte budget exceeded**: exit 1 listing every file size and the total, plus the reduction order of the byte budget table; nothing is written (criteria 10.6, 11.2).
- **Swap failure**: `replaceDirectories` moves already swapped directories back and restores the old ones; on a crash between renames the leftovers are git-ignored `.screenshots-*` and `.guide-*` directories at the repository root, removed by the next run.
- **`check:pwa`**: a missing `dist/guide/` gives one `missing-file` problem per Guide_Image; an unprecached image gives the precache message; malformed bytes give `format`; nothing throws.

## Testing Strategy

### Approach

Pure logic carries P115 to P118 (`fast-check`, `{ numRuns: 100 }`, one property per file, each with the comment `Feature: scenebeat-help-guide, Property N: <text>` and `**Validates: Requirements X.Y**`). The reference models live in the test files. Fixed data (the Guide_Content, the Guide_Image_Definition, the committed images, the CSS) is checked by example and smoke tests; the React layer by component tests with fake `PwaDeps`, `LayoutDeps`, `PresenterDeps`, and `StageDeps`. jsdom has no `showModal`, so the fallback path is the default under test, and the native path is tested by stubbing `HTMLDialogElement.prototype.showModal` and `close`. jsdom computes no layout, so heading offsets are stubbed with `Object.defineProperty(el, 'offsetTop', …)` where a test needs them. No test launches Chrome or runs the Render_Script.

New generators in `tests/properties/arbitraries.ts`: guide inline text, guide blocks (with broken variants), guide sections and section lists, guide image refs, Guide_Image specs and guide file maps (reusing the header-only PNG and synthetic JPEG builders of P100), and Help_Gate event sequences.

### Property test files

| Property | File |
|---|---|
| P115 | `tests/properties/p115-guide-checker.property.test.ts` |
| P116 | `tests/properties/p116-guide-contents.property.test.ts` |
| P117 | `tests/properties/p117-guide-image-checker.property.test.ts` |
| P118 | `tests/properties/p118-help-gate.property.test.ts` |

P117 keeps padded buffers rare (about 1 in 20 files, sizes drawn near the limits, filled with one `Uint8Array` allocation) so 100 runs stay well under the 20 s test timeout.

### Unit, component, CSS, and smoke tests (new or changed)

- `tests/guideContent.test.ts` (criteria 6.4, 6.5, 7.1 to 7.14, 9.1, 12.1, 12.3): `checkGuide(GUIDE_SECTIONS, GUIDE_IMAGES)` is `[]`; ids and titles equal the list of criterion 7.1 in order; each section with a figure names the file of the Data Models table (two in `preview-playback`); the `presenter-keys` row "Next scene" and the `keyboard-shortcuts` row "Next scene" hold exactly `NEXT_KEYS`, "Previous scene" exactly `PREVIOUS_KEYS`, "First scene" `Home`, "Last scene" `End`, "Leave the presentation" `Escape`; the `aspect-ratios` rows equal `ASPECT_RATIOS` (label, `width × height`, hint) in order; the `export-files` names equal `formatVideoFilename('16:9', 'mp4', d)`, `formatSubtitleFilename(d, 'srt')`, and `formatExportFilename(d)` for `d = new Date(2026, 9, 31, 20, 30, 0)`; every `ui` inline text occurs in a string literal of a file under `src/` (exact UI names); no text contains `http:`, `https:`, or `www.`; `getting-started` mentions the Help_Button; `presenting`, `exporting`, `install-offline`, and `ai-assistant` each contain a `limit` note; `getting-started` mentions 300 ms; `video-shapes` mentions 12% and 20%; `faq` has at least the six questions of criterion 7.12; every `keys` value has a `KEY_LABELS` entry.
- `tests/guideAiSection.test.ts` (criteria 8.1 to 8.5; ordered after the WebMCP Tool_Catalog exists, D11): the tool names in the `assistant-tools` table, in order, equal the names of the `scenebeat-webmcp` Tool_Catalog (imported from the module its design names); the section mentions "WebMCP" and the "works exactly the same" sentence; the privacy note mentions the provider's terms; the section text contains no browser or product name (`Chrome`, `Edge`, `Safari`, `Firefox`, `Opera`, `Brave`, `Arc`, `Gemini`, `Copilot`), no version pattern (`\b\d{2,3}(\.\d+)*\b` after a word), and no month name.
- `tests/guideImages.test.ts` (criteria 9.1, 9.2, 9.4, 10.9, 12.2): `GUIDE_IMAGES` has the eight ids, files, sizes, alt texts, and captions of the Data Models tables; every file matches `^[a-z0-9]+(-[a-z0-9]+)*\.png$`; alt texts are 1 or 2 sentences and at most 250 code points; `guideImageUrl` gives `./guide/<file>`; `displaySize` halves; every id has a `GUIDE_LAYOUTS` entry with one tile per capture; `checkGuideComposition` with `nominalCapture` sizes returns `[]` for every image; `checkGuideImages(GUIDE_IMAGES, files of public/guide/)` returns `[]` (committed files, criterion 12.2); the source of `src/content/guideImages.ts` has no `node:` import.
- `tests/guideRules.test.ts` (criteria 11.1, 11.2): a passing set, then one failing example per Guide_Image rule asserting subject and rule; a JPEG named `.png`; `specs` as a string; an entry without `file`.
- `tests/guideCheck.test.ts`: one failing example per Guide_Checker rule; malformed inputs (`null`, a number, sections that are strings) return problems without throwing; `formatGuideProblem` text.
- `tests/guideScroll.test.ts`: `sectionScrollTop` clamps at 0 and at `scrollHeight − clientHeight`; `activeSectionIndex` for an empty list, before the first heading, between, and after the last; `scrollKeyTarget` for every key, Shift+Space, modifiers, and clamping.
- `tests/helpGate.test.ts`: each rule of the event table by example; `sync` ordering.
- `tests/GuideArticle.test.tsx` (criteria 5.4, 6.2, 6.3, 9.2 to 9.5, 9.7): a fixture with one block of each kind renders `p`, `ul`, `ol`, `table` with `caption`, `th[scope=col]` and `th[scope=row]`, an `aside` labelled by its title, `kbd` with the glyph and the hidden name, `code`, and `figure` with `figcaption`; text `<b>x</b>` renders literally; over `GUIDE_SECTIONS`, headings are `h3` and `h4` only, every `img` has the Display_Size as `width` and `height`, `loading="lazy"`, `decoding="async"`, `src` starting `./guide/`, and its definition's alt; an `error` event on an image shows the alt text and keeps the caption; every `href` starts with `#sb-guide-`.
- `tests/HelpDialog.test.tsx` (criteria 2.2 to 2.6, 2.8, 4.5, 5.1 to 5.3): fallback path has `role="dialog"`, `aria-modal`, and `aria-labelledby` pointing at "SceneBeat guide"; native path calls the stubbed `showModal` and handles `cancel` and an unrequested `close`; focus is on the title after open; Tab from the Article_Region moves to "Close guide" and Shift+Tab from "Close guide" to the Article_Region; Escape calls `onClose`; the close button is outside the Article_Region; the `nav` named "Guide contents" is the first child of the region layout with one link per section; a Contents_Link click sets the region's `scrollTop` from stubbed offsets, focuses the target `h3`, and leaves `location.href` and `history.length` unchanged; ArrowDown on the title scrolls the region by 40; `data-layout` follows the prop; the scroll memory is read on open and written on close; `aria-current="location"` moves with stubbed offsets on `scroll`.
- `tests/App.help.test.tsx` (criteria 1.1, 1.2, 1.6, 1.7, 2.1, 2.7, 2.9 to 2.11, 3.1 to 3.8, 5.3, 9.6, 12.4): the Help_Button is the App_Bar's last child in wide, medium, and compact (fake `LayoutDeps`), after the install button when the fake `InstallEnv` offers one; name and title "Help"; click, Enter, and Space open the dialog; it stays enabled during a fake render and with an editor open; while open, the App_Frame and the Notice_Area are `inert` and no `img` with a `./guide/` source exists before the first opening; Escape and "Close guide" close it and focus the Help_Button; the state snapshot of criterion 2.9 (transcript, overrides, selected index, playing flag, ratio, export choices, render progress, editor draft, Active_Panel, saved work in the fake storage) is equal before and after; the scroll position is restored on reopening and a fresh mount starts at 0; `location.href`, `history.length`, and the fake root scroll stay unchanged; with Presenter_Mode open (fake `PresenterDeps`) there is no Help_Button and no dialog; an ArrowRight keydown while help is open changes no scene; a fake `launchQueue` intent with a different transcript while help is open closes the Help_Dialog, opens the Replace_Confirmation, and focuses "Keep current"; the Help_Button is inside the inert background while the confirmation is open; a fake render keeps reporting progress while help is open; an update prompt raised while help is open is in the Notice_Area and its buttons work after closing.
- `tests/helpCss.test.ts` (criteria 1.3, 1.5, 2.12, 2.13, 4.1 to 4.4, 4.6, 4.7, 4.9, 12.5), with `tests/cssRules.ts`: `.sb-help__region` has `overflow-y: auto`, `overflow-x: hidden`, and `overscroll-behavior: contain`; `.sb-help` has `overflow: hidden`; the reduce block sets `animation: none` for the dialog and no rule outside `prefers-reduced-motion: no-preference` sets `scroll-behavior: smooth`; the entrance is at most 200 ms; the WCO block's `no-drag` selector list matches `.sb-help-button` (through `.sb-appbar button`); no `@media` rule that mentions `.sb-help` contains 560, 768, 1279, or 1280; the container query uses 720px; `.sb-guide__p` has `font-size` at least `1rem`, `line-height` at least 1.5, and `max-width` at most `72ch`; the Help_Button sizes for both pointer kinds; `.sb-guide__table-wrap` has `overflow-x: auto`; `code` has `overflow-wrap: anywhere`.
- `tests/helpContrast.test.ts` (criteria 1.4, 4.8): `contrastRatio` of each text and background pair of the help block (ink, muted, accent, tone colours on the surface, the 8% tone backgrounds, the key face, the table header) is at least 4.5:1, and the Help_Button icon on the App_Bar background at least 3:1.
- `tests/helpRepo.test.ts` (smoke; criteria 6.1, 6.3, 10.8, 11.4, 11.7): no file under `src/` contains `dangerouslySetInnerHTML` or `.innerHTML =`; `dependencies` is still `react` and `react-dom` and `devDependencies` gains nothing; `vite.config.ts` still has `globIgnores: ['og-image.png', 'screenshots/**']` and a `globPatterns` entry that includes `png`; `ci.yml`, `deploy.yml`, `build`, and `test` do not mention `render:screenshots`; no `src/` file imports `scripts/`.
- `tests/appStates.test.ts` (changed): plans for every `GUIDE_IMAGES` App_State; the `retemplate` plan has the Tab and `q` key steps and the edited-row wait before `settle`; `captureSelector` for every target; `CLEAN_CHECK_SOURCE` reports a missing edited current row when `editedCurrent` is set; Showcase plans unchanged.
- `tests/guideComposition.test.ts`: one failing example per composition rule; `placeContained` centring; `buildGuideImageHtml` has one tile per capture, `data:image/png;base64,`, the exact document size, and no text nodes; equal inputs give equal HTML.
- `tests/writeSet.test.ts` (changed): `replaceDirectories` with two jobs swaps both; a failing second swap restores both targets byte-identically; a failing staging write touches neither target.
- `tests/renderScreenshotsCli.test.ts` (changed): `parseSet` for absent, `showcase`, `guide`, `--set=guide`, and `banana`; `main(['--set', 'banana'])` returns 1 before the dist check; existing cases unchanged.
- `tests/checkPwaBuild.test.ts` (changed): the `passingBuild()` fixture gains `guide/<file>` header-only PNGs of the definition sizes and their precache entries; new cases: a Guide_Image missing from the precache, a missing guide file, a wrong size, an extra file in `dist/guide/`, and a total over 2 MiB (with a small custom `guideImages` option); every existing case keeps its output.
- `tests/showcaseRepo.test.ts` (changed): among `scripts/**/*.ts`, only `render-screenshots.ts` mentions `public/guide` (like `public/screenshots`).

### What the tests cannot verify

The real capture states in Chrome (type-ahead on the chip, the settled frames, the edited row), PNG sizes of real captures, the look of the dialog at real sizes, sticky behaviour of the Table_Of_Contents, smooth scrolling, the Window_Controls_Overlay title bar, screen reader output, reflow at 200% text size, and offline loading of the precached images. The Render_Script's checks and the manual checklist cover these.

### Manual checklist (criterion 12.7)

1. **Render**: `pnpm build && pnpm render:screenshots --set guide` on macOS with Chrome exits 0, lists eight files with the definition sizes and a total under 2048 KB; open each file: the intended App_State, the canvas stage (not the plain text fallback), no notice, install button, caret, or focus ring; `scene-editing.png` shows the Quote chip, "Edited", and the edit and reset buttons on row 2. Then `pnpm render:screenshots` (both sets) also exits 0 and `git diff --stat public/screenshots` shows only byte changes.
2. **Wide** (1440x900) and **medium** (1024x768): the Help_Button is the last item of the App_Bar; the dialog is centred with at least 24 px around it, the Table_Of_Contents is a sticky column, the active section is marked while scrolling, and only the article scrolls; the backdrop dims the app.
3. **Compact** (390x844 and 844x390): the dialog is a full-screen sheet clear of the notch and home indicator; the Table_Of_Contents is a card at the top of the article; the close button stays visible while scrolling.
4. **App_Bar at 320 px** with the install button shown (DevTools device toolbar, `beforeinstallprompt` from an installable build): one line, the brand mark, "Install app", its dismiss button, and the Help_Button unclipped.
5. **Keyboard only**: Tab reaches the Help_Button; Enter opens; focus is on the title; Down and Page Down scroll the article; Tab cycles close button, contents links, article, and back; a contents link moves focus to its heading without changing the address bar or adding a history entry; Escape closes and focus is back on the Help_Button; Back afterwards leaves SceneBeat as before.
6. **Screen reader** (VoiceOver on macOS Safari and iOS; NVDA on Windows Chrome): the dialog is announced as "SceneBeat guide, dialog"; headings list shows the twelve sections (level 3) and their subheadings (level 4); tables read with column and row headers; key caps read as "Right arrow", "Page Down", and so on; each image reads its alt text; notes read their title.
7. **200% text size** (browser settings, not zoom): the article reflows with no horizontal scroll except inside tables; long file names wrap; the Table_Of_Contents column, if shown, stays usable.
8. **Reduced motion** (DevTools Rendering, prefers-reduced-motion: reduce): the dialog appears and disappears without animation, and contents links jump without smooth scrolling; with no-preference the entrance is the short scale-in and links scroll smoothly.
9. **Offline**: install the production build, wait for "Ready to work offline", go offline (DevTools Network), reload, and open the guide: all text and all eight images show. DevTools Application, Cache storage lists the eight `guide/` files, and still no `screenshots/` file or `og-image.png`.
10. **During work**: start a video render and open the guide: the render keeps going and the Download tab percentage keeps updating; open a scene editor with a draft, open and close the guide: the draft is still there; while presenting, no Help_Button is visible.
11. **Window_Controls_Overlay** (installed desktop app, title bar toggled): the Help_Button sits in the title bar and clicks without dragging; the dialog's close button is not under the window controls in a 900 px wide window.
12. **iOS Safari** (device or simulator): the Help_Button opens the sheet; momentum scrolling stays inside the article and never moves the page; the sheet clears the notch; images load after the first visit offline from the home-screen app.
13. **Replace confirmation**: with the guide open, open `./?text=Hello.` in the installed app (launch handler) or trigger a share: the guide closes, the confirmation opens with focus on "Keep current".

## Migration plan

1. **Pure core.** Add `src/core/guide.ts`, `helpGate.ts`, `guideScroll.ts`, their unit tests, and P115, P116, P118 with their generators. Nothing in the app uses them yet.
2. **Image definition and checker.** Add `src/content/guideImages.ts`, the `AppState` additions in `showcase.ts`, `scripts/guideImageRules.ts`, `tests/guideRules.test.ts`, and P117. Extend `checkBuild` (checks 7 and 8) and its fixture. `pnpm check:pwa` on a real build now fails until step 6 commits `public/guide/`.
3. **Content.** Add `src/content/guide.ts` with sections 01 to 09, 11, and 12 and `tests/guideContent.test.ts` (with the `ai-assistant` id expected in the order list; see step 7). The committed-image part of `tests/guideImages.test.ts` fails until step 6.
4. **Components and styles.** Add the icons, `HelpButton`, `GuideFigure`, `GuideArticle`, `GuideContents`, `HelpDialog`, the CSS block, and wire `App` (gate, inert, focus return). Add the component, CSS, contrast, and repo tests.
5. **Render_Script.** Add `press`, the `key` step, `retemplate`, `captureSelector`, the `editedCurrent` clean check, `guideLayouts.ts`, `guideComposition.ts`, `replaceDirectories`, `--set` and `--guide-out-dir`, the guide pipeline in `render-screenshots.ts`, and `.gitignore` `.guide-*/`; update their tests.
6. **Render and commit.** `pnpm build && pnpm render:screenshots --set guide` on the implementer's machine with Chrome; adjust `preview-desktop`'s height (and any other `fill` message) once, render again, and commit `public/guide/` together with the definition. Then `pnpm build && pnpm check:pwa` and `pnpm test` pass. If Chrome is not available, stop and ask the owner to run this step.
7. **AI assistant section (D11).** After the `scenebeat-webmcp` Tool_Catalog exists in the same release: add the `ai-assistant` section and `tests/guideAiSection.test.ts`. Until then the order test of step 3 fails, so the tasks either run this step in the same change as the catalog or temporarily keep `ai-assistant` out of the expected list (the requirements' fallback when WebMCP slips).
8. **Docs and steering** (criteria 12.8, 12.9). `product.md`: a "Help guide" item (the Help_Button, the Help_Dialog with twelve sections and eight images, offline) and the scope lines of this spec with the exclusions of criterion 12.10. `tech.md`: the `render:screenshots` row (both sets, `--set showcase|guide`, `public/guide/` written by hand runs only), the `check:pwa` row (Guide_Image rules, the 512 KiB and 2 MiB budget, precache coverage of `guide/`), the precache note (Guide_Images are precached, unlike `screenshots/` and `og-image.png`), the core module list (`guide`, `helpGate`, `guideScroll`), and the property numbering (P105 to P114 `scenebeat-webmcp`, P115 to P118 `scenebeat-help-guide`, next free P119). `structure.md`: the spec directory (Properties 115 to 118), `src/content/` (`guide.ts`, `guideImages.ts`), the new core modules, the components, `scripts/guideImageRules.ts`, `scripts/screenshots/guideLayouts.ts` and `guideComposition.ts`, `public/guide/` with the eight file names, the new tests, and the "Where new code goes" line for guide copy and images. README: a "Help guide" bullet in the feature list, the Guide_Image_Set in the Screenshots paragraph (`pnpm build && pnpm render:screenshots` renders both sets, `--set guide` only the guide), and a "Manual help guide checklist" with the items above.

Each step keeps `pnpm test` green except the committed-file tests named in steps 2 and 3 (green after step 6) and the order test of step 3 (green after step 7); the tasks keep the image definition and the rendered files in one commit so CI never sees the gap.

## Risks

- **Byte budget.** The estimate (1.70 MiB; 1.75 MiB as committed) rests on byte rates measured from the Showcase_Set; film grain makes stage-heavy images the least predictable, and `presenting.png` (415 KiB as committed) has about 19% headroom below 512 KiB. The Render_Script refuses to write an over-budget set and prints the reduction order. A lossless recompression step (decode IDAT with `node:zlib`, re-filter, deflate at level 9) could save 10 to 25% without a dependency, but it is not designed here; it would be a follow-up if the reductions make the images too small.
- **Small figures.** Within the budget, the four-shape strip shows the 9:16 frame at about 83x148 CSS px, too small to read its text; the figure is about the shapes and the safe area, and the caption says so. The four-style grid shows each stage at 224x126 CSS px.
- **Type-ahead on the native chip.** The `scene-editing` capture relies on Chrome changing a closed `<select>` on a typed character and firing `change`. If a Chrome build opens a popup instead, the run fails at the edited-row wait. Fallback: edit the text instead (click "Edit text", insert text with `Input.insertText`, press Enter), which shows the same Edited marker and buttons; this needs one more page helper.
- **Geometry assumptions.** The panel and Player sizes come from the README checklist at 1280x800; a CSS change moves them. The `fill` rule turns this into a clear failure with the tile size that fits, at the cost of one definition update.
- **Container queries and `:has()`.** The TOC column and the narrow App_Bar rule need container queries (Chrome 105, Safari 16, Firefox 110) and `:has()` (Chrome 105, Safari 15.4, Firefox 121). Without them the TOC stays at the top of the article and the brand name stays visible, which can clip the App_Bar at 320 px only in browsers that also offer the install prompt (Chromium), where both features exist.
- **Sticky TOC at large text sizes.** At 200% text in a short window the TOC column can be taller than the Article_Region; it then scrolls inside its sticky box (`max-height: 100cqb`). This stays inside the Article_Region and is covered by manual step 7.
- **Focus trap with the native dialog.** Chrome lets Tab leave a modal `<dialog>` for the browser UI; the custom Tab handler keeps focus inside the dialog as criterion 2.5 requires, and screen readers' virtual cursors are not affected.
- **Parallel WebMCP design.** The Agent_Confirmation's state may not be `pendingReplace`; the App wiring reads one `confirmOpen` flag that the WebMCP implementation must include. The `ai-assistant` copy depends on the WebMCP requirements staying as they are; the tool name test catches drift in names but not in behaviour (blocking rules, confirmations), which review covers.
- **Bundle size.** The guide text adds about 30 KB (about 10 KB gzipped) to the main bundle loaded on every start; acceptable for a precached app, and a dynamic import remains possible later without changing the content model.
- **Precache growth for installed users.** The next update downloads up to 2 MiB of images once; `cleanupOutdatedCaches` keeps one copy.
