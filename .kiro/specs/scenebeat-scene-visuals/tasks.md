# Implementation Plan: scenebeat-scene-visuals

## Overview

The plan rebuilds what the Player stage and the exported video show for each Scene, in TypeScript, following `design.md`. It starts with the pure modules in `src/core/` (easing, contrast, grain, the palette and type scale, variant detection, count-up, line breaking, the new layout, the motion plan, and the Preview_Clock) with their property tests P76 to P91. Then come the `FrameContext` and measurer extensions, the shared Scene_Painter, the switch of `renderJob` to the painter (removing `paintFrame.ts` and `transition.ts`), the stage dependencies and controller, and the canvas Player with its DOM Fallback_View and the `stage` wiring through `App` and `main.tsx`. The old scene CSS is cleaned up after the markup changes, then the draw-call snapshot and parity tests, the documentation, and the final checkpoint. No runtime dependency, animation library, or font file is added, and the storyboard JSON, subtitles, Saved_Work, and Display_Durations do not change. All commands use pnpm.

## Tasks

- [x] 1. Add the pure visual foundations in `src/core/`
  - [x] 1.1 Implement `src/core/easing.ts`
    - Move `cubicBezier` from `src/core/transition.ts` unchanged; export `EASE` (`expoOut` `cubic-bezier(0.23, 1, 0.32, 1)`, `quartOut` `(0.25, 1, 0.5, 1)`, `popOut` `(0.34, 1.56, 0.64, 1)`, `exitIn` `(0.4, 0, 1, 1)`) and `EaseName`
    - Change `src/core/transition.ts` to import and re-export `cubicBezier` from `easing.ts`, so `paintFrame.ts`, `renderJob.ts`, and p47 keep working until task 9.3 deletes it
    - _Requirements: 12.5, 12.6, 13.1, 21.1_

  - [x] 1.2 Implement `src/core/contrast.ts`
    - `relativeLuminance(hex)` and `contrastRatio(fg, bg, fgAlpha?)` with the WCAG 2.x formula, compositing `fg` at `fgAlpha` over `bg` first
    - _Requirements: 9.2, 9.3, 9.4, 21.1_

  - [x] 1.3 Implement `src/core/grain.ts`
    - `GRAIN_TILE = 128` and `grainTile(size, seed)`: RGBA data from `mulberry32(seed)`, white or black pixels with alpha at most 10 of 255; pure and deterministic
    - _Requirements: 7.3, 7.4, 7.5_

  - [x] 1.4 Extend `src/core/sceneTheme.ts` with the palette and type scale
    - Add `SERIF_FAMILY`, `FontFamilyId`, `fontString(sizePx, weight, family = 'sans')`, `TypeRole`, `TYPE_SCALE` (sizes per Aspect_Ratio, weights, line heights, Max_Lines, width factors, Floor_Sizes, family), `PALETTE` (per-template accent, glow at 18%, soft at 28%; shared ink `#f4f0e8`, muted `#a8a196`, rise `#5fd38d`, fall `#ff7b72`, track `#736b60`, base `#14110f` / `#090807`), and `contentZone(ratio)` with the design's Content_Zone table (the 6% Safe_Area, `9:16` inset 12% top and 20% bottom)
    - Keep `FONT_FAMILY`, `THEME_COLORS`, `THEME_CSS_VARS`, and the old exports (`TEMPLATE_BLOCKS`, `STAGE_GLOW`, `QUOTE_MARK*`, `TIMELINE_*`, `BLOCK_GAP_PX`) for the legacy layout until task 12.7
    - _Requirements: 7.2, 8.1, 8.2, 8.3, 8.4, 9.1, 9.4, 9.5, 10.2, 10.4, 11.6_

  - [x] 1.5 Add the scene-visuals generators to `tests/properties/arbitraries.ts`
    - Value families for big-number (currency, percent, multiplier by suffix and by following text, scaled-count, plain, Chinese numerals) with surrounding text; Up_Word, Down_Word, comparative-with-or-without-`than`, and filler token lists in English and Chinese; Speaker forms (accepted English and Chinese `S`, verbs, modifiers `M`, pronouns, quotes `Q`); timeline labels (years, `年` years, dates with and without Date_Parts, sequence markers, Leading_Labels); keyword-highlight scenes with keywords that do and do not occur; validator-accepted Scenes of every template including Manual_Templates on unrelated text; Number_Parts (digits, optional `,` or `，` separators, optional decimals, up to 15 integer digits)
    - Mixed CJK and Latin text including Line_Start_Prohibited and Line_End_Prohibited characters, Number_Unit_Groups, `……` and `——`; monotone measure functions (per-code-point widths that scale with font size); Display_Durations in [2000, 8000]; Aspect_Ratios; Motion_Modes; elapsed times in [0, D]; playback event sequences (play, pause, scene change, retime, ratio change) at increasing times
    - Only this task edits `arbitraries.ts`; every property test below reuses these generators
    - _Requirements: 21.2_

  - [x]* 1.6 Write unit tests in `tests/easing.test.ts`
    - Curve endpoints `e(0) = 0` and `e(1) = 1`; `e(p) ≥ p` on a 0.01 grid for `expoOut`, `quartOut`, and `popOut`; the `popOut` peak, applied as `0.9 + 0.1 × e`, is at most 1.06
    - _Requirements: 12.5, 12.6_

  - [x]* 1.7 Write unit tests in `tests/grain.test.ts`
    - The same seed gives identical data; a different seed gives different data; length is `size × size × 4`; every alpha is at most 10
    - _Requirements: 7.3, 7.4_

  - [x]* 1.8 Write unit tests in `tests/sceneTheme.test.ts`
    - For each template, compute the Stage_Light (base top plus glow) and check Ink, Muted, Accent, Rise, and Fall at 4.5:1 or more; Ink on the Soft sweep composited over the Stage_Light at 4.5:1 or more; Accent, Rise, Fall, and Track at 3:1 or more on `#14110f`
    - Each accent equals the matching `--sb-c-*` value in `src/styles/app.css`; the sans stack equals `--sb-font`; the serif stack matches criterion 8.4; `contentZone` matches the design table; `TYPE_SCALE` sizes, weights, line heights, floors, and Max_Lines match criteria 8.1 to 8.3 and 11.6
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 9.1, 9.2, 9.3, 9.4, 9.5, 10.2, 11.6, 20.4_

- [x] 2. Implement variant detection
  - [x] 2.1 Export `findQuote` from `src/core/assignTemplate.ts`
    - `findQuote(sentence): { start, end, open, close, inner } | null` for the first recognized quotation; `matchQuote` becomes `findQuote(...)?.inner ?? null`; Template_Assigner behaviour unchanged (p06 to p08 keep passing)
    - _Requirements: 3.2_

  - [x] 2.2 Implement `src/core/direction.ts`
    - `detectDirection(text)` with the Chinese substring tables and English whole-word tables of criteria 2.2 and 2.3, the `than` look-ahead for `more`, `higher`, `fewer`, `less`, `lower` (criterion 2.4), and the result rule of criteria 2.5 and 2.6; English words matched with `/[A-Za-z]+/g` on the lowercased text
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x] 2.3 Implement `src/core/speaker.ts`
    - `findSpeaker(text, quotation)` for the English before and after forms (criteria 3.3, 3.4) with the `<S>` rules of criterion 3.5, and the Chinese before form with `<M>` (criterion 3.6) and the `<S>` rules of criterion 3.7; pronouns give `null`; the result is always a substring of the text outside the quotation
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [x] 2.4 Implement `src/core/sceneVariant.ts`
    - Export the `SceneVariantInfo` union, `Direction`, `QuoteStyle`, `ValueParts`, `parseValueParts(value)`, and `detectVariant(scene)` with the signatures of the design
    - big-number: Value_Parts, the variant order currency, percent, multiplier, scaled-count, plain on the trimmed Suffix (criteria 1.1 to 1.6), `suffixText` `×` for a text-detected multiplier, and `detectDirection`
    - quote: `short` or `long` by Reading_Units of the `quote` data (12 or fewer is short), Quote_Style from `findQuote` (`curly` without a quotation), Speaker from `findSpeaker`, Quote_Context (text without the quotation and the attribution, trimmed of whitespace and punctuation)
    - timeline: `year`, `date` (with Date_Parts by criterion 4.6), `sequence` (Step_Position by criterion 4.4), or `plain`
    - keyword-highlight: `question` or `statement` (criterion 5.1), keywords that occur in the text sorted by first occurrence, ties longest first
    - Pure and total: read `scene.data` with string guards and return the Plain_Variant for any shape it cannot use; no change to `serialize.ts`, `savedWork.ts`, `subtitles.ts`, or `duration.ts`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 3.1, 3.2, 3.10, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 21.1_

  - [x]* 2.5 Write unit tests in `tests/sceneVariant.test.ts`
    - The example table of criterion 21.3: `增长了 35%` (`percent`, `up`), `$3.5 million` (`currency`), `快了 10 倍` (`multiplier`), `用户少了 2 万` (`scaled-count`, `down`), `Lisa Su said, "We ship."` (Speaker `Lisa Su`), `主持人笑着说：「慢慢来。」` (Speaker `主持人`), `He said, "OK."` (no Speaker), `2025年3月5日` (`date` with Year_Part `2025年` and Day_Part `3月5日`), `首先` (`sequence`, Step_Position 1), and a forced Manual_Template on unrelated text (Plain_Variant)
    - Every other variant of every template in English and Chinese; `5x faster` and `3 times` as multiplier; `more than 300 people` gives Direction `none`; a value without digits gives `plain`; Quote_Context empty when the quote is the whole text; `What now?` gives `question`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.6, 3.10, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.5, 21.3_

  - [x]* 2.6 Write property test for variant totality in `tests/properties/p76-variant-total.property.test.ts`
    - **Property 76: Variant detection is total, safe, and grounded in the text**
    - **Validates: Requirements 1.1, 1.6, 4.1, 4.5, 6.1, 6.2, 6.3**

  - [x]* 2.7 Write property test for big-number precedence in `tests/properties/p77-big-number-variant.property.test.ts`
    - **Property 77: Big-number variant precedence**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6**

  - [x]* 2.8 Write property test for the direction model in `tests/properties/p78-direction.property.test.ts`
    - **Property 78: Direction follows the word model**
    - **Validates: Requirements 2.2, 2.3, 2.4, 2.5, 2.6**

  - [x]* 2.9 Write property test for speakers in `tests/properties/p79-speaker.property.test.ts`
    - **Property 79: Speaker round trip**
    - **Validates: Requirements 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**

- [x] 3. Implement count-up formatting and line breaking
  - [x] 3.1 Implement `src/core/countUp.ts`
    - `formatCountUp(numberPart, progress)` with `BigInt` arithmetic as in the design (same decimals, same separator character grouped every three integer digits only when the source has separators, exact at 1, monotonic, no locale API); `countUpEligible(parts)` for criterion 14.1 (non-empty, at most 15 integer digits, no leading zero before another digit)
    - _Requirements: 14.1, 14.3, 14.4, 14.5, 21.1_

  - [x] 3.2 Implement `src/core/lineBreak.ts`
    - `LINE_START_PROHIBITED`, `LINE_END_PROHIBITED`, `toAtoms(text)`, and `breakLines(text, font, measure, { maxWidth, maxLines?, balanced? })` with the design's four steps: atoms (Han, kana, full-width code points; Latin runs with in-word punctuation; Number_Unit_Groups; `……` and `——` pairs; trailing whitespace attached), glue, greedy fill on `measure(line.trimEnd())` with code-point split only for an atom wider than the line, and Balanced_Wrap by binary search on the integer width
    - Import `FontSpec` and `MeasureText` as types from `./sceneLayout`; the measure function stays a parameter
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.9, 11.10, 21.1_

  - [x]* 3.3 Write unit tests in `tests/countUp.test.ts`
    - `1,234,567` at 0, 0.5, and 1; `3.5` keeps one decimal; `12，000` keeps the full-width separator; `007` and 16-digit values are not eligible; progress 1 returns the input string
    - _Requirements: 14.1, 14.3, 14.4_

  - [x]* 3.4 Write unit tests in `tests/lineBreak.test.ts`
    - Kinsoku examples (`，` `。` `」` never start a line, `「` `（` never end one), `$3.5`, `35%`, `10倍`, and `2万` kept on one line, `……` and `——` kept together, English words kept whole, an over-wide word split by code points, empty text gives `[]`, balanced wrap of a two-line Chinese statement
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x]* 3.5 Write property test for the count-up in `tests/properties/p84-count-up.property.test.ts`
    - **Property 84: Count-up ends exactly and never goes back**
    - **Validates: Requirements 14.3, 14.4, 14.5**

  - [x]* 3.6 Write property test for line breaking in `tests/properties/p87-line-breaking.property.test.ts`
    - **Property 87: Line-breaking rules**
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.9**

  - [x]* 3.7 Write property test for balanced wrap in `tests/properties/p88-balanced-wrap.property.test.ts`
    - **Property 88: Balanced wrap is minimal**
    - **Validates: Requirements 11.5**

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 22.3_

- [x] 5. Rewrite the scene layout
  - [x] 5.1 Move the current layout to `src/core/sceneLayoutLegacy.ts`
    - Move the content of `src/core/sceneLayout.ts` to `src/core/sceneLayoutLegacy.ts` unchanged; leave in `sceneLayout.ts` only the shared types `FontSpec` (with the new optional `family?: FontFamilyId`) and `MeasureText`, which the legacy module imports and re-exports
    - Point every module and test that uses the old layout (`layoutScene`, `wrapText`, `LayoutBlock`, `SceneLayout`, and the other block types) at `sceneLayoutLegacy`: `src/components/Player.tsx`, `src/components/SceneView.tsx`, `src/video/renderJob.ts`, `src/video/paintFrame.ts`, `tests/Player.test.tsx`, `tests/paintFrame.test.ts`, `tests/renderJob.test.ts` if it imports them, `tests/properties/p48-layout-fits.property.test.ts`, `tests/properties/p49-layout-scale.property.test.ts`; rename `tests/sceneLayout.test.ts` to `tests/sceneLayoutLegacy.test.ts` with its import changed; confirm with a search for `core/sceneLayout'` that type-only users (`measure.ts`, `ExportPanel.tsx`, `lineBreak.ts`) still compile
    - This keeps the Player and the video on the old look until tasks 9 and 12 switch them
    - _Requirements: 11.10, 21.7_

  - [x] 5.2 Implement the new `layoutScene` in `src/core/sceneLayout.ts`
    - `layoutScene(scene, variant, ratio, measure): SceneLayout` with `zone`, `scale`, `truncated`, `stack`, and the `LayoutElement` union of the design (`text`, `value`, `bar`, `arrow`, `rule`, `track`, `nodes`, `marker`, `emphasis`), each with a unique stable `id` and, for text, a precomputed `fontCss`
    - Element lists and geometry per template from the design's tables: big-number arrow, value line (Prefix and Suffix at 55% on the shared baseline, tabular digit cells of the widest-digit width, `numberRight`), percent bar, comparison bars, or accent bar, and the `context` with the value's first occurrence in accent; quote mark, Quote_Rule for `long`, serif quote lines (centred for `short`, left-aligned column for `long`), `attribution` (`— ` or `—— ` prefix), and `context` only when Quote_Context has two or more letters or Han characters; Timeline_Track (70% of the zone width), ticks or three nodes, Marker, `kicker`, label, `context`; question mark, statement lines with keyword segments, and emphasis rects (sweep for the Primary_Keyword, underline for Secondary_Keywords)
    - Scale search 1.0 to 0.4 with Floor_Sizes, Max_Lines, and `breakLines(..., { balanced: true })` at `zone.width × widthFactor`; truncation at 0.4 by criterion 11.8; block gaps `max(24, 0.45 × larger size)`; vertical centring with the 3% optical shift clamped to the zone; decorations included in the stack height and kept in the Content_Zone
    - Pure; computed once per Scene, Aspect_Ratio, and measure function by its callers
    - _Requirements: 1.7, 1.8, 1.9, 1.10, 1.11, 2.7, 2.8, 3.9, 3.10, 3.11, 3.12, 3.13, 4.7, 4.8, 4.9, 4.10, 4.11, 5.2, 5.3, 5.4, 5.6, 5.7, 8.1, 8.2, 8.3, 8.5, 8.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 11.6, 11.7, 11.8, 11.9, 11.10, 19.4, 21.1_

  - [x] 5.3 Write `tests/sceneLayout.test.ts` for the new layout
    - Not optional: it replaces the old `sceneLayout.test.ts` cases moved to the legacy file in task 5.1, which task 12.7 deletes
    - With `fallbackMeasure`: Content_Zone per ratio including `9:16`; element order per template and variant; percent bar fill, comparison bar widths (`1 / N`, minimum 4%), accent bar for other values; arrow present only for `up` and `down`; quote `short` centred with a 2.4× mark, `long` left-aligned with a rule; attribution text with `— ` and `—— `; no context block when the quote is the whole text; timeline track width and node kinds for each Step_Position; Date_Parts as kicker and hero; keyword emphasis kinds; centring and the optical shift; a long Chinese statement that truncates with `…` and sets `truncated`; the hero-to-context ratio of at least 2.5
    - _Requirements: 1.7, 1.8, 1.9, 1.10, 1.11, 2.7, 2.8, 3.9, 3.10, 3.11, 3.12, 4.7, 4.8, 4.9, 4.10, 5.3, 5.4, 5.6, 8.6, 10.1, 10.2, 10.3, 10.5, 11.8, 21.7_

  - [x]* 5.4 Write property test for the count-up layout in `tests/properties/p85-count-up-layout.property.test.ts`
    - **Property 85: Stable value layout during count-up**
    - **Validates: Requirements 14.6, 8.5**

  - [x]* 5.5 Write property test for the zone fit in `tests/properties/p89-layout-fits-zone.property.test.ts`
    - **Property 89: Layout fits the Content_Zone**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 11.6, 11.7, 11.8**

- [x] 6. Implement the motion plan and the preview clock
  - [x] 6.1 Implement `src/core/sceneMotion.ts`
    - `MotionMode`, `PlanEntry`, `MotionPlan`, `staggerStarts(n, settleMs)`, `buildMotionPlan(layout, variant, sceneIndex, durationMs, isLast)`, `ElementState`, `FrameState`, and `evaluateFrame(plan, layout, tMs, mode, out?)` as in the design
    - Settle_Time `min(1400, 0.4 D)`, Exit_Start `D − 240` except for the last Scene; per-template entrance order, kinds, nominal durations, and eases from the design's tables; durations clamped to 300 to `min(600, S − start)`; keyword reveals from `r₀ = max(250, 0.30 S)` with 140 to 300 ms spacing and 300 ms (240 ms when needed) durations; count-up with the value entrance for `min(1000, 0.3 D)` ms with `quartOut`, skipped when not eligible or `layout.truncated`; percent bar fill tied to the count-up progress
    - Glow intensity `expoOut(t / 600)` and drift `±0.03 W` over D by index parity; Marker halo breathing (2400 ms period, amplitude 0.12) in the Hold_Phase only; exit fade with `exitIn` and up to 12 px rise; reduced mode as one layer `min(1, t / 200)` with no transforms, full glow, and no exit
    - Pure and deterministic; `out` reuses one `FrameState`
    - _Requirements: 5.7, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 14.1, 14.2, 14.7, 15.1, 15.2, 15.3, 15.4, 16.1, 16.2, 16.3, 21.1_

  - [x] 6.2 Implement `src/core/previewClock.ts`
    - `ClockMode`, `ClockState`, `ClockInput`, `nextClock(prev, input, nowMs)`, `elapsedAt(clock, nowMs)`, and `needsFrames(clock, nowMs)` with the design's event table (playing anchors on `D − remainingMs`; a paused scene change replays to the Settle_Time; a pause freezes at `min(elapsed, exitStart ?? D)`; no change keeps the state)
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 21.1_

  - [x]* 6.3 Write unit tests in `tests/sceneMotion.test.ts`
    - `staggerStarts` for `D` 2000, 3500, and 8000; the entrance order of each template and variant; keyword reveal starts 420, 720, 1020 ms for three keywords at `S = 1400`; count-up skipped for a 16-digit value and for a truncated layout; the last Scene has no exit; reduced mode at 0, 100, and 200 ms
    - _Requirements: 12.3, 12.8, 13.2, 13.3, 13.4, 13.5, 13.6, 14.1, 16.1_

  - [x]* 6.4 Write unit tests in `tests/previewClock.test.ts`
    - Each row of the design's event table; pause during the Exit_Phase freezes at the Exit_Start; the end of the last Scene stays at `D`; `needsFrames` false when frozen and after the Settle_Time in `replay`
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_

  - [x]* 6.5 Write property test for the timing budget in `tests/properties/p81-motion-timing.property.test.ts`
    - **Property 81: Motion timing budget**
    - **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 13.1, 13.7, 14.1, 14.2, 15.1, 15.2, 15.3**

  - [x]* 6.6 Write property test for scene boundaries in `tests/properties/p82-scene-boundaries.property.test.ts`
    - **Property 82: Seamless scene boundaries**
    - **Validates: Requirements 12.9**

  - [x]* 6.7 Write property test for reduced motion in `tests/properties/p83-reduced-motion.property.test.ts`
    - **Property 83: Reduced motion has no transform**
    - **Validates: Requirements 16.1, 16.2, 16.3**

  - [x]* 6.8 Write property test for the keyword reveal in `tests/properties/p86-keyword-reveal.property.test.ts`
    - **Property 86: Keyword reveal order and timing**
    - **Validates: Requirements 5.5, 13.5, 13.6**

  - [x]* 6.9 Write property test for flashing in `tests/properties/p90-no-flashing.property.test.ts`
    - **Property 90: No flashing**
    - **Validates: Requirements 15.4**

  - [x]* 6.10 Write property test for the preview clock in `tests/properties/p91-preview-clock.property.test.ts`
    - **Property 91: Preview clock**
    - **Validates: Requirements 18.1, 18.2, 18.3, 18.4, 18.6**

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 22.3_

- [x] 8. Build the shared Scene_Painter in `src/video/`
  - [x] 8.1 Extend `src/video/canvasTypes.ts`
    - Add `strokeStyle`, `lineWidth`, `lineCap`, `stroke()`, `createPattern(image, repetition)`, and `fillStyle: string | CanvasGradient | CanvasPattern` to `FrameContext`; no `roundRect` or `ellipse`
    - _Requirements: 7.5, 17.6_

  - [x] 8.2 Extend `src/video/measure.ts` with the font family and update `tests/measure.test.ts`
    - `createCanvasMeasure` passes `font.family` to `fontString`; `fallbackMeasure` ignores it
    - In the same task (not optional), add the `family` cases to `tests/measure.test.ts` (serif and sans font strings, fallback widths unchanged) and keep the `FONT_FAMILY` assertions
    - _Requirements: 8.4, 11.10, 21.7_

  - [x] 8.3 Implement `src/video/scenePainter.ts`
    - `PaintSource`, `PainterDeps { createTile }`, `ScenePainter`, and `createScenePainter(deps)` as in the design; `paint(ctx, src, tMs, mode, scale)` starts with `setTransform(scale, 0, 0, scale, 0, 0)` and draws in logical frame px
    - Draw order: base gradient, Template_Glow (unit-circle gradient under `translate` and `scale`, intensity and drift from `evaluateFrame`), grain pattern from the cached tile (`createPattern` per frame), vignette, then the elements in layout order with `save`/`translate`/`scale`/`globalAlpha`/`restore` only for non-identity states
    - Per-type drawing from the design: text segments with `ctx.font` set only on change and secondary keywords redrawn in accent at the emphasis progress; value line with the count-up string drawn one cell per character right-aligned to `numberRight`; bars, arrow path, rule, track and ticks, nodes, marker and halo, sweep (Soft colour, Ink text) and underline; question mark at 30% alpha
    - At most 4 gradients and 1 pattern per frame; the painter keeps only the scratch `FrameState` and the grain surface; no clock, no DOM reads
    - _Requirements: 1.8, 1.9, 1.10, 2.7, 2.8, 3.11, 3.12, 4.9, 4.10, 5.3, 5.4, 5.6, 5.7, 7.1, 7.2, 7.3, 7.4, 7.5, 9.3, 9.4, 14.6, 17.1, 17.4, 17.7, 19.4_

  - [x]* 8.4 Write unit tests in `tests/scenePainter.test.ts`
    - A recording `FrameContext` that serializes each call with rounded numbers and `fillStyle`, `globalAlpha`, and `font` at call time; check the layer order (base gradient, glow, grain, vignette, elements), the first call is `setTransform` with the given scale, the draw-call budget (at most 4 gradient creations, 1 `createPattern`, 250 calls, `ctx.font` assigned at most once per distinct font), the arrow path for `up` and `down`, a count-up frame drawing the same Prefix and Suffix positions, and no Exit_Phase for the last Scene
    - _Requirements: 2.7, 2.8, 7.1, 7.3, 14.6, 19.4_

  - [x]* 8.5 Write property test for frame determinism in `tests/properties/p80-frame-determinism.property.test.ts`
    - **Property 80: Frames are deterministic and identical for preview and export**
    - **Validates: Requirements 12.1, 17.4**

- [x] 9. Switch the video export to the new painter
  - [x] 9.1 Change `src/video/renderJob.ts`
    - Build `sources: PaintSource[]` with `detectVariant`, the new `layoutScene`, and `buildMotionPlan(..., isLast = sceneIndex === scenes.length − 1)`, once per scene; `paint(k)` calls `painter.paint(ctx, sources[frame.sceneIndex], frame.elapsedMs, 'full', 1)` with one painter per job
    - `collectFonts` returns `{ sizePx, weight, family }` triples; `createBrowserRenderDeps().fontsReady` loads both stacks with the existing timeout; `RenderDeps` gains `createTile` (default: a canvas plus `putImageData`)
    - Never read the reduced-motion preference; stop importing `paintFrame`, `transition`, and `sceneLayoutLegacy`
    - _Requirements: 8.7, 12.2, 12.8, 16.4, 17.1, 19.3, 19.4_

  - [x] 9.2 Update `tests/renderJob.test.ts`
    - Not optional: the fake `RenderDeps` gains `createTile`; frame grouping still keys on the leading `setTransform`; expect font loads for both families when the storyboard has a quote; expect the last scene's final frames without an exit; keep the cancel, hidden, recorder, and progress cases
    - _Requirements: 8.7, 12.8, 16.4, 21.7_

  - [x] 9.3 Delete `src/video/paintFrame.ts`, `src/core/transition.ts`, `tests/paintFrame.test.ts`, and `tests/properties/p47-enter-transition.property.test.ts`
    - Not optional: confirm with a search that nothing imports `paintFrame` or `core/transition`; their criteria are now covered by `tests/scenePainter.test.ts`, P81, and P82
    - _Requirements: 21.7, 22.1_

- [x] 10. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 22.3_

- [x] 11. Add the stage dependencies and the preview controller
  - [x] 11.1 Implement `src/video/stageDeps.ts`
    - `StageDeps` (`supports2d`, `getContext`, `clock`, `devicePixelRatio`, `reducedMotion { matches, subscribe }`, `createTile`), `defaultStageDeps()` (no 2D context, `setTimeout` clock, dpr 1, never reduced), and `createBrowserStageDeps()` (detached-canvas probe memoized, `requestAnimationFrame` clock, `window.devicePixelRatio`, `matchMedia('(prefers-reduced-motion: reduce)')`, canvas tile factory); only `src/main.tsx` imports the browser factory
    - _Requirements: 16.5, 17.6, 17.7_

  - [x] 11.2 Implement `src/video/stageController.ts`
    - `createStageController(deps)` with `setCanvas`, `setSource(src, sceneId)`, `setPlayback`, `setMotionMode`, `setSize`, and `dispose`; owns the `ClockState`; `schedule()` requests at most one pending frame; the frame callback paints at `elapsedAt` and requests the next frame only while `needsFrames`
    - `setSize` sets the backing store to `round(css × min(dpr, 2))`, ignores sizes below 1 px, and repaints synchronously at the current elapsed time without touching the clock; the paint scale is `canvas.width / layout.width`
    - No React state and no DOM layout reads in the loop
    - _Requirements: 16.5, 17.1, 17.2, 17.3, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 19.2, 19.5_

  - [x]* 11.3 Write unit tests in `tests/stageController.test.ts`
    - With a recording context and a manual clock: backing store `css × dpr` capped at 2; a resize repaints immediately; play requests frames until `D`; a pause freezes and stops requesting; a pause in the Exit_Phase shows the Exit_Start frame; a paused scene change replays to the Settle_Time and then stops; a ratio change (new source, same `sceneId`) keeps the elapsed time; a reduced-motion change takes effect on the next frame; `dispose` cancels the pending frame
    - _Requirements: 16.5, 17.2, 17.3, 18.2, 18.3, 18.4, 18.5, 18.6_

- [x] 12. Paint the Player on canvas and wire the app
  - [x] 12.1 Implement `src/components/StageCanvas.tsx`
    - Props `source`, `sceneId`, `playback`, `reducedMotion`, `size`, `deps`, `scene`, `layout`; renders `<canvas aria-hidden="true" className="sb-stage-canvas">` and the Scene_Text_Alternative `<p className="sb-visually-hidden" data-testid="scene-text-alt">{TEMPLATE_LABELS[template]}: {scene.text}</p>` outside any live region
    - Creates the controller in `useEffect`, forwards each prop in a `useLayoutEffect` keyed on it, disposes on unmount; when `deps.supports2d()` is false, or `getContext` returns null after mount (one state update), renders `SceneView` instead and no text alternative
    - _Requirements: 17.1, 17.5, 17.6, 18.7, 20.1, 20.2, 20.3_

  - [x] 12.2 Rewrite `src/components/SceneView.tsx` as the Fallback_View
    - Takes `{ scene, layout }` from the new `layoutScene`; renders the text elements of the Settled_Frame at their layout positions and sizes inside the existing `.sb-stage` wrapper (scaled from frame px to the Stage_Frame), with template colours and the base gradient `linear-gradient(#14110f, #090807)`; keeps the class names `sb-big-number__value`, `sb-quote__text` (a `blockquote`), `sb-timeline__label`, `sb-keyword-highlight__text`, `sb-scene__caption`; the only motion is `sb-scene-fade` (200 ms) keyed on scene change; stops importing `sceneLayoutLegacy`, `BLOCK_GAP_PX`, and `QUOTE_MARK`
    - _Requirements: 17.5, 20.3_

  - [x] 12.3 Rewrite the stage of `src/components/Player.tsx`
    - `useMemo` for `detectVariant(scene)`, `layoutScene(scene, variant, ratio, measure)`, and `buildMotionPlan(layout, variant, scene.index, scene.durationMs, scene.index === total − 1)`, so a text or Manual_Template edit shows the new variant; `sceneId` from index, text, template, duration, and the storyboard revision; wrap layout and plan creation in `try/catch` and fall back to the Fallback_View
    - Render `StageCanvas` in the Stage_Frame sized by the existing `fitStage`/`useElementSize`; drop the DOM stage scaling (`stageStyle`, the stage `useElementWidth`) and the `sb-scene--motion` classes; rebuild `usePrefersReducedMotion` on the injected `reducedMotion` (the `reducedMotion` prop still wins); new optional prop `stage?: StageDeps`
    - Keep the screen element, template badge, progress list, controls, disabled prop, empty state, and the `aria-live="polite"` position label unchanged; stop importing `sceneLayoutLegacy`
    - _Requirements: 6.6, 16.5, 17.1, 17.2, 17.5, 19.4, 20.2, 22.1_

  - [x] 12.4 Wire `stage` through `src/components/App.tsx` and `src/main.tsx`
    - `App` gets the optional prop `stage?: StageDeps` (default `defaultStageDeps()`) and passes it to `Player`; `main.tsx` passes `createBrowserStageDeps()`; no test imports the browser factory
    - _Requirements: 17.6, 17.7_

  - [x] 12.5 Update `tests/Player.test.tsx`
    - Not optional: replace "Player transitions (Req 5.10, 5.11)", "Player aspect ratio stage (Req 8.5)", "Player layout matches layoutScene (Req 8.6)", and the keyframe test with Fallback_View and fake-context cases (no `sb-scene--motion` class; the Fallback_View fades only; the stage follows the ratio; the Player and `renderJob` use the same measurer); adapt "Player template layouts (Req 5.1)" to the Fallback_View text (jsdom has no 2D context); keep the controls, empty state, stage fit, and disabled sections
    - _Requirements: 16.1, 17.5, 21.6, 21.7, 22.1_

  - [x] 12.6 Update the stage selector in `tests/App.test.tsx`
    - Not optional: line 176 queries `.sb-scene blockquote.sb-quote__text` (the Fallback_View) instead of `.sb-stage blockquote.sb-quote__text`; change nothing else
    - _Requirements: 21.7_

  - [x] 12.7 Delete the legacy layout and its tests
    - Not optional: delete `src/core/sceneLayoutLegacy.ts`, `tests/sceneLayoutLegacy.test.ts`, `tests/properties/p48-layout-fits.property.test.ts`, and `tests/properties/p49-layout-scale.property.test.ts` (replaced by `tests/sceneLayout.test.ts`, P87, and P89); remove `TEMPLATE_BLOCKS`, `STAGE_GLOW`, `QUOTE_MARK*`, `TIMELINE_*`, and `BLOCK_GAP_PX` from `src/core/sceneTheme.ts`; confirm with a search that nothing imports them
    - _Requirements: 21.7, 22.1_

  - [x]* 12.8 Write component tests in `tests/StageCanvas.test.tsx`
    - With no 2D context (jsdom default): the Fallback_View text is visible, no canvas and no text alternative, the Player controls work
    - With fake `StageDeps` (recording context, manual clock, fake `reducedMotion`): the canvas is `aria-hidden`; the text alternative holds the Template_Name and the full text (also when the layout truncates) and is not inside an `aria-live` region; a pause stops frame requests; a paused Next replays the entrance once and stops; the React render count does not grow while frames run; a reduced-motion change repaints in `reduced` mode; a size change resizes the backing store
    - _Requirements: 16.5, 17.2, 17.3, 17.5, 18.2, 18.3, 18.6, 18.7, 20.1, 20.2, 20.3, 21.6_

- [x] 13. Clean up the scene CSS
  - [x] 13.1 Update `src/styles/app.css`
    - Remove `@keyframes sb-scene-enter`, `--sb-enter-offset`, `.sb-scene--motion`, `.sb-scene--reduced-motion`, the per-block decorations (`.sb-quote__mark`, `.sb-timeline__track` and `::before`, `.sb-timeline__dot`, `.sb-keyword` backgrounds) and the `.sb-scene__block` rules the new Fallback_View no longer renders
    - Keep `@keyframes sb-scene-fade` (also used by the PWA surfaces), `.sb-stage` for the Fallback_View wrapper, `.sb-scene` with the base gradient and the fade, the text classes the Fallback_View uses, `.sb-visually-hidden`, and `--sb-c-*`; add `.sb-stage-canvas { display: block; width: 100%; height: 100%; }`
    - Change no layout, list, or panel rule
    - _Requirements: 9.5, 17.5, 22.1, 22.4_

  - [x]* 13.2 Write CSS tests in `tests/sceneVisualsCss.test.ts`
    - Using `tests/cssRules.ts`: no `sb-scene-enter` keyframes and no `.sb-scene--motion` rule; `sb-scene-fade` still defined; `.sb-stage-canvas` fills its frame; the four `--sb-c-*` values equal `PALETTE` accents
    - _Requirements: 9.5, 17.5_

- [x] 14. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`; also run `tests/layoutCss.test.ts` and `tests/sceneListCss.test.ts` to confirm the CSS cleanup changed no layout rule. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 22.3_

- [x] 15. Add the draw-call snapshot and parity tests
  - [x]* 15.1 Add the snapshot matrix to `tests/scenePainter.test.ts`
    - From a table of 17 Scenes (big-number ×5 plus `up` and `down` arrows, quote short and long with and without a Speaker, timeline year, date, sequence, plain, keyword statement and question): at 16:9 in `full` mode at 0 ms, `settle / 2`, `settle`, and `D − 120`, and in `reduced` mode at 100 ms and `D − 120`; at 9:16, 1:1, and 4:5 in `full` mode at `settle` only; about 153 recordings, one snapshot file per ratio, with `fallbackMeasure` and the recording context of task 8.4
    - _Requirements: 21.4_

  - [x]* 15.2 Write the parity test in `tests/parity.test.tsx`
    - Drive a `StageCanvas` (fake `StageDeps`, recording context, manual clock) and `renderVideo` (fake canvas and recorder) with the same Storyboard and ratio; for equal `(scene, elapsedMs)` pairs, the recordings are equal after dropping the first `setTransform`; the export side uses `isLast` and `full` mode even when the fake `reducedMotion` reports true
    - _Requirements: 8.6, 16.4, 17.1, 17.4, 21.5_

- [x] 16. Update the documentation and the manual checklist
  - [x] 16.1 Update `.kiro/steering/tech.md`
    - Replace "Player transitions are plain CSS (`src/styles/app.css`); no animation library" with "Scene motion is a pure function in `src/core/` painted on canvas by `src/video/` for both the Player and the video; no animation library"; add `sceneVariant`, `direction`, `speaker`, `countUp`, `lineBreak`, `sceneMotion`, `previewClock`, `easing`, `grain`, `contrast` to the pure core list; add `StageDeps` (`App`'s optional `stage` prop, `defaultStageDeps()`, `createBrowserStageDeps()` imported only by `main.tsx`) to the injected-dependency rules and the testing notes; P76 to P91 as `scenebeat-scene-visuals` and next free number P92; keep the front matter
    - _Requirements: 17.6, 17.7, 22.2_

  - [x] 16.2 Update `.kiro/steering/structure.md`
    - Add the spec folder `scenebeat-scene-visuals/` (Properties 76 to 91), the new `src/core/` modules, the rewritten `sceneLayout.ts` and `sceneTheme.ts` lines, `src/video/scenePainter.ts`, `stageController.ts`, `stageDeps.ts` (and remove `paintFrame.ts` and `transition.ts`), `StageCanvas` in `src/components/` and `SceneView` as the Fallback_View, the new tests, the new generators, `p01 to p91`, and the next free property number P92 (also in "Where new code goes", where the Player preview now follows the painter); keep the front matter
    - _Requirements: 22.2_

  - [x] 16.3 Update `.kiro/steering/product.md`
    - Item 5 (Player): the stage is painted with the same renderer as the video, with staggered per-template motion and a reduced-motion fade; describe the Scene_Variants of each template (item 2 or a new line); add `.kiro/specs/scenebeat-scene-visuals/` to the specs in scope and the exclusions of criterion 22.4; keep the front matter
    - _Requirements: 22.2, 22.4_

  - [x] 16.4 Update `README.md`
    - A short note on the scene visuals (variants per template, one renderer for preview and video) and the manual Chrome checklist from the design (items 1 to 10, including the 9:16 overlay check, the 30-second performance trace with the 8 ms painter target and at most 2% frames over 20 ms, the export frame-skip check, reduced motion, the screen reader, Chinese line breaks, the Fallback_View, and the `$25,000` count-up prefix gap); keep the content `tests/repo.test.ts` checks
    - _Requirements: 19.1, 19.2, 19.3, 19.5, 21.8_

- [x] 17. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed; confirm `dependencies` in `package.json` still holds only `react` and `react-dom` and no font or image file was added. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 6.4, 6.5, 22.3, 22.4_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. Tasks 5.1, 5.3, 8.2, 9.2, 9.3, 12.5, 12.6, and 12.7 move, replace, or delete existing tests and are not optional: without them the suite fails at the next checkpoint.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-scene-visuals, Property N: <title>` and `// **Validates: Requirements X.Y**`.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.5, so the property test tasks never edit the same file.
- Between tasks 9 and 12 the exported video already uses the new painter while the Player preview still shows the legacy DOM stage. The parity of preview and video holds again after task 12; no release tag should be cut in between.
- Files edited by more than one task, each pair in different waves: `src/core/sceneLayout.ts` (5.1, 5.2), `src/core/sceneTheme.ts` (1.4, 12.7), `src/components/Player.tsx` (5.1, 12.3), `src/components/SceneView.tsx` (5.1, 12.2), `src/video/renderJob.ts` (5.1, 9.1), `src/video/paintFrame.ts` and `tests/paintFrame.test.ts` (5.1, 9.3), `tests/Player.test.tsx` (5.1, 12.5), `tests/renderJob.test.ts` (5.1, 9.2), p48 and p49 (5.1, 12.7), `tests/scenePainter.test.ts` (8.4, 15.1), `src/core/transition.ts` (1.1, 9.3).
- Real glyphs, canvas pixels, frame pacing, painter timing, and the screen-reader experience cannot be verified in jsdom; they are covered by the draw-call recordings, the controller and component tests, and the manual Chrome checklist in the README (task 16.4).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { "id": 1, "tasks": ["1.6", "1.7", "1.8", "2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3"] },
    { "id": 3, "tasks": ["2.4"] },
    { "id": 4, "tasks": ["2.5", "2.6", "2.7", "2.8", "2.9", "3.1", "3.2"] },
    { "id": 5, "tasks": ["3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 6, "tasks": ["4"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["5.3", "5.4", "5.5", "6.1", "6.2"] },
    { "id": 10, "tasks": ["6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "6.9", "6.10"] },
    { "id": 11, "tasks": ["7"] },
    { "id": 12, "tasks": ["8.1", "8.2"] },
    { "id": 13, "tasks": ["8.3"] },
    { "id": 14, "tasks": ["8.4", "8.5", "9.1"] },
    { "id": 15, "tasks": ["9.2", "9.3"] },
    { "id": 16, "tasks": ["10"] },
    { "id": 17, "tasks": ["11.1"] },
    { "id": 18, "tasks": ["11.2"] },
    { "id": 19, "tasks": ["11.3", "12.1", "12.2"] },
    { "id": 20, "tasks": ["12.3"] },
    { "id": 21, "tasks": ["12.4", "12.5"] },
    { "id": 22, "tasks": ["12.6", "12.7"] },
    { "id": 23, "tasks": ["12.8", "13.1"] },
    { "id": 24, "tasks": ["13.2"] },
    { "id": 25, "tasks": ["14"] },
    { "id": 26, "tasks": ["15.1", "15.2"] },
    { "id": 27, "tasks": ["16.1", "16.2", "16.3", "16.4"] },
    { "id": 28, "tasks": ["17"] }
  ]
}
```
