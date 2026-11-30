# Requirements Document

## Introduction

This feature redesigns what the Player stage and the exported video show for each Scene, so that a beginner who pastes a transcript gets refined, varied motion scenes without choosing any style. It builds on `.kiro/specs/scenebeat-mvp/`, `.kiro/specs/scenebeat-edit-export/`, `.kiro/specs/scenebeat-pwa/`, `.kiro/specs/scenebeat-app-layout/`, and `.kiro/specs/scenebeat-scene-list/`. All requirements of those specs remain in force, except the ones this spec supersedes (listed in Requirement 22).

**Current state (the starting point).** `src/core/sceneLayout.ts` lays out each Scene as one to two text blocks (for example the big-number value above the full sentence as a caption) with one uniform font scale from 1.0 down to 0.4, centred in a 6% Safe_Area, with the same block sizes for every Aspect_Ratio. `src/core/sceneTheme.ts` holds one accent colour per template, a flat `#0b0a09` stage with one orange radial glow, and one sans-serif font stack. The Player renders the layout as DOM (`src/components/SceneView.tsx`) and plays one CSS keyframe on the whole scene (`sb-scene-enter`: 450 ms, opacity plus `translateY(48px) scale(0.98)`); the Video_Renderer draws the same layout on a canvas (`src/video/paintFrame.ts`) with the same 450 ms curve from `src/core/transition.ts`. Preview and video match because both read one `SceneLayout` and one theme, and because the motion is a single whole-scene transform. Every scene of a template looks the same whatever the sentence says: a big number, a coloured keyword background, a `“` glyph, or a dot on a line.

**What changes.**

1. **Semantic variants.** Each of the four Scene_Templates gets Scene_Variants derived from the Scene's text and data at render time (for example a percentage with a fill bar, a decrease with a down arrow, a quote with its speaker, the second step of a sequence). Every variant has a fallback to the plain look of its template.
2. **Visual system.** A per-Aspect_Ratio type scale with named Type_Roles, a serif face for quotes, a layered background (base gradient, template glow, static grain, vignette), a per-template palette with checked contrast, CJK line-breaking rules, balanced line wrapping, and per-block line limits.
3. **Motion system.** Layered, staggered entrances per template (count-up, keyword reveal, line draws, marker pop), a quiet hold, and a short exit, all inside the computed Display_Duration and all a pure function of the Frame_Input.
4. **One renderer.** The Player paints the stage on a `<canvas>` with the same Scene_Painter the Video_Renderer uses, so preview and video match frame for frame. The DOM keeps an accessible text alternative and a static fallback for browsers (and jsdom) without a 2D canvas.

**What does not change.** The four Scene_Templates and their assignment rules (MVP Requirement 3), Scene data and the Data_Deriver (edit-export Requirement 4), Display_Durations (MVP Requirement 4), the storyboard JSON format and versions `"1.0"` and `"1.1"` (no field added or changed), subtitles, Saved_Work, the Aspect_Ratios and their pixel sizes, silent 30 fps video in MP4 or WebM, the Frame_Planner, offline operation with no network requests, and the Player controls, progress bar, position label, and template badge. No runtime dependency, animation library, or downloaded font is added.

**Testable pure logic.** Variant detection, count-up formatting, per-element motion state at a time `t`, line breaking, layout, palette contrast, and the Preview_Clock are pure functions in `src/core/` and are the targets of correctness properties in the design. Criteria marked "(candidate property)" are proposed for property tests. Property numbering continues from P76.

**Decisions.** Choices that the request left open were confirmed by the project owner and are recorded in the Decisions section at the end.

## Glossary

- **SceneBeat**, **Scene**, **Scene_Template**, **Storyboard**, **Display_Duration**, **Player**, **Storyboard_Serializer**, **Storyboard_Validator**: As defined in the `scenebeat-mvp` glossary.
- **Effective_Text**, **Data_Deriver**, **Manual_Template**, **Aspect_Ratio**, **Video_Renderer**, **Frame_Planner**, **Canvas_Layout**, **Safe_Area**, **Render_Job**, **Video_Container**: As defined in the `scenebeat-edit-export` glossary. The Safe_Area stays the frame inset by 6% of the width on the left and right and 6% of the height on the top and bottom.
- **Stage_Frame**, **Stage_Region**: As defined in the `scenebeat-app-layout` glossary.
- **Template_Name**: As defined in the `scenebeat-scene-list` glossary.
- **Frame_Size**: The pixel size of an Aspect_Ratio (1920x1080, 1080x1920, 1080x1080, 1080x1350). All sizes in this document are logical pixels of the Frame_Size unless stated as CSS pixels.
- **Reading_Units**: The count of English words plus the count of Chinese characters in a text, counted as in MVP Requirement 4.1.
- **Scene_Variant**: A named visual and motion treatment inside one Scene_Template, chosen by the Variant_Detector. Every Scene has exactly one Scene_Variant.
- **Variant_Detector**: The pure SceneBeat module that maps a Scene (Scene_Template, data, and Effective_Text) to its Scene_Variant and the Variant_Details.
- **Variant_Details**: The values the Variant_Detector extracts with a Scene_Variant: Value_Parts and Direction for `big-number`; Quote_Style, Speaker, and Quote_Context for `quote`; Date_Parts and Step_Position for `timeline`; the keyword reveal order for `keyword-highlight`.
- **Plain_Variant**: The fallback Scene_Variant of each template: `plain` for `big-number`, `timeline`, and `quote` (the `short` or `long` quote layout without a Speaker), and `statement` for `keyword-highlight`.
- **Value_Parts**: The split of a big-number `value` into Prefix (text before the Number_Part), Number_Part (the first run of the form digits, optional thousands separators `,` or `，` between three-digit groups, optional `.` and decimal digits), and Suffix (text after the Number_Part). A value without an ASCII digit has an empty Number_Part, and the whole value is its Prefix.
- **Direction**: `up`, `down`, or `none`, detected from the Effective_Text of a big-number Scene by Requirement 2.
- **Quote_Style**: `curly` (`“ ”`), `corner` (`「 」`), or `double-corner` (`『 』`): the delimiter family of the quotation in the Effective_Text.
- **Speaker**: The name of the person a quotation is attributed to, detected by Requirement 3.
- **Quote_Context**: The Effective_Text with the quotation (delimiters included) and the Speaker attribution removed, with leading and trailing whitespace and punctuation removed; it is empty when the Effective_Text has no recognized quotation.
- **Short_Quote**: A quote whose quoted text has at most 12 Reading_Units. **Long_Quote**: any other quote.
- **Date_Parts**: For a timeline label that is a date with a year, the Year_Part and the Day_Part, split by Requirement 4.
- **Step_Position**: 1, 2, or 3: the position of a timeline sequence marker on a three-node track (Requirement 4).
- **Primary_Keyword**: The keyword (from the Scene's `keywords` data) whose first occurrence in the Effective_Text comes first. **Secondary_Keywords**: the other keywords that occur in the Effective_Text.
- **Type_Role**: The typographic role of a text element: `hero` (big-number value, timeline label), `quote`, `statement` (keyword-highlight text), `context` (the sentence or Quote_Context shown under a hero or quote), `kicker` (Year_Part and similar small labels), and `attribution` (the Speaker line).
- **Floor_Size**: The smallest font size a Type_Role may be shrunk to (Requirement 8).
- **Max_Lines**: The largest number of lines a Type_Role may use (Requirement 11).
- **Content_Zone**: The region of the frame that holds all Scene text and decorations: the Safe_Area, except for `9:16`, where it is inset 12% of the height at the top and 20% at the bottom (Requirement 10).
- **Line_Break_Rules**: The CJK and mixed-script line-breaking rules of Requirement 11.
- **Balanced_Wrap**: Wrapping a block at the smallest width that still produces the same number of lines as wrapping at the block's maximum width (Requirement 11).
- **Base_Background**: The background drawn behind every Scene: a vertical gradient from `#14110f` at the top to `#090807` at the bottom, a static Grain, and a Vignette.
- **Template_Glow**: A soft radial glow tinted with the template's accent colour, drawn over the Base_Background, whose intensity and position follow the Scene_Motion.
- **Grain**: A static, deterministic noise texture drawn over the background at an opacity of at most 4%, generated from a fixed seed so that every frame and every renderer draws the same noise.
- **Vignette**: A radial darkening towards the frame corners, at most 35% black at the corners and 0% inside the central 60% of the frame diagonal.
- **Stage_Light**: The lightest colour that the Base_Background plus the Template_Glow at full intensity reaches anywhere in the Content_Zone. Text contrast is checked against it.
- **Element**: One independently animated part of a frame: a text line, a keyword emphasis, a decoration (quote mark, rule, track, node, marker, arrow, bar), or the Template_Glow.
- **Element_State**: The state of an Element at a time: opacity, vertical offset in px, scale, draw progress (0 to 1, for lines, bars, and sweeps), and, for the Number_Part, the displayed number string.
- **Motion_Mode**: `full` or `reduced`. The Player uses `reduced` when the operating system reports a reduced-motion preference; the Video_Renderer always uses `full`.
- **Frame_Input**: The inputs of one frame: the Scene, the elapsed time in ms within the Scene, the Aspect_Ratio, whether the Scene is the last Scene of the Storyboard, and the Motion_Mode.
- **Scene_Motion**: The pure SceneBeat module that maps a Frame_Input and a Canvas_Layout to the Element_State of every Element.
- **Scene_Painter**: The SceneBeat module (`src/video/`) that draws one frame onto a 2D context from a Canvas_Layout and the Scene_Motion output. Both the Player and the Video_Renderer use it.
- **Entrance_Phase**: The time from 0 ms to the Settle_Time of a Scene, during which Elements enter.
- **Settle_Time**: `min(1400, 0.4 × Display_Duration)` ms. From this time on, every text Element is at its final state until the Exit_Start.
- **Exit_Duration**: 240 ms. **Exit_Start**: Display_Duration minus Exit_Duration for every Scene except the last Scene of the Storyboard; the last Scene has no Exit_Start.
- **Hold_Phase**: The time from the Settle_Time to the Exit_Start (to the Display_Duration for the last Scene).
- **Exit_Phase**: The time from the Exit_Start to the Display_Duration.
- **Ease_Out_Curve**: A timing curve `e` on [0, 1] with `e(0) = 0`, `e(1) = 1`, and `e(p) ≥ p` for every `p` in [0, 1] (it never lags behind linear progress).
- **Count_Up**: The animation of the Number_Part of a big-number Scene from zero to its final value (Requirement 14).
- **Count_Up_Formatter**: The pure SceneBeat module that returns the Number_Part string shown at a Count_Up progress.
- **Preview_Canvas**: The `<canvas>` element inside the Stage_Frame on which the Player paints the current frame.
- **Preview_Clock**: The pure SceneBeat logic that maps the playback state and the time since the last playback event to the elapsed time the Player paints (Requirement 18).
- **Settled_Frame**: The frame of a Scene at its Settle_Time.
- **Fallback_View**: The static DOM rendering of a Scene's Settled_Frame text, used when the browser cannot create a 2D canvas context.
- **Scene_Text_Alternative**: The visually hidden DOM text inside the Stage_Frame that gives screen readers the current Scene.
- **Draw_Call_Recording**: The ordered list of 2D context calls and property assignments that a fake 2D context records while the Scene_Painter draws one frame.

## Requirements

### Requirement 1: Big-Number Variants

**User Story:** As a beginner, I want a percentage, an amount of money, a multiplier, and a large count to each look different, so that the number scene shows what kind of number it is.

#### Acceptance Criteria

1. THE Variant_Detector SHALL assign every `big-number` Scene exactly one of the Scene_Variants `currency`, `percent`, `multiplier`, `scaled-count`, or `plain`, checking them in that order and choosing the first that matches; criteria 2 to 5 compare the Suffix after trimming its whitespace.
2. WHEN the Prefix of the Value_Parts contains `$`, `¥`, `€`, or `£`, or the Suffix starts with `元`, `万元`, or `亿元`, THE Variant_Detector SHALL assign `currency`.
3. WHEN the Suffix of the Value_Parts is `%` or `％`, THE Variant_Detector SHALL assign `percent`.
4. WHEN the Suffix of the Value_Parts is `倍`, or the Effective_Text continues directly after the first occurrence of the `value` with `x`, `X`, or `×` (optionally after one space) followed by a character that is not a letter, or with ` times`, THE Variant_Detector SHALL assign `multiplier`.
5. WHEN the Suffix of the Value_Parts is one of `万`, `亿`, `千`, `k`, `K`, `M`, `B`, `thousand`, `million`, or `billion`, THE Variant_Detector SHALL assign `scaled-count`.
6. WHEN none of criteria 2 to 5 matches, including when the Number_Part is empty (a Chinese-numeral value such as `三倍` that matches none of them, or a Leading_Label from the Data_Deriver), THE Variant_Detector SHALL assign `plain`.
7. THE Canvas_Layout SHALL lay out the `value` as one line of Value_Parts: the Prefix and the Suffix in the `hero` Type_Role at 55% of the Number_Part size, sharing the Number_Part's baseline, and, for `multiplier` detected by the text after the value (criterion 4), the Suffix `×`.
8. WHERE the Scene_Variant is `percent` and the Number_Part is a number from 0 to 100, THE Scene_Painter SHALL draw a horizontal Percent_Bar below the value, as wide as the value line, whose filled part is the Number_Part divided by 100 of its width at the end of the Entrance_Phase.
9. WHERE the Scene_Variant is `multiplier` and the Number_Part is a number greater than 1 and at most 20, THE Scene_Painter SHALL draw two comparison bars below the value, the second as wide as the value line and the first `1 / N` of that width with a minimum of 4% of it, where `N` is the Number_Part.
10. WHERE the Scene_Variant is `currency`, `scaled-count`, or `plain`, or a `percent` or `multiplier` value is outside the ranges of criteria 8 and 9, THE Scene_Painter SHALL draw an Accent_Bar below the value: a rounded bar in the template accent colour, as wide as the value line and 6 px thick at scale 1.0.
11. THE Canvas_Layout SHALL show the Effective_Text as the `context` block below the value and bars, with the first occurrence of the `value` in the `context` drawn in the template accent colour.

### Requirement 2: Big-Number Direction

**User Story:** As a beginner, I want "grew 35%" and "fell 35%" to look different, so that the viewer sees the trend at a glance.

#### Acceptance Criteria

1. THE Variant_Detector SHALL detect the Direction of every `big-number` Scene independently of its Scene_Variant.
2. THE Variant_Detector SHALL count an Up_Word when the Effective_Text contains one of the Chinese substrings `增长`, `增加`, `上涨`, `上升`, `提升`, `提高`, `翻倍`, `翻番`, `涨`, `多了`, or, as a whole word ignoring case, one of `up`, `rise`, `rises`, `rose`, `risen`, `rising`, `grow`, `grows`, `grew`, `grown`, `growth`, `increase`, `increases`, `increased`, `gain`, `gained`, `jump`, `jumped`, `surge`, `surged`, `double`, `doubled`, `triple`, `tripled`.
3. THE Variant_Detector SHALL count a Down_Word when the Effective_Text contains one of the Chinese substrings `下降`, `减少`, `下跌`, `降低`, `跌`, `缩减`, `缩水`, `少了`, or, as a whole word ignoring case, one of `down`, `fall`, `falls`, `fell`, `fallen`, `drop`, `drops`, `dropped`, `decrease`, `decreases`, `decreased`, `decline`, `declined`, `cut`, `shrink`, `shrank`.
4. THE Variant_Detector SHALL count the comparatives `more` and `higher` as Up_Words and `fewer`, `less`, and `lower` as Down_Words, as whole words ignoring case, only when the next word is not `than`.
5. WHEN the Effective_Text has at least one Up_Word and no Down_Word, THE Variant_Detector SHALL set the Direction to `up`; WHEN it has at least one Down_Word and no Up_Word, THE Variant_Detector SHALL set the Direction to `down`.
6. WHEN the Effective_Text has both an Up_Word and a Down_Word, or neither, THE Variant_Detector SHALL set the Direction to `none`.
7. WHILE the Direction is `up` or `down`, THE Scene_Painter SHALL draw a Direction_Arrow to the left of the value line: a filled triangle drawn as a vector path, pointing up in the Rise colour or down in the Fall colour (Requirement 9), with a height of 40% of the Number_Part font size, so that the shape and not only the colour shows the Direction.
8. WHILE the Direction is `none`, THE Scene_Painter SHALL draw no Direction_Arrow.

### Requirement 3: Quote Variants and Speaker Attribution

**User Story:** As a beginner, I want a quote to look like a quote, with the speaker's name when the transcript gives it, so that quoted lines feel like pull quotes in a documentary.

#### Acceptance Criteria

1. THE Variant_Detector SHALL assign every `quote` Scene the Scene_Variant `short` when its `quote` data is a Short_Quote and `long` otherwise, and SHALL report whether a Speaker was found.
2. THE Variant_Detector SHALL set the Quote_Style from the delimiters of the first quotation recognized by the Template_Assigner (MVP Requirement 3.2): `curly` for `"…"` and `“…”`, `corner` for `「…」`, and `double-corner` for `『…』`; WHEN the Effective_Text has no recognized quotation (a Manual_Template), THE Variant_Detector SHALL set the Quote_Style to `curly`.
3. WHEN the text before the opening delimiter, after its last `，`, `,`, `;`, or `；` and trimmed, matches `<S> <V>` with an optional trailing `,` or `:`, where `<V>` is one of `said`, `says`, `asked`, `asks`, `told us`, `wrote`, `writes`, `explained`, `added`, `replied`, THE Variant_Detector SHALL take `<S>` as the Speaker.
4. WHEN the text after the closing delimiter, with a leading `,` or `，` and spaces removed, starts with `<S> <V>` or `<V> <S>` followed by a Sentence_Terminator or the end of the text, with `<V>` from criterion 3, THE Variant_Detector SHALL take `<S>` as the Speaker.
5. THE Variant_Detector SHALL accept an English `<S>` only when it is one to four words that each start with an uppercase letter (for example `Lisa Su`), or `the`, `The`, `our`, `Our`, `my`, or `My` followed by one or two lowercase words (for example `The host`), and is not one of `He`, `She`, `They`, `I`, `We`, `You`, `It`.
6. WHEN the text before the opening delimiter, after its last `，`, `,`, `;`, or `；` and trimmed, matches `<S><M><V>` with an optional trailing `：`, `:`, `，`, or `,`, where `<V>` is one of `说`, `说道`, `表示`, `问`, `问道`, `写道`, `指出`, `强调`, `提到`, `回答`, `感叹`, `讲`, and `<M>` is empty, one of `也`, `还`, `又`, `曾`, `曾经`, `就`, `便`, or one to three Han characters followed by `着` or `地` (for example `笑着`), THE Variant_Detector SHALL take `<S>` as the Speaker.
7. THE Variant_Detector SHALL accept a Chinese `<S>` only when it is one to eight code points of Han characters, Latin letters, spaces, or `·`, and is not one of `他`, `她`, `它`, `我`, `你`, `他们`, `她们`, `我们`, `你们`, `大家`.
8. THE Variant_Detector SHALL return a Speaker that is a substring of the Effective_Text outside the quotation (candidate property).
9. WHEN a Speaker is found, THE Canvas_Layout SHALL show an `attribution` block below the quote with the text `— <Speaker>` when the Speaker contains a Latin letter and `—— <Speaker>` otherwise.
10. WHEN the Quote_Context contains at least two letters or Han characters, THE Canvas_Layout SHALL show the Quote_Context as the `context` block below the quote (and below the attribution, when present); WHEN the Quote_Context contains fewer, THE Canvas_Layout SHALL show no `context` block, so that the quoted words never appear twice.
11. WHERE the Scene_Variant is `short`, THE Canvas_Layout SHALL centre the quote lines and place the opening mark of the Quote_Style centred above them, at 2.4 times the quote font size.
12. WHERE the Scene_Variant is `long`, THE Canvas_Layout SHALL align the quote, attribution, and context lines to the left edge of the text column and place a vertical Quote_Rule (4 px at scale 1.0, template accent colour) to the left of the quote lines, spanning their height, with the opening mark of the Quote_Style above the rule at 1.4 times the quote font size.
13. THE Canvas_Layout SHALL draw the quote text in the Serif_Stack (Requirement 8) and the attribution and context in the Sans_Stack.

### Requirement 4: Timeline Variants

**User Story:** As a beginner, I want a year, a date, and "first / then / finally" to look like points on a timeline, so that the sequence of events is clear.

#### Acceptance Criteria

1. THE Variant_Detector SHALL assign every `timeline` Scene exactly one of the Scene_Variants `year`, `date`, `sequence`, or `plain`.
2. WHEN the `label` is a four-digit number from 1000 to 2999, or digits followed by `年` with nothing after, THE Variant_Detector SHALL assign `year`.
3. WHEN the `label` is any other date form recognized by the Template_Assigner (MVP Requirement 3.3), THE Variant_Detector SHALL assign `date`.
4. WHEN the `label`, ignoring case, is one of `first`, `then`, `next`, `after that`, `finally`, `首先`, `然后`, `接着`, `之后`, `最后`, THE Variant_Detector SHALL assign `sequence` with Step_Position 1 for `first` and `首先`, 3 for `finally` and `最后`, and 2 for the others.
5. WHEN the `label` matches none of criteria 2 to 4 (a Leading_Label from the Data_Deriver), THE Variant_Detector SHALL assign `plain`.
6. WHEN a `date` label has the form `<digits>年<digits>月` with an optional `<digits>日`, THE Variant_Detector SHALL set the Year_Part to `<digits>年` and the Day_Part to the rest; WHEN a `date` label has the form `<Month> <day>, <year>` or `<Month> <day> <year>`, THE Variant_Detector SHALL set the Year_Part to the year and the Day_Part to `<Month> <day>`; for every other `date` label THE Variant_Detector SHALL set no Date_Parts.
7. WHEN a `date` Scene has Date_Parts, THE Canvas_Layout SHALL show the Year_Part as a `kicker` block above the Day_Part, which is the `hero`.
8. THE Canvas_Layout SHALL place a horizontal Timeline_Track above the label, 70% of the text column width, with its decoration height included in the stack height.
9. WHERE the Scene_Variant is `sequence`, THE Scene_Painter SHALL draw three nodes evenly spaced on the Timeline_Track, draw the node at the Step_Position as the Marker (a filled circle with a halo), draw nodes before it as filled dots, and draw nodes after it as outlined dots.
10. WHERE the Scene_Variant is `year`, `date`, or `plain`, THE Scene_Painter SHALL draw the Marker at the centre of the Timeline_Track and five evenly spaced tick marks on the track.
11. THE Canvas_Layout SHALL show the Effective_Text as the `context` block below the label.

### Requirement 5: Keyword-Highlight Variants and Emphasis

**User Story:** As a beginner, I want the important words of a plain sentence to light up one after another, so that a text-only scene still has rhythm.

#### Acceptance Criteria

1. THE Variant_Detector SHALL assign every `keyword-highlight` Scene the Scene_Variant `question` when its Effective_Text ends with `?` or `？`, optionally followed by closing quotation marks or brackets, and `statement` otherwise.
2. THE Canvas_Layout SHALL show the Effective_Text as one `statement` block with every occurrence of each keyword marked, as in `highlightRanges` today.
3. THE Scene_Painter SHALL draw every occurrence of the Primary_Keyword with a Marker_Sweep: a rounded rectangle behind the text in the template Soft colour (accent at 28% opacity), with the keyword text in the Ink colour.
4. THE Scene_Painter SHALL draw every occurrence of a Secondary_Keyword in the template accent colour with an Underline 4 px thick at scale 1.0, placed 0.12 em below the baseline.
5. THE Variant_Detector SHALL order the keywords for the reveal by the position of their first occurrence in the Effective_Text, and SHALL leave out keywords that do not occur in it.
6. WHERE the Scene_Variant is `question`, THE Scene_Painter SHALL draw a large question mark (`?` when the Effective_Text ends with `?`, else `？`) centred above the statement in the template accent colour at 30% opacity, at 2 times the statement font size, as a decoration that is not read as text.
7. IF a `keyword-highlight` Scene has no keyword that occurs in its Effective_Text, THEN THE Scene_Painter SHALL draw the statement without emphasis and THE Scene_Motion SHALL skip the keyword reveal.

### Requirement 6: Variant Derivation Rules

**User Story:** As a developer, I want variants derived from the scene alone, so that the storyboard format, saved work, and subtitles stay unchanged.

#### Acceptance Criteria

1. THE Variant_Detector SHALL be a pure, deterministic function of the Scene's Scene_Template, data, and Effective_Text, with no I/O, DOM, React, or clock access (candidate property: determinism).
2. THE Variant_Detector SHALL return a Scene_Variant for every Scene that satisfies the Storyboard_Validator rules, including Scenes with a Manual_Template whose data came from the Data_Deriver fallbacks, and SHALL return the template's Plain_Variant when no variant rule matches (candidate property: totality and safe fallback).
3. THE Variant_Detector SHALL return Variant_Details whose text values (Prefix, Number_Part, Suffix, Speaker, Year_Part, Day_Part, keywords) are substrings of the Effective_Text or of the Scene's data (candidate property).
4. THE Storyboard_Serializer SHALL write Scenes without any Scene_Variant or Variant_Details field, so that storyboard JSON of versions `"1.0"` and `"1.1"` stays byte-for-byte as specified by the `scenebeat-edit-export` spec.
5. THE SceneBeat SHALL leave the Saved_Work format, the Scene_Override rules, subtitle files, and Display_Durations unchanged by Scene_Variants.
6. WHEN the user edits a Scene's text or Manual_Template, THE Player SHALL show the Scene_Variant detected for the edited Scene.

### Requirement 7: Background

**User Story:** As a beginner, I want a background with depth instead of a flat colour, so that the scenes look finished.

#### Acceptance Criteria

1. THE Scene_Painter SHALL draw, for every frame, the Base_Background, then the Template_Glow, then the Grain, then the Vignette, then the Scene's Elements.
2. THE Scene_Painter SHALL draw the Template_Glow as an elliptical radial gradient in the template's Glow colour (Requirement 9), centred at 50% of the frame width and 105% of the frame height, with radii of 110% of the frame width and 80% of the frame height, fading to transparent at 65% of the radius, at the intensity given by the Scene_Motion.
3. THE Scene_Painter SHALL generate the Grain from a fixed seed with a deterministic pseudo-random generator, once per Frame_Size, and SHALL draw the same Grain on every frame of every Scene (static grain, no per-frame noise).
4. THE Scene_Painter SHALL limit the Grain to an opacity of at most 4% and the Vignette to at most 35% black at the corners.
5. THE Scene_Painter SHALL build the background from 2D canvas operations only (gradients, fills, and one cached grain pattern), with no image files and no network requests.

### Requirement 8: Typography

**User Story:** As a beginner, I want clear type hierarchy that suits each video shape, so that the main idea reads first on a phone or a TV.

#### Acceptance Criteria

1. THE Canvas_Layout SHALL use these default font sizes in px at scale 1.0, for `16:9` / `9:16` / `1:1` / `4:5`: `hero` 220 / 180 / 190 / 190; `quote` (Short_Quote) 96 / 84 / 84 / 84; `quote` (Long_Quote) 68 / 64 / 62 / 62; `statement` 88 / 80 / 78 / 78; `context` 44 / 44 / 42 / 42; `kicker` 34 / 34 / 32 / 32; `attribution` 36 / 36 / 34 / 34.
2. THE Canvas_Layout SHALL use these font weights and line heights: `hero` 800 and 1.0; `quote` 600 and 1.35; `statement` 700 and 1.3; `context` 400 and 1.5; `kicker` 600 and 1.2; `attribution` 600 and 1.3.
3. THE Canvas_Layout SHALL use these Floor_Sizes in px: `hero` 40% of its default; `quote` and `statement` 40% of their defaults; `context` 30; `kicker` and `attribution` 26.
4. THE SceneBeat SHALL draw scene text with system fonts only, using the Sans_Stack (`'Inter', system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`, equal to `--sb-font`) for every Type_Role except `quote`, and the Serif_Stack (`'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', Georgia, 'Times New Roman', serif`) for `quote`.
5. THE Canvas_Layout SHALL lay out every digit of a big-number Number_Part in a cell as wide as the widest digit `0` to `9` of the Number_Part font, so that the value has tabular figures in both renderers.
6. THE Canvas_Layout SHALL keep the size ratio between the `hero` block and the `context` block of the same Scene at 2.5 or more after fitting.
7. THE Video_Renderer SHALL wait until the fonts of both stacks used by the Storyboard are loaded, or the existing fonts timeout passes, before drawing the first frame (edit-export criterion 13.14 extended to the Serif_Stack).

### Requirement 9: Colour Palette and Contrast

**User Story:** As a viewer, I want every word on screen easy to read, so that the video works for people with low vision.

#### Acceptance Criteria

1. THE SceneBeat SHALL define, in `src/core/sceneTheme.ts`, for each Scene_Template an Accent colour (the `--sb-c-*` colour used by the template badge), a Glow colour (the Accent at 18% opacity), and a Soft colour (the Accent at 28% opacity for Marker_Sweeps and bars), plus shared Ink (`#f4f0e8`), Muted, Rise, and Fall colours.
2. THE SceneBeat SHALL choose the Ink, Muted, Accent, Rise, and Fall colours so that each has a contrast ratio of at least 4.5:1 against the Stage_Light, computed with the WCAG 2.x relative luminance formula (unit test over the palette constants).
3. THE Scene_Painter SHALL draw keyword text on a Marker_Sweep in a colour whose contrast ratio against the sweep colour composited over the Stage_Light is at least 4.5:1.
4. THE Scene_Painter SHALL draw decorations that carry information (filled bars, Quote_Rule, nodes, ticks, Timeline_Track, Direction_Arrow, quote marks) in the template Accent colour, Rise, Fall, or the neutral Track colour `#736b60` (unfilled bar and track parts, ticks, and outlined nodes), each with a contrast ratio of at least 3:1 against the Base_Background, except the question-mark decoration of criterion 5.6, which carries no information.
5. THE SceneBeat SHALL keep the template Accent colours equal to the template badge and Template_Chip colours in `src/styles/app.css`, so that the scene list and the stage use one colour per template.

### Requirement 10: Composition and Safe Zones

**User Story:** As a creator posting to TikTok or Reels, I want nothing important hidden under the app's buttons, so that the video works on every platform.

#### Acceptance Criteria

1. THE Canvas_Layout SHALL place every text line and decoration of a Scene inside the Content_Zone of the Aspect_Ratio (candidate property).
2. WHERE the Aspect_Ratio is `9:16`, THE Canvas_Layout SHALL use a Content_Zone that is inset 6% of the width on the left and right, 12% of the height at the top, and 20% of the height at the bottom.
3. THE Canvas_Layout SHALL centre the stack of blocks vertically in the Content_Zone and then move it up by 3% of the Content_Zone height (optical centre), without leaving the Content_Zone.
4. THE Canvas_Layout SHALL limit the line width of each Type_Role to these fractions of the Content_Zone width, for `16:9` / `9:16` / `1:1` / `4:5`: `hero` 1.0 for all; `quote` 0.72 / 0.92 / 0.86 / 0.86; `statement` 0.78 / 0.92 / 0.86 / 0.86; `context`, `kicker`, and `attribution` 0.70 / 0.90 / 0.84 / 0.84.
5. THE Canvas_Layout SHALL centre every line horizontally in the Content_Zone, except the lines of a `long` quote Scene, which align to the left edge of their text column (criterion 3.12).
6. THE Canvas_Layout SHALL separate consecutive blocks by a gap of 0.45 times the larger of the two blocks' font sizes, with a minimum of 24 px.

### Requirement 11: Line Breaking and Long Text

**User Story:** As a Chinese and English creator, I want lines to break like a professional typesetter would, so that no line starts with a comma or ends with an opening bracket.

#### Acceptance Criteria

1. THE Canvas_Layout SHALL start no line with a Line_Start_Prohibited character: `，` `。` `、` `．` `：` `；` `！` `？` `）` `」` `』` `》` `〉` `】` `〕` `”` `’` `…` `‥` `·` `ー` `々` `,` `.` `;` `:` `!` `?` `)` `]` `}` `%` `％` (candidate property).
2. THE Canvas_Layout SHALL end no line with a Line_End_Prohibited character: `（` `「` `『` `《` `〈` `【` `〔` `“` `‘` `(` `[` `{` `$` `¥` `€` `£` (candidate property).
3. THE Canvas_Layout SHALL keep each Number_Unit_Group on one line: a currency symbol, a number (digits with optional separators and decimals), and an attached `%`, `％`, `万`, `亿`, `千`, `倍`, `元`, `x`, or `×` (candidate property).
4. THE Canvas_Layout SHALL keep a run of Latin letters, digits, and in-word punctuation on one line unless the run alone is wider than the line width, and SHALL keep `……` and `——` pairs on one line.
5. WHEN a block wraps into two or more lines, THE Canvas_Layout SHALL use Balanced_Wrap, so that wrapping the block at any width smaller than the chosen width by 1 px produces more lines (candidate property).
6. THE Canvas_Layout SHALL use these Max_Lines: `hero` 2; Short_Quote `quote` 3; Long_Quote `quote` 7; `statement` 5; `context` 3; `kicker` 1; `attribution` 1.
7. THE Canvas_Layout SHALL choose the largest scale in 1.0, 0.9, …, 0.4 at which every block fits its Max_Lines and the stack fits the Content_Zone height, applying the scale to each block's default size and raising each result to at least its Floor_Size.
8. IF no scale in criterion 7 fits, THEN THE Canvas_Layout SHALL use scale 0.4, first drop the `context` block when the Scene shows its Effective_Text elsewhere on the stage (the `statement` of keyword-highlight) or shrink it to its Max_Lines, keep the lines of every other block up to its Max_Lines, end the last kept line of each cut block with `…`, and report the layout as truncated.
9. FOR ALL Scenes, Aspect_Ratios, and measure functions, WHEN the layout is not truncated, THE Canvas_Layout SHALL produce lines of each block that concatenate to exactly the block's text (candidate property).
10. THE Canvas_Layout SHALL take the text measure function as a parameter, as today, so that the Player and the Video_Renderer use one measurer and produce identical line breaks.

### Requirement 12: Motion Timing Budget

**User Story:** As a beginner, I want every scene to animate in, stay still long enough to read, and leave cleanly, without changing the scene lengths I see in the list.

#### Acceptance Criteria

1. THE Scene_Motion SHALL return, for every Frame_Input, an Element_State for every Element of the Scene's Canvas_Layout, as a pure and deterministic function of the Frame_Input and the Canvas_Layout (candidate property: determinism).
2. THE Scene_Motion SHALL keep every animation of a Scene within its Display_Duration, so that the Frame_Planner, the video length, subtitles, and playback timing stay unchanged.
3. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL start the first Element's entrance at 0 ms, start every Element's entrance at or before 700 ms, give each Element's entrance a duration of 300 to 600 ms (240 to 400 ms for the emphasis reveal of a keyword), and space the starts of consecutive Elements of one sequence by 60 to 140 ms, except that Elements which would not otherwise start early enough to finish by the Settle_Time share one start time (candidate property).
4. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL bring every Element to its final state (opacity 1, offset 0, scale 1, draw progress 1, final Number_Part string) by the Settle_Time and keep it there through the Hold_Phase, except the idle motion of Requirement 15 (candidate property).
5. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL animate entrances with Ease_Out_Curves only (candidate property: no ease-in on entrances).
6. THE Scene_Motion SHALL start every Element's entrance at a scale of at least 0.9 and an upward or downward offset of at most 40 px, and SHALL use overshoot only for the Marker pop and the quote mark, with a peak scale of at most 1.06 (candidate property: no `scale(0)`).
7. WHILE Motion_Mode is `full` and the Scene is not the last Scene, THE Scene_Motion SHALL fade every Element and the Template_Glow from their Hold_Phase state to opacity 0 during the Exit_Phase, moving text Elements up by at most 12 px.
8. WHILE the Scene is the last Scene of the Storyboard, THE Scene_Motion SHALL keep the Hold_Phase state until the Display_Duration, so that the video and the preview end on the finished last Scene.
9. FOR ALL Scenes that are not the last Scene, THE Scene_Motion SHALL give the frame at elapsed time 0 and the frame at the Display_Duration the same background state (Template_Glow intensity 0) and content opacity 0, so that consecutive Scenes join without a jump (candidate property: seamless boundaries).

### Requirement 13: Motion per Template

**User Story:** As a beginner, I want each kind of scene to move in its own way, so that the video feels designed rather than repeated.

#### Acceptance Criteria

1. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL raise the Template_Glow intensity from 0 to 1 over the first 600 ms of every Scene with an Ease_Out_Curve.
2. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL enter a `big-number` Scene in this order: the Direction_Arrow (when present), the value line rising into place while the Count_Up runs, the Percent_Bar fill, comparison bars, or Accent_Bar drawing from left to right, then the `context` block.
3. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL enter a `quote` Scene in this order: the quote mark (fade and scale from 0.9 with overshoot), the Quote_Rule of a `long` quote drawing from top to bottom, the quote lines one after another from the top, the `attribution`, then the `context` block.
4. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL enter a `timeline` Scene in this order: the Timeline_Track drawing from left to right, the nodes and ticks, the Marker pop, the `kicker` (when present), the label rising into place, then the `context` block.
5. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL enter a `keyword-highlight` Scene in this order: the question-mark decoration (when present), the statement lines one after another from the top, then each keyword's emphasis (Marker_Sweep or Underline drawing from left to right) in the reveal order of criterion 5.5, with all occurrences of one keyword revealed together.
6. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL start the first keyword reveal at least 250 ms after the scene start, space consecutive keyword reveals by 140 to 300 ms, and finish the last reveal by the Settle_Time (candidate property: reveal order and timing).
7. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL make every line of the main text (value, label, quote lines, statement lines) reach an opacity of at least 0.9 by 900 ms or by the Settle_Time, whichever is earlier, so that no reading time is lost to the entrance.

### Requirement 14: Count-Up

**User Story:** As a beginner, I want big numbers to count up to their value, so that the number lands with impact.

#### Acceptance Criteria

1. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL run a Count_Up for a `big-number` Scene whose Number_Part is non-empty, has at most 15 integer digits, has no leading zero before another digit, and is not truncated by the layout; for every other big-number Scene THE Scene_Motion SHALL show the final value from the start.
2. THE Scene_Motion SHALL run the Count_Up with an Ease_Out_Curve from the start of the value line's entrance for `min(1000, 0.3 × Display_Duration)` ms, ending at or before the Settle_Time.
3. THE Count_Up_Formatter SHALL return, for a progress `p` in [0, 1], the Number_Part's numeric value times `p`, rounded down to the Number_Part's number of decimal places, formatted with the same number of decimal places and, when the Number_Part has thousands separators, the same separator character between three-digit groups.
4. THE Count_Up_Formatter SHALL return exactly the original Number_Part string at progress 1 (candidate property).
5. FOR ALL Number_Parts and all progress values `p ≤ q`, THE Count_Up_Formatter SHALL return a numeric value at `p` less than or equal to the numeric value at `q` (candidate property: monotonic).
6. THE Scene_Painter SHALL draw the Prefix and Suffix unchanged in every Count_Up frame and SHALL keep the right edge of the value line at its final position in every Count_Up frame, so that digits never shift sideways as they change (candidate property: stable value layout).
7. WHERE the Scene_Variant is `percent` with a Percent_Bar, THE Scene_Motion SHALL fill the Percent_Bar in step with the Count_Up progress.

### Requirement 15: Hold, Idle Motion, and Flashing

**User Story:** As a viewer, I want a still, calm picture while I read, so that motion never distracts from the words.

#### Acceptance Criteria

1. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL keep every text Element still (no offset, scale, or opacity change) during the Hold_Phase.
2. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL move the Template_Glow centre horizontally at a constant speed across the Scene, by at most 3% of the frame width in total, to the right for Scenes with an even `index` and to the left for odd ones.
3. WHILE Motion_Mode is `full`, THE Scene_Motion SHALL vary the opacity of the timeline Marker halo during the Hold_Phase as a sine wave with a period of 2400 ms and an amplitude of at most 0.12.
4. THE Scene_Motion SHALL change no Element's opacity from at most 0.2 to at least 0.8 and back to at most 0.2 within any 1000 ms window more than once, and SHALL use no periodic motion with a period below 2000 ms, so that frames never flash (WCAG 2.3.1, three flashes or below threshold) (candidate property).

### Requirement 16: Reduced Motion

**User Story:** As a user who is sensitive to motion, I want the preview to fade calmly with no movement, so that I can still review my scenes.

#### Acceptance Criteria

1. WHILE Motion_Mode is `reduced`, THE Scene_Motion SHALL fade the whole Scene from opacity 0 to 1 over 200 ms from the scene start, linearly, as one layer.
2. WHILE Motion_Mode is `reduced`, THE Scene_Motion SHALL give every Element an offset of 0, a scale of 1, a draw progress of 1, and, for the Number_Part, the final string, at every elapsed time (candidate property: no transform).
3. WHILE Motion_Mode is `reduced`, THE Scene_Motion SHALL keep the Template_Glow at full intensity and fixed position, apply no idle motion, and apply no Exit_Phase.
4. THE Video_Renderer SHALL render with Motion_Mode `full` regardless of the user's reduced-motion preference, as in edit-export criterion 13.4, because the video is made for its audience.
5. WHEN the operating system's reduced-motion preference changes, THE Player SHALL use the new Motion_Mode from the next painted frame.

### Requirement 17: One Renderer for Preview and Video

**User Story:** As a creator, I want the preview to be exactly the video I will download, so that I never get surprises after exporting.

#### Acceptance Criteria

1. THE Player SHALL paint the current frame on a Preview_Canvas with the Scene_Painter, from the same Canvas_Layout and Scene_Motion that the Video_Renderer uses for that Scene and Aspect_Ratio.
2. THE Player SHALL size the Preview_Canvas backing store to the Stage_Frame size in CSS pixels times the device pixel ratio capped at 2, and SHALL map the Frame_Size onto it with one uniform scale, so that the preview shows the whole frame at the Stage_Frame size.
3. WHEN the Stage_Frame size or the device pixel ratio changes, THE Player SHALL resize the Preview_Canvas backing store and repaint the current frame before the next browser paint.
4. FOR ALL Frame_Inputs, the Draw_Call_Recording of the Scene_Painter in logical frame coordinates SHALL be identical for the Player and the Video_Renderer (candidate property: parity).
5. IF the browser cannot create a 2D context for the Preview_Canvas, THEN THE Player SHALL show the Fallback_View: the Settled_Frame text of the Canvas_Layout as DOM at the same positions and sizes, with the template colours, the Base_Background colours as a CSS gradient, and a 200 ms opacity fade on scene change, and no other motion.
6. THE Player SHALL receive its 2D context factory and its frame scheduler as injected dependencies, so that tests can pass a recording fake context and a manual scheduler.
7. THE SceneBeat SHALL keep every use of canvas and `requestAnimationFrame` for scene rendering inside `src/video/`, as the steering file requires, with the Player calling into it.

### Requirement 18: Preview Playback Clock

**User Story:** As a creator, I want pausing and stepping through scenes to show the finished scene, so that I can check each one at my own pace.

#### Acceptance Criteria

1. WHILE the Player is playing, THE Preview_Clock SHALL give the elapsed time within the current Scene as its Display_Duration minus the remaining time at the last playback event plus the real time since that event, capped at the Display_Duration.
2. WHEN the user pauses playback, THE Player SHALL keep showing the frame at the paused elapsed time, or at the Exit_Start when the pause happens during the Exit_Phase.
3. WHEN the current Scene changes while playback is paused (Previous, Next, a scene selection, a regeneration, or a retime after an edit), THE Player SHALL play the Entrance_Phase from 0 ms and then keep showing the Settled_Frame.
4. WHEN the Aspect_Ratio changes, THE Player SHALL keep the current elapsed time and paint the frame for the new Aspect_Ratio.
5. WHEN playback reaches the end of the last Scene, THE Player SHALL keep showing the last Scene's final frame, as in MVP criterion 5.9.
6. WHILE the Player is paused and the Settled_Frame (or the paused frame) is painted, THE Player SHALL request no further animation frames.
7. THE Player SHALL paint animation frames without React state updates per frame, so that the component tree re-renders only on playback events, scene changes, and size changes.

### Requirement 19: Performance

**User Story:** As a creator on an ordinary laptop, I want smooth preview and an export that keeps up with real time.

#### Acceptance Criteria

1. THE Scene_Painter SHALL draw a frame at 1920x1080 in at most 8 ms at the 95th percentile on the Reference_Laptop (a 2020 MacBook Air M1 or a laptop with an 8th-generation Intel Core i5, in Chrome), measured in the manual check (criterion 21.8).
2. THE Player SHALL paint the preview at the browser's frame rate (60 fps on a 60 Hz display) during the Entrance_Phase and Exit_Phase on the Reference_Laptop, with at most 2% of frames longer than 20 ms in a 30-second performance trace.
3. WHEN a Render_Job runs on the Reference_Laptop, THE Video_Renderer SHALL skip at most 1% of the planned frames, as in the existing real-time pacing.
4. THE Canvas_Layout SHALL be computed once per Scene, Aspect_Ratio, and measure function and reused for every frame, and THE Scene_Painter SHALL create the Grain pattern once per Frame_Size and the gradients at most once per frame.
5. THE Player SHALL read no DOM layout values (sizes or positions) during an animation frame other than through the existing element-size observer, so that painting causes no forced layout.

### Requirement 20: Accessibility

**User Story:** As a screen-reader user, I want to know what the current scene says, so that the canvas does not hide the content from me.

#### Acceptance Criteria

1. THE Player SHALL mark the Preview_Canvas as hidden from assistive technology and SHALL render a Scene_Text_Alternative inside the Stage_Frame containing the Template_Name and the full Effective_Text of the current Scene, including text that the layout truncates.
2. THE Player SHALL hide the Scene_Text_Alternative visually with a clip technique that keeps it in the accessibility tree, and SHALL not announce it as a live region, so that playback does not interrupt the screen reader (the existing position label stays the live announcement).
3. THE Player SHALL show the Fallback_View text as readable DOM text, not hidden, when the Preview_Canvas has no 2D context.
4. THE SceneBeat SHALL meet the contrast rules of Requirement 9, the reduced-motion rules of Requirement 16, and the flashing rule of criterion 15.4.

### Requirement 21: Testing

**User Story:** As a developer, I want the visuals pinned by fast tests, so that later changes cannot quietly break the look or the parity.

#### Acceptance Criteria

1. THE Project_Repository SHALL implement the Variant_Detector, the Count_Up_Formatter, the Scene_Motion, the line-breaking and Balanced_Wrap logic, the Preview_Clock, and the palette contrast check as pure modules in `src/core/`, with unit tests in `tests/`.
2. THE Project_Repository SHALL implement each correctness property chosen in the design as one fast-check property test file `tests/properties/pNN-<name>.property.test.ts` with at least 100 runs, numbered from P76, each carrying the `Feature: scenebeat-scene-visuals, Property N: <text>` comment and its `**Validates: Requirements X.Y**` line.
3. THE Project_Repository SHALL contain example tests for every Scene_Variant of every template, with English and Chinese inputs, including the examples `增长了 35%` (`percent`, `up`), `$3.5 million` (`currency`), `快了 10 倍` (`multiplier`), `用户少了 2 万` (`scaled-count`, `down`), `Lisa Su said, "We ship."` (Speaker `Lisa Su`), `主持人笑着说：「慢慢来。」` (Speaker `主持人`), `He said, "OK."` (no Speaker), `2025年3月5日` (`date` with Date_Parts), `首先` (`sequence`, Step_Position 1), and a forced Manual_Template on unrelated text (Plain_Variant).
4. THE Project_Repository SHALL contain Draw_Call_Recording snapshot tests that paint, with a fake 2D context, one Scene of every Scene_Variant (including the `up` and `down` Direction_Arrows and the quote layouts with and without a Speaker) and compare the recordings with committed snapshots: at `16:9`, in Motion_Mode `full` at elapsed times 0 ms, the middle of the Entrance_Phase, the Settle_Time, and the middle of the Exit_Phase, and in Motion_Mode `reduced` at 100 ms and the middle of the Exit_Phase; at `9:16`, `1:1`, and `4:5`, in Motion_Mode `full` at the Settle_Time only (about 150 recordings in total).
5. THE Project_Repository SHALL contain a parity test that drives the Player with a recording fake context and the Video_Renderer with a recording fake canvas for the same Storyboard and Aspect_Ratio, and checks that the recordings for the same Frame_Inputs are identical after removing the backing-store scale.
6. THE Project_Repository SHALL contain component tests that, with no 2D context (the jsdom default), check the Fallback_View text, the Scene_Text_Alternative, and the existing Player controls, and, with a fake context and a manual scheduler, check criteria 18.2, 18.3, 18.6, and 18.7.
7. THE Project_Repository SHALL update or replace the existing tests that pin the old visuals (`tests/properties/p47-enter-transition`, `p48-layout-fits`, `p49-layout-scale`, `tests/paintFrame.test.ts`, `tests/sceneLayout.test.ts`, and the transition and keyframe tests in `tests/Player.test.tsx`) so that each superseded criterion of Requirement 22 is tested by its replacement.
8. THE Project_Repository SHALL document, in the design, a manual Chrome checklist covering: every Scene_Variant in all four Aspect_Ratios on the sample transcript; preview against a downloaded MP4 or WebM at the same moments; reduced motion turned on in the operating system; the `9:16` Content_Zone against a TikTok or Reels overlay screenshot; a 30-second performance trace of the preview and the painter timing of criterion 19.1; a screen reader reading the Scene_Text_Alternative; Chinese line breaks in long quotes and statements; and the gap between a Prefix and the growing Number_Part during the Count_Up (for example `$25,000`).

### Requirement 22: Superseded Requirements and Scope

**User Story:** As the project owner, I want the changes to earlier specs stated exactly, so that nobody follows an outdated rule.

#### Acceptance Criteria

1. THE SceneBeat specs SHALL treat these earlier criteria as superseded by this spec:
   - `scenebeat-mvp` criterion 5.10 (one scene-change transition of 300 to 600 ms) is replaced by Requirements 12 and 13: each Element enters in 300 to 600 ms, entrances finish by the Settle_Time, and non-last Scenes exit in 240 ms.
   - `scenebeat-mvp` criterion 5.11 (reduced motion: an opacity fade of 200 ms or less) is kept and extended by Requirement 16 to the whole Scene_Motion (no count-up, line draws, idle motion, or exit).
   - `scenebeat-edit-export` glossary term Motion_Transition (the 450 ms transform-plus-opacity scene enter) and criterion 13.4 are replaced by Scene_Motion (Requirements 12 to 15); the rule that the video ignores the reduced-motion preference stays (criterion 16.4).
   - `scenebeat-edit-export` criteria 13.11 and 13.12 (one uniform scale from 100% to 40%, then truncation of the whole stack) are replaced by criteria 11.6 to 11.8 (per-Type_Role defaults, Floor_Sizes, and Max_Lines).
   - `scenebeat-edit-export` criterion 13.10 (all text inside the Safe_Area) is narrowed by Requirement 10: all text and decorations inside the Content_Zone, which equals the Safe_Area except for `9:16`.
   - `scenebeat-edit-export` criterion 13.2 (the visual layout of the Scene_Template with the Player's colours and fonts) is refined to the layout of the Scene's Scene_Variant (Requirements 1 to 5) with the palette of Requirement 9 and the font stacks of criterion 8.4.
   - `scenebeat-edit-export` criterion 8.6 (same line breaks in Player and video) is kept and strengthened by Requirement 17 to identical frames.
   - `scenebeat-app-layout` criterion 7.4 (scale the DOM stage to the Stage_Frame width) is replaced for the stage content by criterion 17.2 (a Preview_Canvas sized to the Stage_Frame); the Stage_Fitter and the Stage_Frame sizing stay unchanged.
2. THE Project_Repository SHALL update the steering files to match this spec: in `tech.md`, "Player transitions are plain CSS" becomes "Scene motion is a pure function in `src/core/` painted on canvas by `src/video/` for both the Player and the video; no animation library"; in `structure.md`, the new `src/core/` modules and the Player's canvas preview; in `product.md`, item 5 (Player) and the scene description.
3. THE SceneBeat specs SHALL keep in force, unchanged: MVP Requirements 2, 3, 4, 7, 8, and 9 and criteria 5.1 to 5.9 and 5.12 to 5.14; `scenebeat-edit-export` Requirements 4, 5, 10, 11, 12, 14, 15, and 16 and criteria 13.3, 13.5 to 13.9, 13.13, and 13.14; the `scenebeat-pwa` spec; the `scenebeat-app-layout` spec except criterion 7.4 for the stage content; and the `scenebeat-scene-list` spec.
4. THE SceneBeat scope of this spec SHALL exclude: new Scene_Templates, images, stock media, icon fonts, audio, user-facing style or theme pickers, per-scene style overrides, new storyboard JSON fields, downloaded or newly bundled fonts, animation libraries or other runtime dependencies, changes to the Storyboard_List, the Export_Panel, the Transcript_Panel, the Tab_Bar, the playback controls, the progress bar, and the layout breakpoints, and a light theme.

## Candidate Correctness Properties

Numbering continues from P75 (`scenebeat-scene-list`). The design chooses the final list and the pure functions that carry them.

- **P76: Variant detection is total and falls back safely.** For any Scene that the Storyboard_Validator accepts (including Manual_Templates on unrelated text), the Variant_Detector returns a Scene_Variant of the Scene's template, returns the Plain_Variant when no rule matches, and returns Variant_Details whose text values are substrings of the Effective_Text or data. Validates 1.1, 1.6, 4.1, 4.5, 6.1 to 6.3.
- **P77: Big-number variant precedence.** For any generated value of each variant family and any surrounding text, the detected variant equals a reference model of criteria 1.2 to 1.6 applied in order. Validates 1.1 to 1.6.
- **P78: Direction model.** For any text built from random Up_Words, Down_Words, comparatives followed or not by `than`, and filler, the Direction equals the reference model of Requirement 2. Validates 2.2 to 2.6.
- **P79: Speaker round trip.** For any accepted Speaker `S`, verb `V`, and quote `Q`, the texts `S V, "Q"`, `"Q," S V.`, and `S<M>V：「Q」` yield Speaker `S`; for any pronoun in place of `S`, no Speaker. Validates 3.3 to 3.8.
- **P80: Frame determinism.** For any Frame_Input, two calls of the Scene_Motion and two Scene_Painter runs produce equal Element_States and equal Draw_Call_Recordings. Validates 12.1, 17.4.
- **P81: Timing budget.** For any Scene and Display_Duration, entrances start by 700 ms, last 300 to 600 ms, settle by `min(1400, 0.4D)`, stay final through the Hold_Phase, use only Ease_Out_Curves, start at scale ≥ 0.9, and the exit lies in the last 240 ms of non-last Scenes only. Validates 12.2 to 12.8, 13.7.
- **P82: Seamless scene boundaries.** For any non-last Scene, the states at elapsed 0 and at the Display_Duration have glow intensity 0 and content opacity 0. Validates 12.9.
- **P83: Reduced motion has no transform.** For any Scene and elapsed time with Motion_Mode `reduced`, every Element has offset 0, scale 1, draw progress 1, the final Number_Part, and opacity `min(1, t / 200)`. Validates 16.1 to 16.3.
- **P84: Count-up ends exactly and never goes back.** For any Number_Part and progress values `p ≤ q`, the formatted value at `p` is at most the value at `q`, has the same decimals and separator style, and equals the Number_Part string at `p = 1`. Validates 14.3 to 14.5.
- **P85: Stable count-up layout.** For any countable value and any Count_Up progress, the Prefix and Suffix are unchanged and the right edge of the value line equals its final position. Validates 14.6, 8.5.
- **P86: Keyword reveal order.** For any keyword-highlight Scene, reveal start times increase strictly in first-occurrence order, start at 250 ms or later, are 140 to 300 ms apart, and finish by the Settle_Time. Validates 5.5, 13.5, 13.6.
- **P87: Line-breaking rules.** For any Chinese, English, or mixed text and any measure function, no line starts with a Line_Start_Prohibited character or ends with a Line_End_Prohibited character unless a single token exceeds the line width, no Number_Unit_Group is split, and non-truncated lines concatenate to the block text. Validates 11.1 to 11.4, 11.9.
- **P88: Balanced wrap is minimal.** For any block that wraps into two or more lines, wrapping 1 px narrower than the chosen width yields more lines. Validates 11.5.
- **P89: Layout fits the Content_Zone.** For any Scene, Aspect_Ratio, and measure function, every line and decoration lies in the Content_Zone, every block respects its Max_Lines and Floor_Size, and the chosen scale is the largest fitting one (replaces P48 and P49). Validates 10.1 to 10.6, 11.6 to 11.8.
- **P90: No flashing.** For any Scene and Display_Duration, sampling the Scene_Motion every 1000/60 ms finds no Element whose opacity goes from ≤ 0.2 to ≥ 0.8 and back to ≤ 0.2 more than once in any 1000 ms window. Validates 15.4.
- **P91: Preview clock.** For any sequence of playback events and times, the Preview_Clock elapsed time stays in [0, Display_Duration], never shows the Exit_Phase while paused, and restarts at 0 on a scene change while paused. Validates 18.1 to 18.3.

Palette contrast (Requirement 9) is a fixed set of constants and is covered by a unit test, not a property.

## Decisions

The following choices were confirmed by the project owner. The requirements above already follow them.

1. **Renderer.** One canvas renderer: the Player paints the stage on a `<canvas>` with the Scene_Painter shared with the Video_Renderer (Requirement 17). A visually hidden Scene_Text_Alternative keeps the text available to assistive technology, and a static DOM Fallback_View is used when no 2D canvas context is available (Requirements 17.5, 20).
2. **Fonts.** System fonts only. The sans stack serves every Type_Role except `quote`, which uses a system serif stack. No font file is bundled (criterion 8.4).
3. **Storyboard JSON.** No schema change. Variants are derived at render time and never written (criterion 6.4).
4. **Idle motion.** Text stays still during the Hold_Phase. The Template_Glow drifts by at most 3% of the frame width per Scene, and the timeline Marker halo breathes slowly (Requirement 15).
5. **Scene transitions.** Each Scene exits inside its own last 240 ms; the last Scene has no exit (criteria 12.7 to 12.9).
6. **9:16 safe zone.** The Content_Zone of `9:16` avoids the top 12% and the bottom 20% of the frame (criterion 10.2).
7. **Direction comparatives.** `more`, `higher`, `fewer`, `less`, and `lower` count as direction words only when the next word is not `than` (criterion 2.4).
8. **Paused scene change.** When the current Scene changes while paused, the Player plays the entrance once and then holds the Settled_Frame (criterion 18.3).
9. **Count-up anchor.** The value line keeps its final right edge during the Count_Up (criterion 14.6). The manual check (criterion 21.8) looks at the Prefix gap; if it fails, a centred count-up is a one-line change in the layout of the value.
10. **Style picker.** None. Variants come from the text alone (Requirement 22.4).
11. **Snapshot matrix.** Full Draw_Call_Recording coverage at `16:9`; the other three Aspect_Ratios at the Settle_Time only, about 150 recordings (criterion 21.4).
