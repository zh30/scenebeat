# Design Document: scenebeat-scene-visuals

## Overview

This design replaces what the Player stage and the exported video show for each Scene. A Scene gets a Scene_Variant derived from its text, a layered background, a typographic scale per Aspect_Ratio, CJK-aware line breaking, and a staggered motion timeline that is a pure function of time. One Scene_Painter draws the result onto a 2D context. The Player paints a `<canvas>` with it and the Video_Renderer paints its capture canvas with the same function, so preview and video match frame for frame.

It builds on `scenebeat-mvp`, `scenebeat-edit-export`, `scenebeat-pwa`, `scenebeat-app-layout`, and `scenebeat-scene-list`. The storyboard JSON (`"1.0"`, `"1.1"`), subtitles, Saved_Work, Display_Durations, the Frame_Planner, the Aspect_Ratio pixel sizes, the Stage_Fitter, and the Player controls do not change.

### Starting point (from reading the code)

- `src/core/sceneLayout.ts` produces `SceneLayout { blocks, stack, scale }` from `TEMPLATE_BLOCKS` in `sceneTheme.ts`. One scale (1.0 to 0.4) applies to all blocks; wrapping is a greedy token wrap with no kinsoku rules.
- `src/components/SceneView.tsx` renders that layout as DOM; the Player scales the DOM stage with `transform: scale(screenWidth / frameWidth)` and CSS keyframes `sb-scene-enter` / `sb-scene-fade` (`app.css`, about lines 893 to 1060 and 2346).
- `src/video/paintFrame.ts` draws the same layout on a canvas, using `enterTransition` from `src/core/transition.ts` (450 ms, 48 px, scale 0.98) and `cubicBezier` from the same file.
- `renderJob.ts` calls `paintFrame` once per planned frame (`planFrames` gives `sceneIndex` and `elapsedMs`) and collects fonts by weight and size only.
- `usePlayback` / `playbackReducer` give the Player `{ index, playing, remainingMs, durations }`; no time inside the scene is available to the Player today.

### Decisions

| Decision | Choice | Reason |
|---|---|---|
| Renderer | One Scene_Painter in `src/video/`; Player paints a canvas, DOM is only a fallback and a hidden text alternative | Frame parity by construction; one code path to test with a recording fake (confirmed Decision 1). |
| Where logic lives | Variant detection, line breaking, layout geometry, motion plan, count-up, preview clock, grain data, contrast math: pure modules in `src/core/` | Steering rule; they carry P76 to P91. |
| Motion model | `buildMotionPlan` (once per scene, size, and duration) returns per-element timeline entries; `evaluateFrame(plan, t, mode)` returns per-element state | Layout and plan are cached, the per-frame work is arithmetic only. Frames are pure functions of `t`, so export and preview cannot drift. |
| Easing | Entrances use `cubic-bezier(0.23, 1, 0.32, 1)` (expoOut); draws use `cubic-bezier(0.25, 1, 0.5, 1)` (quartOut); pop uses `cubic-bezier(0.34, 1.56, 0.64, 1)`; exit uses `cubic-bezier(0.4, 0, 1, 1)` | All entrance curves satisfy `e(p) ≥ p`. Only the pop overshoots (peak scale about 1.014, far under 1.06). |
| Backing-store scale | The painter takes one `scale` argument and begins with `setTransform(scale, 0, 0, scale, 0, 0)`; everything else is in logical frame px | Player passes `cssWidth × dpr / frameWidth`, export passes 1. Parity tests drop the first call. |
| Gradients and grain | Gradients are created per frame (at most 4); the grain tile is built once per painter and size as pure data and turned into a surface through an injected factory; `createPattern` is called per frame | Keeps draw-call recordings independent of history (needed for parity and determinism), while the expensive part (pixels) is cached. |
| Fonts | System stacks only; sans for everything except quotes, system serif for quotes (confirmed Decision 2) | No bundled font. Both renderers on one machine resolve the same face. |
| Reduced motion | `StageDeps.reducedMotion` (injected) replaces the `window.matchMedia` hook in `Player.tsx` | Steering: browser APIs arrive as injected dependencies. The `reducedMotion` prop still overrides. |
| Fallback | `SceneView` stays as a static, non-animated Settled_Frame view, used only when no 2D context exists | Keeps jsdom tests and locked-down browsers working; `sb-scene-fade` 200 ms remains its only motion. |
| Palette | One neutral Track colour `#736b60` for unfilled parts; Marker_Sweep keyword text in Ink | Accent on a 28% accent sweep reaches only 3.2 to 3.6:1, below the 4.5:1 required by Requirement 9.3; Ink on the sweep reaches 6.1 to 7.5:1. Requirements 5.3 and 9.4 were adjusted to match. |

## Architecture

```mermaid
flowchart TB
  subgraph core["src/core (pure)"]
    TPL["assignTemplate / deriveData<br/>(unchanged, exports findQuote)"]
    VAR["sceneVariant.ts<br/>direction.ts · speaker.ts"]
    LB["lineBreak.ts<br/>kinsoku · atoms · balanced wrap"]
    LAY["sceneLayout.ts<br/>layoutScene(scene, variant, ratio, measure)"]
    MOT["sceneMotion.ts<br/>buildMotionPlan · evaluateFrame · staggerStarts"]
    CU["countUp.ts"]
    EAS["easing.ts"]
    THEME["sceneTheme.ts · contrast.ts · grain.ts"]
    CLK["previewClock.ts"]
  end
  subgraph video["src/video (browser APIs injected)"]
    PNT["scenePainter.ts<br/>paint(ctx, source, t, mode, scale)"]
    CTL["stageController.ts<br/>clock-driven preview loop"]
    SD["stageDeps.ts<br/>StageDeps · createBrowserStageDeps"]
    RJ["renderJob.ts (uses painter, isLast, mode full)"]
  end
  subgraph ui["src/components"]
    PL["Player.tsx"]
    SC["StageCanvas.tsx"]
    SV["SceneView.tsx (fallback)"]
  end
  TPL --> VAR --> LAY --> MOT
  LB --> LAY
  CU --> MOT
  EAS --> MOT
  THEME --> LAY
  THEME --> PNT
  MOT --> PNT
  LAY --> PNT
  PNT --> CTL
  PNT --> RJ
  CLK --> CTL
  SD --> CTL
  CTL --> SC --> PL
  LAY --> SV
  PL --> SV
  UP["usePlayback / playbackReducer<br/>(unchanged)"] --> PL
```

### Module boundaries (steering rules)

- `src/core/` has no DOM, canvas, clock, or React. Every function that needs text widths takes the `MeasureText` parameter; the Player and `renderJob` pass the same measurer, so line breaks match.
- `src/video/` is the only place that touches canvas, `requestAnimationFrame`, fonts, `devicePixelRatio`, and `matchMedia` for stage rendering. All of them arrive through `StageDeps`, `RenderDeps`, `FrameClock`, and `FrameContext`.
- `src/components/` holds only UI state. `StageCanvas` creates a stage controller in an effect and forwards props to it; it never paints and holds no per-frame state.
- `App` gets one optional prop `stage?: StageDeps` (default `defaultStageDeps()`: no 2D context, so the Fallback_View). Only `src/main.tsx` imports `createBrowserStageDeps()`.

### Frame data flow

```mermaid
sequenceDiagram
  participant UP as usePlayback
  participant PL as Player / StageCanvas
  participant CT as stageController
  participant CK as previewClock (pure)
  participant PT as scenePainter
  participant RJ as renderJob
  UP->>PL: index, playing, remainingMs (re-render only on events)
  PL->>CT: setSource(source) · setPlayback(input) · setMotionMode · setSize
  CT->>CK: nextClock(prev, input, now)
  loop requestAnimationFrame while needsFrames
    CT->>CK: elapsedAt(clock, now)
    CT->>PT: paint(ctx, source, elapsed, mode, dpr×fit)
  end
  Note over CT: paused and settled: no further frames
  RJ->>PT: paint(ctx, source, frame.elapsedMs, 'full', 1)
```

How timing reaches the painter:

- **Preview.** `usePlayback` already dispatches `tick` with the elapsed time on pause and sets `remainingMs` on every scene start, so `Display_Duration - remainingMs` at a playback event is the elapsed time inside the scene. The Preview_Clock anchors on that value and the clock time of the event, then adds real time while playing. No change to `usePlayback` or `playbackReducer` is needed.
- **Export.** `renderVideo` already gets `frame.sceneIndex` and `frame.elapsedMs` from `planFrames`. It builds one `FrameSource` per scene with `isLast = sceneIndex === scenes.length - 1` and `mode = 'full'`, and calls the same `painter.paint`.

## Components and Interfaces

### `src/core/easing.ts` (new; replaces `transition.ts`)

```ts
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number; // moved unchanged
export const EASE = {
  expoOut: cubicBezier(0.23, 1, 0.32, 1),   // entrances
  quartOut: cubicBezier(0.25, 1, 0.5, 1),   // line, bar, and sweep draws; count-up
  popOut: cubicBezier(0.34, 1.56, 0.64, 1), // quote mark and timeline marker (overshoot)
  exitIn: cubicBezier(0.4, 0, 1, 1),        // exit
} as const;
export type EaseName = keyof typeof EASE;
```

`src/core/transition.ts` (`enterTransition`, `ENTER_*`) is deleted; nothing else imports it except `renderJob.ts` and `paintFrame.ts`.

### `src/core/sceneVariant.ts` (new), `direction.ts`, `speaker.ts`

```ts
export type Direction = 'up' | 'down' | 'none';
export type QuoteStyle = 'curly' | 'corner' | 'double-corner';
export interface ValueParts { prefix: string; number: string; suffix: string } // number '' when no ASCII digit
export type SceneVariantInfo =
  | { template: 'big-number'; variant: 'currency' | 'percent' | 'multiplier' | 'scaled-count' | 'plain';
      parts: ValueParts; direction: Direction; suffixText: string /* '×' for text-detected multiplier, else parts.suffix */ }
  | { template: 'quote'; variant: 'short' | 'long'; style: QuoteStyle; quote: string;
      speaker: string | null; context: string }
  | { template: 'timeline'; variant: 'year' | 'date' | 'sequence' | 'plain'; label: string;
      dateParts: { year: string; day: string } | null; step: 1 | 2 | 3 | null }
  | { template: 'keyword-highlight'; variant: 'statement' | 'question'; keywords: string[] /* reveal order */ };

/** Pure, total, deterministic. Effective_Text is scene.text. */
export function detectVariant(scene: Scene): SceneVariantInfo;
export function parseValueParts(value: string): ValueParts;       // Req glossary Value_Parts
export function detectDirection(text: string): Direction;          // direction.ts, Req 2
export function findSpeaker(text: string, q: QuotationMatch): string | null; // speaker.ts, Req 3.3 to 3.7
```

`assignTemplate.ts` gains one export, `findQuote(sentence): { start, end, open, close, inner } | null`, and `matchQuote` becomes `findQuote(...)?.inner ?? null`. Behaviour of the Template_Assigner does not change (P06 to P08 keep passing). `detectVariant` branches on `scene.template`, reads `scene.data` with the same defensive string checks as the old layout, and falls back to the Plain_Variant for any shape it cannot use. The keyword reveal order is the keywords that occur in `scene.text`, sorted by first occurrence (ties by length, longest first).

`detectDirection` implements Requirement 2 with two constant tables (Chinese substrings and English whole words) and a tokenizer for the `than` look-ahead. English words are matched with `/[A-Za-z]+/g` on the lowercased text; for the comparatives it reads the next matched word.

### `src/core/countUp.ts` (new)

```ts
/** Number_Part string at Count_Up progress p in [0, 1]. Exact at p = 1; monotonic in p. */
export function formatCountUp(numberPart: string, progress: number): string;
export function countUpEligible(parts: ValueParts): boolean; // Req 14.1 (not counting the "truncated" check, done by the plan)
```

`formatCountUp` strips separators and the decimal point into an integer string `N` (with `d` decimals), computes `shown = N × round(p × 1e6) / 1e6` with `BigInt` (target is ES2022; exact for 15 integer digits plus decimals, no float error), then re-inserts the decimal point (`d` digits, zero padded) and the thousands separator character found in the source (`,` or `，`), grouped every three integer digits only when the source had separators. "Keep the source formatting": no locale API is used, so output never depends on the browser locale.

### `src/core/lineBreak.ts` (new)

```ts
export interface BreakOptions { maxWidth: number; maxLines?: number; balanced?: boolean }
export function toAtoms(text: string): string[];            // unbreakable units, concatenate to text
export function breakLines(text: string, font: FontSpec, measure: MeasureText, opts: BreakOptions): string[];
export const LINE_START_PROHIBITED: ReadonlySet<string>;     // Req 11.1
export const LINE_END_PROHIBITED: ReadonlySet<string>;       // Req 11.2
```

Algorithm:

1. **Atoms.** Walk the code points. Each Han, kana, or full-width code point is a base atom; a run of Latin letters, digits, and in-word punctuation (`'`, `-`, `.` between alphanumerics, `/`, `@`) is one atom; a Number_Unit_Group (optional currency symbol, number with separators and decimals, attached `%`, `％`, `万`, `亿`, `千`, `倍`, `元`, `x`, `×`) is one atom; `……` and `——` pairs are one atom. A whitespace run attaches to the end of the atom before it (as in today's tokens, so lines keep trailing spaces and concatenate to the text).
2. **Glue.** Every Line_Start_Prohibited character glues to the end of the previous atom (a chain such as `」，` glues in order). Every Line_End_Prohibited character glues to the start of the next atom. A line can then never start with a closer or end with an opener, because it only breaks between atoms. At the start or end of the text the glue is dropped.
3. **Greedy fill** at `maxWidth` on `measure(line.trimEnd())`. An atom wider than `maxWidth` is split by code points (the only way a rule can be broken, as allowed by P87).
4. **Balanced_Wrap** (when `balanced` and the result has two or more lines): binary-search the smallest integer width `w` in `[widest atom, maxWidth]` whose greedy fill gives the same number of lines; return that fill. Greedy line count is non-increasing in width, so the search is valid, and `w - 1` gives more lines (P88).
5. **`maxLines`** is not applied here; the layout checks it and lowers the scale, or truncates (below).

`sceneLayout.ts` no longer exports `wrapText`; its callers (`tests/sceneLayout.test.ts`, p48, p49) are replaced.

### `src/core/sceneTheme.ts` (rewritten)

Keeps `FONT_FAMILY`, `THEME_COLORS` names that `measure.ts` and `tests/measure.test.ts` use, and adds:

```ts
export const SERIF_FAMILY = "'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', Georgia, 'Times New Roman', serif";
export type FontFamilyId = 'sans' | 'serif';
export function fontString(sizePx: number, weight: FontWeight, family: FontFamilyId = 'sans'): string;
export type TypeRole = 'hero' | 'quote' | 'statement' | 'context' | 'kicker' | 'attribution';
export const TYPE_SCALE: Record<TypeRole, { sizes: Record<AspectRatioId, number>; weight: FontWeight; lineHeight: number;
  maxLines: number; widthFactor: Record<AspectRatioId, number>; floor: number | { factor: 0.4 }; family: FontFamilyId }>;
export const PALETTE: Record<SceneTemplate, { accent: string; glow: string; soft: string }> & { ink, muted, rise, fall, track, base: { top, bottom } };
export function contentZone(ratio: AspectRatioId): Rect;
```

`FontSpec` (in `sceneLayout.ts`) gets an optional `family?: FontFamilyId`; `createCanvasMeasure` passes it to `fontString`, `fallbackMeasure` ignores it. `TEMPLATE_BLOCKS`, `STAGE_GLOW`, `QUOTE_MARK*`, `TIMELINE_*` are removed; `THEME_CSS_VARS` stays for the colour-sync test.

### `src/core/sceneLayout.ts` (rewritten)

```ts
export interface FontSpec { sizePx: number; weight: FontWeight; family?: FontFamilyId }
export type MeasureText = (text: string, font: FontSpec) => number;      // unchanged shape
export function layoutScene(scene: Scene, variant: SceneVariantInfo, ratio: AspectRatioId, measure: MeasureText): SceneLayout;
export interface SceneLayout {
  ratio: AspectRatioId; width: number; height: number; zone: Rect;
  scale: number; truncated: boolean; elements: LayoutElement[]; stack: Rect;
}
```

`LayoutElement` is a union with a stable string `id` (used by the motion plan) and, for text, a precomputed `fontCss` string so the painter assigns `ctx.font` without building strings per frame:

| `type` | Fields | Used for |
|---|---|---|
| `text` | `role: TypeRole \| 'mark' \| 'qmark'`, `family`, `font`, `fontCss`, `color`, `align`, `lines: LayoutLine[]` (text, x, baseline, width, `segments` with optional `keyword` index), `lineHeightPx` | statement, quote, context, kicker, attribution, label, quote mark, question mark |
| `value` | `prefix`, `suffix` (text, x, baseline, `fontCss`), `cells: {char, x, w}[]` (final Number_Part, tabular), `numberRight`, `numberFontCss`, `color` | big-number value line |
| `bar` | `rect`, `radius`, `color`, `trackColor \| null`, `fill` (final fraction 0 to 1), `mode: 'count' \| 'draw'` | percent bar, comparison bars, accent bar |
| `arrow` | `points: [x, y][3]`, `color` | Direction_Arrow |
| `rule` | `rect`, `color` | long-quote Quote_Rule (draws top to bottom) |
| `track` | `rect`, `color`, `ticks: number[]`, `tickHeight` | Timeline_Track |
| `nodes` | `cx: number[]`, `cy`, `r`, `kinds: ('filled' \| 'outline')[]`, `color`, `outlineColor` | sequence nodes, plain/year/date ticks are in `track` |
| `marker` | `cx`, `cy`, `r`, `haloR`, `color` | Marker |
| `emphasis` | `keyword: number`, `kind: 'sweep' \| 'underline'`, `rects: Rect[]`, `radius`, `color`, `parent: string[]` (ids of lines they sit on) | keyword Marker_Sweep and Underline |

Layout steps for one scene:

1. Resolve the zone (`contentZone(ratio)`) and block sources from the variant (the element lists of the next section). Every text block has a Type_Role.
2. For `scale` in `[1.0, 0.9, …, 0.4]` (as `k / 10`): size each block `max(round(default × scale), floor)`, break lines with `breakLines(..., balanced: true)` at `zone.width × widthFactor`, and accept the scale when every block has at most `maxLines` lines and the stack height is at most `zone.height`. The `hero` value line is one run of cells: it shrinks until its width is at most the zone width.
3. If no scale fits: scale 0.4, drop the `context` block where Requirement 11.8 allows, keep lines up to `maxLines`, end the last kept line of each cut block with `…`, set `truncated`.
4. Stack the blocks with gaps (Requirement 10.6, decoration gaps in the next section), centre vertically in the zone, shift up by 3% of the zone height (clamped so the stack stays in the zone), centre or left-align lines, and compute decoration geometry from the final text boxes.

The layout is a pure function of its inputs, so the Player memoizes it per `(scene, ratio, measure)` and `renderJob` computes it once per scene (Requirement 19.4).

### `src/core/sceneMotion.ts` (new)

```ts
export type MotionMode = 'full' | 'reduced';
export interface PlanEntry {
  startMs: number; durMs: number; ease: EaseName;
  kind: 'fade-up' | 'draw' | 'pop' | 'count' | 'static';
  fromDy: number; fromScale: number; exitDy: number;
}
export interface MotionPlan {
  durationMs: number; settleMs: number; exitStartMs: number | null; glowDir: 1 | -1;
  entries: PlanEntry[];                                     // aligned with layout.elements
  countUp: { elementIndex: number; startMs: number; durMs: number; numberPart: string } | null;
  haloIndex: number | null;                                 // marker element, for idle breathing
}
export function staggerStarts(n: number, settleMs: number): number[];
export function buildMotionPlan(layout: SceneLayout, variant: SceneVariantInfo, sceneIndex: number,
  durationMs: number, isLast: boolean): MotionPlan;

export interface ElementState { opacity: number; dy: number; scale: number; progress: number; halo: number; text: string | null }
export interface FrameState { layer: number; glow: { intensity: number; dx: number }; elements: ElementState[] }
export function evaluateFrame(plan: MotionPlan, layout: SceneLayout, tMs: number, mode: MotionMode, out?: FrameState): FrameState;
```

- `settleMs = min(1400, 0.4 × durationMs)`; `exitStartMs = isLast ? null : durationMs - 240`.
- `staggerStarts(n, S)`: `cap = min(700, S - 300)`. For `n = 1` it returns `[0]`. Otherwise `g = min(90, floor(cap / (n - 1)))`; when `g ≥ 60` starts are `i × g`. When `g < 60`, slots are `floor(cap / 60) + 1` and element `i` takes slot `floor(i × slots / n)` at `60 × slot` (elements share a start; Requirement 12.3 exception). Every start is at most 700 and at most `S - 300`.
- `durMs = clamp(nominal, 300, min(600, S - start))`, so every entrance ends by the Settle_Time. Nominal values are in the motion tables.
- `evaluateFrame` in `full` mode: for each entry, `p = clamp((t - start) / dur, 0, 1)`, `e = EASE[ease](p)`, then `opacity = clamp(e, 0, 1)`, `dy = fromDy × (1 - e)`, `scale = fromScale + (1 - fromScale) × e`, `progress = e` for draws; the exit multiplies opacity by `1 - exitIn(q)` and adds `exitDy × exitIn(q)` with `q = clamp((t - exitStart) / 240, 0, 1)`; the glow intensity is `expoOut(t / 600)` times the same exit factor, and `glow.dx = glowDir × 0.03 × frameWidth × t / durationMs`. Count-up: `text = formatCountUp(number, quartOut(clamp((t - start)/dur)))`. Marker halo: `0.35 + 0.12 × sin(2π × max(0, t - settle) / 2400)` while in the Hold_Phase, 0.35 before.
- In `reduced` mode: `layer = min(1, t / 200)`, every element `{opacity: 1, dy: 0, scale: 1, progress: 1, halo: 0.35, text: null}`, glow intensity 1, `dx` 0, no exit.
- `out` lets callers reuse one `FrameState` between frames (the preview loop and `renderJob` do). Without it the function allocates a new object.

### `src/core/previewClock.ts` (new)

```ts
export type ClockMode = 'playing' | 'replay' | 'frozen';
export interface ClockState { sceneId: string; mode: ClockMode; anchorMs: number; anchorAt: number;
  durationMs: number; settleMs: number; exitStartMs: number | null }
export interface ClockInput { sceneId: string; durationMs: number; settleMs: number; exitStartMs: number | null;
  playing: boolean; remainingMs: number }
export function nextClock(prev: ClockState | null, input: ClockInput, nowMs: number): ClockState;
export function elapsedAt(c: ClockState, nowMs: number): number;     // always in [0, durationMs]
export function needsFrames(c: ClockState, nowMs: number): boolean;
```

Rules (Requirements 18.1 to 18.6):

| Event | Result |
|---|---|
| First input, or `sceneId` changed, `playing` | `playing`, `anchorMs = duration - remainingMs`, `anchorAt = now` |
| First input, or `sceneId` changed, paused | `replay`, `anchorMs = 0` (entrance plays once, then the clock stays at the Settle_Time) |
| Same scene, paused → playing | `playing`, `anchorMs = duration - remainingMs` |
| Same scene, playing → paused | `frozen`, `anchorMs = min(elapsedAt(prev, now), exitStartMs ?? duration)` |
| Same scene, no change in `playing` | state unchanged (so an aspect-ratio change keeps the elapsed time) |

`elapsedAt`: `playing` is `min(duration, anchorMs + now - anchorAt)`; `replay` is `min(settle, now - anchorAt)`; `frozen` is `anchorMs`. `needsFrames` is true while `playing` and elapsed `< duration`, or `replay` and elapsed `< settle`. The `sceneId` is built by the Player from `index`, `text`, `template`, `durationMs`, and the storyboard revision, so scene change, regeneration, and retime change it and an aspect-ratio change does not.

### `src/core/grain.ts` and `src/core/contrast.ts` (new)

```ts
export const GRAIN_TILE = 128;
export function grainTile(size: number, seed: number): Uint8ClampedArray; // RGBA, alpha ≤ 10 (3.9%), mulberry32(seed)
export function relativeLuminance(hex: string): number;
export function contrastRatio(fg: string, bg: string, fgAlpha?: number): number; // WCAG 2.x, fg composited over bg
```

### `src/video/canvasTypes.ts` (extended)

`FrameContext` adds only what the painter uses: `strokeStyle`, `lineWidth`, `lineCap`, `stroke()`, `createPattern(image, repetition): CanvasPattern | null`, and `fillStyle: string | CanvasGradient | CanvasPattern`. `roundRect` is not used (older Safari lacks it); rounded rectangles keep the `arcTo` path of today's `fillRoundedRect`. `ellipse` is not used; the glow keeps the unit-circle gradient under `translate` + `scale` trick. `measureText`, `save`, `restore`, `setTransform`, `translate`, `scale`, `globalAlpha`, `arc`, `arcTo`, `fill`, and the gradient methods already exist.

### `src/video/scenePainter.ts` (new; replaces `paintFrame.ts`)

```ts
export interface PaintSource { layout: SceneLayout; plan: MotionPlan; template: SceneTemplate }
export interface PainterDeps { createTile(size: number, rgba: Uint8ClampedArray): unknown /* CanvasImageSource */ }
export interface ScenePainter { paint(ctx: FrameContext, src: PaintSource, tMs: number, mode: MotionMode, scale: number): void }
export function createScenePainter(deps: PainterDeps): ScenePainter;
```

Draw order per frame (Requirement 7.1): `setTransform(scale…)` → base gradient → (layer alpha) glow → grain → vignette → elements in layout order, each wrapped by `save` / `translate(cx, cy + dy)` / `scale` / `globalAlpha = opacity × layer` / `restore` only when its state is not the identity. The painter keeps a `FrameState` scratch object and the grain surface, nothing else. Per-type drawing:

- `text`: `ctx.font = fontCss` only when it differs from the last assigned value; `fillText` per segment; secondary-keyword segments draw Ink, then redraw in the accent at the emphasis `progress` as `globalAlpha`.
- `value`: Prefix and Suffix at their layout `x`; the shown Number_Part string (`state.text ?? final`) is drawn one cell per character, right-aligned to `numberRight` (digit cells have the widest-digit width, so digits never shift). The anchor is one expression in the layout of the value; a centred count-up (if manual check 10 fails) changes only that expression.
- `bar`: track `fillRect`/rounded path, then fill with width `rect.width × fill × (mode 'count' ? countEase : progress)`.
- `arrow`: `beginPath` / `moveTo` / `lineTo` / `closePath` / `fill`.
- `rule`: `fillRect` with height `rect.height × progress` (top to bottom). `track`: `fillRect` with width `rect.width × progress`, ticks above the progress edge only.
- `nodes`/`marker`: `arc` + `fill`, outlined nodes `arc` + `stroke`; marker halo at `globalAlpha = halo`.
- `emphasis`: sweep rounded path with width `rect.width × progress` at `soft` colour; underline `fillRect` with width `rect.width × progress`.

### `src/video/stageController.ts` and `stageDeps.ts` (new)

```ts
export interface StageDeps {
  supports2d(): boolean;                                  // detached-canvas probe, memoized
  getContext(canvas: HTMLCanvasElement): FrameContext | null;
  clock: FrameClock;                                       // existing interface: now / request / cancel
  devicePixelRatio(): number;
  reducedMotion: { matches(): boolean; subscribe(cb: (matches: boolean) => void): () => void };
  createTile: PainterDeps['createTile'];
}
export function defaultStageDeps(): StageDeps;            // no 2D, setTimeout clock, dpr 1, never reduced
export function createBrowserStageDeps(): StageDeps;      // main.tsx only

export interface StageController {
  setCanvas(canvas: HTMLCanvasElement | null): void;
  setSource(src: PaintSource | null, sceneId: string): void;
  setPlayback(input: { durationMs: number; playing: boolean; remainingMs: number }): void;
  setMotionMode(mode: MotionMode): void;
  setSize(cssWidth: number, cssHeight: number): void;     // resizes the backing store, repaints before the next paint
  dispose(): void;
}
export function createStageController(deps: StageDeps): StageController;
```

The controller owns the `ClockState`. Each setter calls `nextClock` where relevant, then `schedule()`. `schedule()` requests one frame through `deps.clock.request` if none is pending. The frame callback computes `elapsedAt(clock, now)`, paints, and requests the next frame only when `needsFrames`. A size change sets `canvas.width = round(cssWidth × dpr)`, `canvas.height = round(cssHeight × dpr)`, repaints at the current elapsed time, and does not change the clock. The painting `scale` is `canvas.width / layout.width`. No React state is read or written in the loop (Requirement 18.7).

### `src/components/StageCanvas.tsx` (new) and `Player.tsx`, `SceneView.tsx` (changed)

`StageCanvas` props: `source`, `sceneId`, `playback`, `reducedMotion`, `size` (the fitted Stage_Frame size from the existing `fitStage`/`useElementSize`), `deps`. It renders `<canvas aria-hidden="true" className="sb-stage-canvas">` plus the hidden text alternative, creates the controller in `useEffect`, and passes props in `useLayoutEffect`s keyed on the changing value. If `deps.supports2d()` is false at first render it renders `SceneView` (Fallback_View) and the visible text instead and creates no controller.

`Player` changes: it computes `variant = detectVariant(scene)`, `layout = layoutScene(scene, variant, ratio, measure)`, `plan = buildMotionPlan(layout, variant, scene.index, scene.durationMs, scene.index === total - 1)` with `useMemo`, passes them to `StageCanvas`, and drops the `.sb-stage` DOM scaling (`stageStyle`, `useElementWidth` for the stage). The screen element, the tag badge, the progress list, the controls, and the position label (`aria-live="polite"`) stay as they are. The `reducedMotion` prop wins over `deps.reducedMotion`; `usePrefersReducedMotion` is rewritten on top of the injected `reducedMotion` object (state set in an effect, so a preference change repaints on the next frame, Requirement 16.5).

`SceneView` keeps its name and file. It takes `{ scene, layout }`, renders text elements only (class names `sb-big-number__value`, `sb-quote__text`, `sb-timeline__label`, `sb-keyword-highlight__text`, `sb-scene__caption` stay for the Fallback_View tests), uses the CSS gradient `linear-gradient(#14110f, #090807)` on the screen, and replays only the `sb-scene-fade` (200 ms) when keyed by scene change. The `sb-scene-enter` keyframes, `--sb-enter-offset`, `.sb-scene--motion`, and the per-block decorations (`.sb-quote__mark`, `.sb-timeline__track`, `.sb-timeline__dot`) are removed from `app.css`.

Scene_Text_Alternative: `<p class="sb-visually-hidden" data-testid="scene-text-alt">{TEMPLATE_LABELS[template]}: {scene.text}</p>`, outside any live region, rendered only when the canvas is shown (the Fallback_View is visible text already).

### `src/video/renderJob.ts` (changed)

- `layouts` become `sources: PaintSource[]`, built with `detectVariant`, `layoutScene`, `buildMotionPlan(..., isLast)`.
- `paint(k)` calls `painter.paint(ctx, sources[frame.sceneIndex], frame.elapsedMs, 'full', 1)`.
- `collectFonts` returns `{sizePx, weight, family}` triples, and `createBrowserRenderDeps().fontsReady` loads `fontString(size, weight, family)` (sans and serif, Requirement 8.7). `RenderDeps` gains `createTile`; its default builds a canvas and `putImageData`.
- The reduced-motion preference is never read (Requirement 16.4).

## Data Models

### Visual specification

**Content_Zone** (logical px; `x, y, w, h`), the 6% Safe_Area except `9:16`:

| Ratio | Frame | x | y | w | h | Optical shift (3% h) |
|---|---|---|---|---|---|---|
| 16:9 | 1920×1080 | 115.2 | 64.8 | 1689.6 | 950.4 | 28.5 |
| 9:16 | 1080×1920 | 64.8 | 230.4 | 950.4 | 1305.6 | 39.2 |
| 1:1 | 1080×1080 | 64.8 | 64.8 | 950.4 | 950.4 | 28.5 |
| 4:5 | 1080×1350 | 64.8 | 81 | 950.4 | 1188 | 35.6 |

**Type roles** (size per `16:9 / 9:16 / 1:1 / 4:5` at scale 1.0, from Requirement 8.1, with the max line width in px from Requirement 10.4 and Max_Lines from 11.6):

| Role | Sizes | Weight / line height | Family | Max width px (16:9 / 9:16 / 1:1, 4:5) | Max lines | Floor |
|---|---|---|---|---|---|---|
| hero | 220 / 180 / 190 / 190 | 800 / 1.0 | sans | zone width | 2 | 40% |
| quote (short) | 96 / 84 / 84 / 84 | 600 / 1.35 | serif | 1216.5 / 874.4 / 817.3 | 3 | 40% |
| quote (long) | 68 / 64 / 62 / 62 | 600 / 1.35 | serif | same as quote | 7 | 40% |
| statement | 88 / 80 / 78 / 78 | 700 / 1.3 | sans | 1317.9 / 874.4 / 817.3 | 5 | 40% |
| context | 44 / 44 / 42 / 42 | 400 / 1.5 | sans | 1182.7 / 855.4 / 798.3 | 3 | 30 px |
| kicker | 34 / 34 / 32 / 32 | 600 / 1.2 | sans | same as context | 1 | 26 px |
| attribution | 36 / 36 / 34 / 34 | 600 / 1.3 | sans | same as context | 1 | 26 px |

At scale `s` every size is `max(round(default × s), floor)`; decoration sizes below multiply by `s` too. Gap between text blocks: `max(24, 0.45 × larger font size)`.

**Palette** (contrast ratios by the WCAG 2.x formula, computed against the Stage_Light of each template, which is the Base_Background top `#14110f` plus the glow at 18% accent):

| Colour | Hex | Notes |
|---|---|---|
| Base top / bottom | `#14110f` / `#090807` | vertical gradient |
| Ink | `#f4f0e8` | 11.4 to 12.4:1 on the four Stage_Lights |
| Muted | `#a8a196` | context, kicker, attribution; 5.1 to 5.5:1 |
| Rise / Fall | `#5fd38d` / `#ff7b72` | 6.9 to 7.5:1 / 5.1 to 5.6:1 |
| Track | `#736b60` | unfilled bars, track, ticks, outlined nodes; 3.6:1 on `#14110f` |
| big-number accent / Stage_Light | `#ffb547` / `#3e2f19` | accent 7.4:1; Ink on its sweep `#745426` 6.1:1 |
| keyword-highlight accent / Stage_Light | `#4fd1b5` / `#1f342d` | accent 7.1:1; Ink on sweep `#2c6053` 6.4:1 |
| quote accent / Stage_Light | `#ff7a90` / `#3e2426` | accent 5.7:1; Ink on sweep `#743c44` 7.5:1 |
| timeline accent / Stage_Light | `#6cb4ff` / `#242e3a` | accent 6.3:1; Ink on sweep `#385471` 6.9:1 |

Glow is the accent at 18% alpha, Soft the accent at 28% alpha (composited over the Stage_Light for the sweep contrast). The accent colours equal the existing `--sb-c-*` variables. A unit test (`tests/sceneTheme.test.ts`) recomputes every ratio, so a palette edit that breaks 4.5:1 or 3:1 fails.

**Background layers** (Requirement 7), in this order:

1. Linear gradient `#14110f` → `#090807`, top to bottom, full frame.
2. Template_Glow: radial gradient under `translate(0.5W + dx, 1.05H)` and `scale(1.10W, 0.80H)`; stops `0: glow`, `0.65: glow at alpha 0`; `globalAlpha = intensity × layer`.
3. Grain: `grainTile(128, 0x5CE4E)` (alpha at most 10 of 255, about 3.9%, white or black pixels) as a repeating pattern, `fillRect` over the frame.
4. Vignette: circular radial gradient centred in the frame, inner radius 30% of the diagonal (transparent), outer radius 50% of the diagonal at `rgba(0, 0, 0, 0.35)`.

**Element lists, geometry, and motion.** Motion times are for `S = 1400` (Display_Duration 3500 ms or more); for shorter scenes `staggerStarts` compresses the starts and the clamp shortens durations, never below 300 ms except keyword reveals. Slot `n` means the n-th start from `staggerStarts` (about 90 ms apart at `S = 1400`). Fade-up lines: opacity 0→1, dy +24→0, expoOut, 450 ms. Hero: opacity 0→1, dy +32→0, scale 0.96→1, expoOut, 600 ms. Exit (non-last): all elements opacity →0 and dy 0→-12 over 240 ms with `exitIn`.

*big-number* (hero accent value; context Muted; arrow Rise or Fall; bars as listed):

| Order | Element | Geometry (in the stack, centred on the zone) | Motion |
|---|---|---|---|
| 0 | `arrow` (Direction up or down only) | filled triangle, height `0.40 × numberSize`, left of the value line with gap `0.25 × numberSize`; the arrow plus value line group is centred | opacity 0→1, dy ±16→0 (up: from below, down: from above), expoOut, 450 ms |
| 1 | `value` | Prefix and Suffix at 55% of the Number_Part size on the shared baseline; digits in tabular cells; right edge `numberRight` fixed | hero fade-up; count-up starts with it, `min(1000, 0.3 D)` ms, quartOut |
| 2 | `bar` | below the value, gap `0.14 × numberSize`. Percent (0 to 100): track Track colour + fill accent, `10 × s` px tall. Multiplier (1 < N ≤ 20): two bars, `10 × s` tall, 12 px apart, the first `max(0.04, 1/N)` of the line width. Others: accent bar `6 × s` tall. All as wide as the value line | percent fill follows the count-up progress (`mode: 'count'`); other bars draw left to right, quartOut, 500 ms; opacity 0→1 over the same time |
| 3… | `context` lines (Muted, the value's first occurrence redrawn in accent) | gap `0.5 × contextSize` below the bars | fade-up per line, one slot each |

*quote* (serif quote Ink; mark and rule accent; attribution and context Muted):

| Order | Element | Geometry | Motion |
|---|---|---|---|
| 0 | `mark` (the opening glyph of the Quote_Style) | short: centred above the lines, `2.4 × quoteSize`; long: `1.4 × quoteSize`, left-aligned above the rule | opacity 0→1, scale 0.9→1, popOut, 450 ms |
| 1 | `rule` (long only) | `4 × s` wide, spans the quote lines, `0.5 × quoteSize` left of the column | draw top to bottom, quartOut, 500 ms |
| 2… | quote lines | short: centred; long: left-aligned to the column (column width = widest line, column centred with the rule) | fade-up per line |
| next | `attribution` (`— Speaker` Latin, `—— Speaker` otherwise) | below the quote, gap `0.45 × quoteSize` | fade-up |
| next | `context` lines | below | fade-up |

*timeline* (label accent; kicker and context Muted):

| Order | Element | Geometry | Motion |
|---|---|---|---|
| 0 | `track` | width `0.70 × zone width`, `3 × s` thick, Track colour; five ticks (`14 × s` tall) at 0, 25, 50, 75, 100% for year, date, plain | draw left to right, quartOut, 500 ms |
| 1 | `nodes` (sequence only) | three nodes at 0, 50, 100% of the track, radius `7 × s`; before the Step: filled accent; after: outlined Track colour (`2 × s` stroke) | opacity 0→1, scale 0.9→1, expoOut, 300 ms |
| 2 | `marker` | year/date/plain: track centre; sequence: node at Step_Position. Radius `9 × s`, halo radius `20 × s` | opacity 0→1, scale 0.9→1, popOut, 450 ms; halo breathes in the Hold_Phase |
| 3 | `kicker` (Year_Part, dates with parts) | centred, below the track | fade-up |
| 4 | `label` (the hero; Day_Part when there are Date_Parts) | gap `0.45 × labelSize` | hero fade-up |
| 5… | `context` lines | below | fade-up |

*keyword-highlight* (statement Ink; keywords accent):

| Order | Element | Geometry | Motion |
|---|---|---|---|
| 0 | `qmark` (question variant) | `?` or `？` centred above, `2 × statementSize`, accent at 30% alpha | fade-up (dy +24→0), 450 ms |
| 1… | statement lines | centred | fade-up per line |
| after | `emphasis` per keyword in reveal order | Primary: Marker_Sweep (rounded rectangle, pad `0.15 em`, radius `0.2 em`, Soft colour) behind every occurrence; Secondary: Underline `4 × s` thick, `0.12 em` below the baseline, accent, and the text redrawn in accent | draw left to right, quartOut. Reveal `r₀ = max(250, 0.30 S)`, duration 300 ms (240 ms when the three reveals would not fit by `S`), spacing `clamp(⌊(S - r₀ - dur) / (m - 1)⌋, 140, 300)`. For `S = 1400`: starts 420, 720, 1020 for three keywords |

All five percent/multiplier/accent bars, the Direction_Arrow, the rule, and the track stay in the Content_Zone: the layout adds their heights to the stack before centring and checks the widths against the zone.

**Frame timeline (all templates).**

| Phase | Time | Glow | Content |
|---|---|---|---|
| Entrance | 0 to Settle (`min(1400, 0.4 D)`) | 0→1 over the first 600 ms, expoOut | elements enter by the tables; the first starts at 0, every start is at most 700 |
| Hold | Settle to `D - 240` (to `D` for the last scene) | drifts `±0.03 W` over D (even index right, odd left) | still; only the timeline marker halo moves (2400 ms period, ±0.12 alpha) |
| Exit | `D - 240` to `D` (not last) | 1→0 | opacity 1→0, dy 0→-12, `exitIn` |

Reduced motion: whole scene opacity `min(1, t / 200)` as one layer, no offsets, no scale, draws complete, final number shown, no exit, glow fixed at full intensity.

### Correctness-relevant data shapes

The shapes are the TypeScript interfaces in "Components and Interfaces". Invariants the tests rely on: `plan.entries.length === layout.elements.length`; `evaluateFrame(...).elements.length === layout.elements.length`; every element `id` is unique within a layout; every `text` line list concatenates to its block text when `truncated` is false.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework reflection: the candidate properties of the requirements are kept, with these consolidations. Frame determinism and the preview-versus-export parity are one property (P80), because parity follows from the painter being a pure function of its arguments. The tabular-cell rule (Requirement 8.5) joins the stable count-up layout (P85). The hero-to-context ratio and the Floor_Size rules join the layout property (P89). Direction arrows and bars are draw-call examples, not properties. Numbering continues from P75.

### Property 76: Variant detection is total, safe, and grounded in the text

*For any* Scene that the Storyboard_Validator accepts, including Scenes with a Manual_Template over unrelated text, `detectVariant` returns a variant whose template equals the Scene's template, returns the Plain_Variant (`plain` or `statement`, `short` or `long` quote without speaker) when no rule matches, returns the same value on a second call, and returns Variant_Details whose text values (Prefix, Number_Part, Suffix, Speaker, Year_Part, Day_Part, keywords) are substrings of the Effective_Text or the Scene's data.

**Validates: Requirements 1.1, 1.6, 4.1, 4.5, 6.1, 6.2, 6.3**

### Property 77: Big-number variant precedence

*For any* value generated from the currency, percent, multiplier, scaled-count, and plain families and any surrounding text, the detected variant equals the reference model of criteria 1.2 to 1.6 applied in the order currency, percent, multiplier, scaled-count, plain.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6**

### Property 78: Direction follows the word model

*For any* text built from random Up_Words, Down_Words, comparatives followed or not by `than`, and filler (English and Chinese), `detectDirection` equals the reference model: `up` with an Up_Word and no Down_Word, `down` with a Down_Word and no Up_Word, otherwise `none`.

**Validates: Requirements 2.2, 2.3, 2.4, 2.5, 2.6**

### Property 79: Speaker round trip

*For any* accepted Speaker `S`, verb `V`, modifier `M`, and quote `Q`, the texts `S V, "Q"`, `"Q," S V.`, and `S<M>V：「Q」` yield Speaker `S`; *for any* pronoun in place of `S`, no Speaker is returned; a returned Speaker is always a substring of the Effective_Text outside the quotation.

**Validates: Requirements 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**

### Property 80: Frames are deterministic and identical for preview and export

*For any* Scene, Aspect_Ratio, elapsed time, Motion_Mode, and `isLast` flag, two evaluations of the motion plan give equal Element_States, and two painter runs (a fresh painter and a painter that already painted other frames) on a recording context produce equal draw-call recordings after removing the first `setTransform` (the backing-store scale).

**Validates: Requirements 12.1, 17.4**

### Property 81: Motion timing budget

*For any* Scene and Display_Duration in [2000, 8000], in `full` mode: the first entrance starts at 0 ms and every start is at most 700 ms; consecutive starts of one sequence differ by 60 to 140 ms or are equal (shared start); entrance durations are 300 to 600 ms (240 to 400 ms for keyword reveals); every entrance ends by the Settle_Time; all text elements are at their final state from the Settle_Time to the Exit_Start; entrances use only Ease_Out_Curves; scale starts at 0.9 or more and offsets at 40 px or less; overshoot occurs only on the mark and the marker with a peak scale of at most 1.06; the Exit_Phase lies in the last 240 ms for non-last Scenes only; main text lines reach opacity 0.9 by `min(900, settle)` ms; the Count_Up, when present, starts with the value entrance and ends by the Settle_Time.

**Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 13.1, 13.7, 14.1, 14.2, 15.1, 15.2, 15.3**

### Property 82: Seamless scene boundaries

*For any* non-last Scene and Display_Duration, the frame at elapsed 0 and the frame at the Display_Duration both have glow intensity 0 and opacity 0 on every element.

**Validates: Requirements 12.9**

### Property 83: Reduced motion has no transform

*For any* Scene and elapsed time with Motion_Mode `reduced`, every element has `dy` 0, `scale` 1, `progress` 1, and no count-up text; the layer opacity equals `min(1, t / 200)`; the glow intensity is 1 with `dx` 0; the frame at `Display_Duration` has layer 1 for the last and for non-last Scenes alike.

**Validates: Requirements 16.1, 16.2, 16.3**

### Property 84: Count-up ends exactly and never goes back

*For any* Number_Part (digits, optional separators, optional decimals) and progress values `p ≤ q` in [0, 1], `formatCountUp(n, p)` has the same number of decimals and separator style as `n`, its numeric value is at most that of `formatCountUp(n, q)`, and `formatCountUp(n, 1)` equals `n` exactly.

**Validates: Requirements 14.3, 14.4, 14.5**

### Property 85: Stable value layout during count-up

*For any* countable value, measure function, and Count_Up progress, the Prefix and Suffix positions equal their final positions, the right edge of the shown Number_Part equals the final right edge, and every digit occupies a cell of the widest-digit width.

**Validates: Requirements 14.6, 8.5**

### Property 86: Keyword reveal order and timing

*For any* keyword-highlight Scene and Display_Duration, reveals follow the first-occurrence order of the keywords that occur in the text, the first starts at 250 ms or later, consecutive starts are 140 to 300 ms apart, and the last reveal ends by the Settle_Time.

**Validates: Requirements 5.5, 13.5, 13.6**

### Property 87: Line-breaking rules

*For any* Chinese, English, or mixed text, font size, and monotone measure function, no line starts with a Line_Start_Prohibited character or ends with a Line_End_Prohibited character unless a single atom is wider than the line, no Number_Unit_Group is split across lines, and the lines concatenate to the original text.

**Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.9**

### Property 88: Balanced wrap is minimal

*For any* block that wraps into two or more lines, wrapping at 1 px less than the width chosen by Balanced_Wrap produces more lines.

**Validates: Requirements 11.5**

### Property 89: Layout fits the Content_Zone

*For any* Scene, Aspect_Ratio, and measure function, every line and decoration lies inside the Content_Zone; each block respects its Max_Lines and Floor_Size; the chosen scale is the largest of 1.0 to 0.4 at which the blocks fit, or 0.4 with `truncated` set; the hero is at least 2.5 times the context size; and the gap between consecutive text blocks is at least `max(24, 0.45 × larger font size)`.

**Validates: Requirements 8.1, 8.2, 8.3, 8.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 11.6, 11.7, 11.8**

### Property 90: No flashing

*For any* Scene and Display_Duration, sampling the motion every 1000/60 ms shows no element whose opacity goes from at most 0.2 to at least 0.8 and back to at most 0.2 more than once in any 1000 ms window, and no periodic term has a period under 2000 ms.

**Validates: Requirements 15.4**

### Property 91: Preview clock

*For any* sequence of playback events (play, pause, scene change, retime, ratio change) at increasing times, the elapsed time stays within `[0, Display_Duration]`, a paused scene never shows the Exit_Phase, a scene change while paused restarts at 0 and stops at the Settle_Time, an aspect-ratio change keeps the elapsed time, and `needsFrames` is false whenever the clock is frozen or has reached the Settle_Time in `replay`.

**Validates: Requirements 18.1, 18.2, 18.3, 18.4, 18.6**

## Error Handling

- **No 2D context** (jsdom, locked-down browsers): `supports2d()` is false, so `StageCanvas` renders the Fallback_View. If `getContext` returns null after mount (for example context lost at creation), the controller is not created and the component switches to the Fallback_View through one state update.
- **Context lost or canvas resized to zero**: `setSize` ignores sizes below 1 px (the Stage_Fitter keeps its last size, as today); painting is skipped while the backing store is empty.
- **Painter or layout throws** (unexpected data): `Player` wraps layout and plan creation in `try/catch` and falls back to the Fallback_View for that Scene; `renderJob` already reports `failed` through its existing `try/catch` in `begin` and `tick`.
- **Unknown or malformed `scene.data`**: `detectVariant` returns the Plain_Variant; the layout reads data with the same string guards as the current `sceneLayout.ts`.
- **Empty or whitespace-only block text**: `breakLines` returns `[]`; the layout drops the element instead of drawing it.
- **BigNumber with no digits or more than 15 integer digits**: no count-up, final value from the start (Requirement 14.1).
- **Fonts not ready**: unchanged (3 s timeout in `fontsReady`). The preview measures with the context's current font stack and may re-layout nothing; a font swap after first paint changes only glyph shapes, and the next scene change re-measures through the measurer cache keyed by font string.
- **Hidden tab**: `requestAnimationFrame` stops; the Preview_Clock uses clock time, so the preview shows the correct frame on return; export behaviour (cancel on hidden) is unchanged.
- **`devicePixelRatio` changes** (window moved between displays): the Player calls `setSize` again on the next resize or `matchMedia` resolution event the browser deps expose; otherwise the next scene change re-reads it. Painting stays correct, only sharpness is affected.

## Testing Strategy

### Approach

Pure modules get property tests (P76 to P91, `fast-check`, `{ numRuns: 100 }`, one file each, with the `Feature: scenebeat-scene-visuals, Property N: <text>` comment and `**Validates: Requirements X.Y**`) and example tests. The painter, the controller, the Player, and the Fallback_View are tested with fakes: a recording `FrameContext`, a manual `FrameClock`, fake `StageDeps`, and a manual size observer. Canvas appearance is not asserted pixel by pixel; the draw-call recordings and the manual Chrome checklist cover it. Property tests use the existing arbitraries file, extended with generators for variant texts (value families, directions, speaker forms, dates, sequence markers), mixed CJK/Latin text, monotone measure functions, durations, playback event sequences, and Number_Parts.

### Property test files

| Property | File |
|---|---|
| P76 | `tests/properties/p76-variant-total.property.test.ts` |
| P77 | `tests/properties/p77-big-number-variant.property.test.ts` |
| P78 | `tests/properties/p78-direction.property.test.ts` |
| P79 | `tests/properties/p79-speaker.property.test.ts` |
| P80 | `tests/properties/p80-frame-determinism.property.test.ts` |
| P81 | `tests/properties/p81-motion-timing.property.test.ts` |
| P82 | `tests/properties/p82-scene-boundaries.property.test.ts` |
| P83 | `tests/properties/p83-reduced-motion.property.test.ts` |
| P84 | `tests/properties/p84-count-up.property.test.ts` |
| P85 | `tests/properties/p85-count-up-layout.property.test.ts` |
| P86 | `tests/properties/p86-keyword-reveal.property.test.ts` |
| P87 | `tests/properties/p87-line-breaking.property.test.ts` |
| P88 | `tests/properties/p88-balanced-wrap.property.test.ts` |
| P89 | `tests/properties/p89-layout-fits-zone.property.test.ts` |
| P90 | `tests/properties/p90-no-flashing.property.test.ts` |
| P91 | `tests/properties/p91-preview-clock.property.test.ts` |

### Unit and component tests (new)

- `tests/sceneVariant.test.ts`: the example table of Requirement 21.3 (`增长了 35%` percent up, `$3.5 million` currency, `快了 10 倍` multiplier, `用户少了 2 万` scaled-count down, `Lisa Su said, "We ship."` speaker `Lisa Su`, `主持人笑着说：「慢慢来。」` speaker `主持人`, `He said, "OK."` no speaker, `2025年3月5日` date with parts, `首先` sequence step 1, forced Manual_Template on unrelated text gives the Plain_Variant), plus every other variant in English and Chinese, and "more than 300 people" showing no arrow.
- `tests/countUp.test.ts`, `tests/easing.test.ts` (curve endpoints, `e(p) ≥ p` on a grid, popOut peak scale at most 1.06), `tests/grain.test.ts` (same seed gives same data, alpha at most 10), `tests/sceneTheme.test.ts` (palette contrast, accent equals the `--sb-c-*` CSS values, font stacks), `tests/lineBreak.test.ts` (kinsoku examples, number groups, `……`), `tests/previewClock.test.ts` (event table), `tests/sceneMotion.test.ts` (per-template order tables, `staggerStarts` examples for D = 2000, 3500, 8000).
- `tests/scenePainter.test.ts` (replaces `paintFrame.test.ts`): a recording `FrameContext` that serializes each call with rounded numbers and the `fillStyle`, `globalAlpha`, and `font` at call time. Snapshot matrix (Requirement 21.4): 17 Scenes (big-number ×5 plus `up` and `down` arrows, quote short and long with and without Speaker, timeline year, date, sequence, plain, keyword statement and question). At 16:9, `full` mode at 0 ms, `settle / 2`, `settle`, and `D - 120` (68 recordings) and `reduced` mode at 100 ms and `D - 120` (34 recordings); at 9:16, 1:1, and 4:5, `full` mode at `settle` only (51 recordings). About 153 recordings in total, one snapshot file per ratio, generated from a table. Fixed-ordering checks: base gradient, glow, grain, vignette, then elements; draw-call budget (at most 4 gradient creations, 1 `createPattern`, and 250 calls per frame; `ctx.font` assigned at most once per distinct font).
- `tests/StageCanvas.test.tsx` and `tests/stageController.test.ts`: with a fake context and manual clock: canvas size is `css × dpr` (Requirement 17.2, 17.3), resize repaints, paused and settled requests no frames (18.6), paused scene change replays once then stops (18.3), play requests frames until the end, ratio change keeps the elapsed time (18.4), end of the last scene keeps the last frame (18.5), the React render count does not grow during frames (18.7), reduced-motion preference change takes effect on the next frame (16.5), no 2D context shows the Fallback_View with visible text, hidden alternative text present otherwise and not in a live region (20.1 to 20.3).
- `tests/parity.test.tsx` (Requirement 21.5): the controller of a `StageCanvas` and `renderVideo` both paint the same Storyboard and ratio into recording contexts; the recordings for equal `(scene, elapsedMs)` pairs are equal after dropping the first `setTransform`; the test also asserts `isLast` and `mode: 'full'` on the export side even when the fake `matchMedia` reports reduced motion.
- `tests/Player.test.tsx` keeps the controls, empty state, disabled prop, and stage fit sections and asserts that `renderJob`'s `RenderDeps` and the Player use the same `measure` (shared measurer).

### Existing tests to update or replace

| Test | Action |
|---|---|
| `tests/properties/p47-enter-transition.property.test.ts` | Delete; replaced by P81 and P82 (`transition.ts` is removed). |
| `tests/properties/p48-layout-fits.property.test.ts` | Delete; replaced by P89. |
| `tests/properties/p49-layout-scale.property.test.ts` | Delete; replaced by P89 (largest fitting scale) and P87 (wrapping). |
| `tests/paintFrame.test.ts` | Delete; replaced by `tests/scenePainter.test.ts`. |
| `tests/sceneLayout.test.ts` | Rewrite for the new `layoutScene(scene, variant, ratio, measure)` and `breakLines` (safe-area, truncation, centring cases kept as examples). |
| `tests/Player.test.tsx` | Replace "Player transitions (Req 5.10, 5.11)", "Player aspect ratio stage (Req 8.5)" (the `scale(screenWidth / frameWidth)` test), "Player layout matches layoutScene (Req 8.6)", and the keyframe test; adapt "Player template layouts (Req 5.1)" to the Fallback_View text (jsdom has no 2D context). |
| `tests/App.test.tsx` (line 176, `.sb-stage blockquote.sb-quote__text`) | Query the Fallback_View selector or the text alternative (`.sb-scene blockquote.sb-quote__text`). |
| `tests/renderJob.test.ts` | Change its fake context frame grouping (it relies on `paintFrame` starting each frame with `setTransform`; the painter still does), add `createTile` to the fake `RenderDeps`, expect fonts of both families, expect `isLast` handling, and keep the cancel, hidden, and recorder cases. |
| `tests/measure.test.ts` | Add the `family` argument cases; keep `FONT_FAMILY` assertions. |
| `tests/layoutCss.test.ts`, `tests/sceneListCss.test.ts`, `tests/cssRules.ts` | No change expected; re-run because `app.css` loses the `.sb-scene*` and `.sb-stage` rules. |
| `tests/properties/arbitraries.ts` | Extend with the generators named above. |
| `tests/properties/p06` to `p08` (template precedence, data, determinism) | Unchanged; they guard the `findQuote` refactor. |

### What jsdom cannot verify

Real glyph shapes, font fallback, canvas anti-aliasing, grain and vignette appearance, `devicePixelRatio` sharpness, `requestAnimationFrame` pacing, painter timing (Requirement 19.1, 19.2), `MediaRecorder` output, forced layout (19.5), and the screen-reader experience. Automated proxies: the draw-call budget test, the "no per-frame React render" test, and the recordings. Painter timing has no automated assertion because it would be flaky across machines.

### Manual Chrome checklist (Requirement 21.8)

1. Load the sample transcript; step through every Scene_Variant (use the template chip to force templates on a few unrelated sentences) in 16:9, 9:16, 1:1, and 4:5.
2. Check timing feel at 1× and at 4× slowed (Chrome DevTools Animations or a temporary `D` multiplier): staggers read as one sequence, nothing moves while reading, the exit is quick.
3. Export MP4 (and WebM by disabling MP4 support) for each ratio; compare the preview and the file at 0 ms, mid-entrance, settle, and mid-exit for the same Scene.
4. Turn on reduced motion in the operating system: the preview only fades (200 ms), the video export is unchanged.
5. Overlay a TikTok or Reels screenshot on a 9:16 frame: text and decorations clear of the top 12% and bottom 20%.
6. Record a 30-second Performance trace of the preview and check the painter's self time (target 8 ms at 1920×1080 at the 95th percentile) and the dropped-frame share (at most 2% over 20 ms).
7. Read a Scene with VoiceOver or NVDA: the text alternative is read once; the position label is the only live announcement.
8. Check Chinese line breaks in long quotes and statements: no line starts with a closing bracket or punctuation, `，` or `。`.
9. Check the Fallback_View by running with `getContext` stubbed to null.
10. Watch the Count_Up of a value with a Prefix (for example `$25,000` in "Revenue reached $25,000.") in 16:9 and 9:16: with the right edge fixed, the `$` stays at its final position while digits appear from the right, so a gap shows early in the count. If the gap looks wrong, switch to a centred count-up (see "Count-up anchor" in Risks).

## Migration plan

1. **Core, no UI change.** Add `easing.ts` (move `cubicBezier`), `sceneTheme.ts` additions, `contrast.ts`, `grain.ts`, `lineBreak.ts`, `countUp.ts`, `sceneVariant.ts` / `direction.ts` / `speaker.ts` (and `findQuote`), with unit and property tests (P76 to P79, P84, P87, P88).
2. **Layout.** Rewrite `sceneLayout.ts` on the new modules and add `sceneMotion.ts` and `previewClock.ts` (P80 to P83, P85, P86, P89 to P91 for the pure parts). The old painter and `SceneView` are not yet connected to the new layout, so this step keeps them behind the old layout module under a temporary name (`sceneLayoutLegacy.ts`, deleted in step 4).
3. **Painter and export.** Add `scenePainter.ts`, extend `canvasTypes.ts`, switch `renderJob.ts` to the painter, update `renderJob.test.ts`, write `scenePainter.test.ts` and the draw-call snapshots, delete `paintFrame.ts` and `transition.ts`, p47 to p49.
4. **Player.** Add `stageDeps.ts`, `stageController.ts`, `StageCanvas.tsx`; rewrite `Player.tsx` and `SceneView.tsx` (Fallback_View); wire `stage` through `App` and `main.tsx`; remove the old CSS keyframes and block styles; delete `sceneLayoutLegacy.ts`; update the Player and App tests, add the parity test.
5. **Steering and docs.** Update `.kiro/steering/tech.md` (replace "Player transitions are plain CSS (`src/styles/app.css`); no animation library" with "Scene motion is a pure function in `src/core/` painted on canvas by `src/video/` for both the Player and the video; no animation library"; add `StageDeps` to the injected-dependency rules; next free property number P92), `structure.md` (new `src/core/` modules, `src/video/scenePainter.ts`, `stageController.ts`, `stageDeps.ts`, `StageCanvas.tsx`, the properties range P76 to P91, the spec directory), and `product.md` (item 5, the scene description, and the scope entry for this spec).

Each step keeps `pnpm test` and `pnpm build` green; the preview and the video change together at step 4 (steps 1 to 3 do not change the Player's look, and step 3 changes the video only through `renderJob`; to keep preview and export identical until step 4 the `renderJob` switch is merged together with step 4).

## Risks

- **Large change across core, video, and UI.** Mitigated by the stepwise migration, pure modules first, and a parity test that fails when preview and export diverge.
- **Snapshot volume.** About 150 draw-call recordings (full coverage at 16:9, the settle frame at the other ratios) change on every deliberate visual tweak. The reduced matrix keeps review cost down; layout correctness at the other ratios is covered by P89.
- **Count-up anchor (prefix gap).** With the right edge fixed (confirmed default), a Prefix such as `$` stays at its final position while the number grows from the right, so a gap shows early in the count. The `quartOut` ease reaches the final digit count within about a quarter of the count-up time. Manual checklist item 10 checks it. If it fails, switching to a centred count-up is a one-line change in the layout of the `value` element (the painter anchors the shown Number_Part at the centre of the final number cells instead of at `numberRight`, and moves the Prefix and Suffix with it); P85 then changes from "right edge fixed" to "centre fixed".
- **System fonts differ by machine.** Serif quotes use Songti SC on macOS and Noto Serif CJK elsewhere; widths differ, so line breaks differ between machines but never between the preview and the video on one machine. Measurement uses the real canvas context, so layouts follow the installed font.
- **Fonts loading after first paint.** The first preview frame may measure with a fallback face. The measurer cache is keyed by font string and text, so a later scene is measured correctly; an already laid out Scene is re-laid out on the next scene or ratio change only.
- **Grain and vignette cost.** One full-frame `fillRect` each; the draw-call budget test guards the count, and the Chrome trace guards the time. The fallback is to bake the grain and vignette into one cached offscreen canvas per size (a painter-internal change that keeps the recordings stable if the first draw call per layer is kept).
- **Speaker and direction heuristics.** Rule-based detection produces false negatives and rare false positives (a name before a verb that is not attribution). Failures degrade to the Plain_Variant or no arrow, never to a broken layout; the word tables are constants that are easy to extend.
- **BigInt and ES target.** `formatCountUp` needs ES2020 `BigInt`; `tsconfig` targets ES2022, so no change is needed.
- **Property-test runtime.** P80 and P89 run layout and painting 100 times; they use the deterministic `fallbackMeasure` and a recording context without gradients, so each run stays in the low milliseconds.
