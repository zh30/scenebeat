# Requirements Document

## Introduction

This feature reworks how SceneBeat shares the screen below 1280 CSS px of width, and makes the Download step much shorter in every layout. Space goes to the features in order of importance: the Preview first, then the scene list, then the transcript input, then the downloads. It builds on `.kiro/specs/scenebeat-mvp/`, `scenebeat-edit-export/`, `scenebeat-pwa/`, `scenebeat-app-layout/`, `scenebeat-scene-list/`, `scenebeat-scene-visuals/`, `scenebeat-presenter-mode/`, `scenebeat-install-showcase/`, `scenebeat-webmcp/`, and `scenebeat-help-guide/`. All requirements of those specs remain in force, except the layout and presentation details this spec replaces (listed in Requirement 20).

**Current state (the starting point).** The Layout_Selector (`src/core/layoutMode.ts`) picks `wide` from 1280 CSS px, `medium` from 768 to 1279, and `compact` below 768 or below 560 tall. In `src/styles/app.css`, the Medium_Layout is a two-by-two grid: the Transcript_Panel above the Scenes_Panel on the left, and the Preview_Panel above the Download_Panel on the right (`.sb-column`), with the Download_Panel limited by the Preview_Need. The Export_Panel (`src/components/ExportPanel.tsx`) shows three large radio cards with a label and a description each ("What do you want to download?"), a second radio group for SRT and WebVTT with long labels, an info line, a large Download button, and, during a render, a progress bar, a meta line, a message, and a Cancel button on separate rows. The Aspect_Ratio_Selector (`src/components/AspectRatioPicker.tsx`) shows four cards with a shape preview, the ratio, and the Ratio_Kind. The Player controls (`src/components/Player.tsx`) put the position label and the Present_Button on a second row in the Compact_Layout and in a Player narrower than 520 CSS px. The Tab_Bar (`src/components/TabBar.tsx`) shows text labels only.

Measured on the live site:

- At 1024x700 (Medium_Layout) the Stage_Frame is about 213x120 CSS px, the Storyboard_List shows about 2 rows, the Download_Panel is cut off, and the "Clear" and "Load sample" buttons of the Transcript_Panel are clipped.
- At 1280x720 (Wide_Layout) the Download_Panel is about 390 CSS px tall and the Storyboard_List shows about 2.5 rows.
- At 390x844 (Compact_Layout) the Aspect_Ratio_Selector is a two-by-two grid about 300 CSS px tall, the Stage_Frame has large empty bands above and below it, the Player controls take two rows, and the Tab_Bar is text only.

**What changes.**

1. **Download_Bar** (every Layout_Mode): the Export_Panel becomes a short bar: one row of three icon Format_Toggles (Video, Subtitles, Storyboard JSON), a small SRT | VTT Subtitle_Switch while Subtitles is chosen, one Choice_Line, and one Download button; during a render a single Render_Row with progress and Cancel. Notices and validation errors still show. In the Wide_Layout the freed height goes to the Scenes_Panel.
2. **Preview-first Medium_Layout**: a fixed-width Side_Column on the left with a Side_Switch "Transcript | Scenes" that shows one of the two Panels at full column height, and a Main_Column that holds the Preview_Panel with the Download_Panel below it.
3. **Compact_Ratio_Picker** (Medium_Layout and Compact_Layout): one row of four small Ratio_Buttons (shape icon and ratio label). The Wide_Layout keeps the current Ratio_Option cards.
4. **Phone details** (Compact_Layout): the Transport_Row holds Previous, Play or Pause, Next, the position, and the Present_Button on one row; the stage group sits at the top of the Preview_Panel without empty bands; the Tab_Bar shows an icon above each label, and the Download tab keeps its percentage and "New result" marker.

**What does not change.** The Layout_Selector and its breakpoint numbers, the single-screen rule (the Root_Document never scrolls), the Storyboard JSON, Saved_Work and its format, the content, MIME types, and file names of every export, the Agent_Tool names, inputs, and results, the Web_App_Manifest, the Service_Worker, the Scene_Painter and the stage rendering, Presenter_Mode behaviour, and the Scene_Row design (except the height the Storyboard_List is given). No runtime dependency is added; icons are inline SVG in the style of `src/components/icons.tsx`.

**Testable pure logic.** The Side_View state (an extension of the Panel_State reducer in `src/core/panelState.ts`) and the derived Panel visibility per Layout_Mode are pure and deterministic, and are the targets of correctness properties in the design. Criteria marked "(candidate property)" are proposed for property tests. Property numbering starts at P119, the next free number.

**Measurements.** Criteria that give a size in CSS px hold under the Reference_Conditions (glossary) unless they say otherwise; they are checked in Chrome as part of the manual check of Requirement 19 and, where CSS rules carry them, by CSS rule tests.

**Decisions** taken with the user, choices this document makes where the request was silent, and the resolved review questions are listed at the end.

## Glossary

- **SceneBeat**, **Scene**, **Storyboard**, **Player**, **Transcript_Input**, **Display_Duration**: As defined in the `scenebeat-mvp` glossary.
- **Aspect_Ratio**, **Aspect_Ratio_Selector**, **Export_Panel**, **Export_Format**, **Render_Job**, **Storyboard_List**, **Video_Container**: As defined in the `scenebeat-edit-export` glossary.
- **Saved_Work**, **Launch_Intent**, **Replace_Confirmation**, **Editing_Session**, **Notice_Area**, **Update_Prompt**, **Web_App_Manifest**, **Service_Worker**, **Production_Build**: As defined in the `scenebeat-pwa` glossary.
- **Root_Document**, **Root_Scroll_Offset**, **Layout_Viewport**, **Visible_Area**, **App_Frame**, **App_Bar**, **Panel**, **Transcript_Panel**, **Preview_Panel**, **Scenes_Panel**, **Download_Panel**, **Scroll_Region**, **Stage_Region**, **Stage_Frame**, **Min_Stage_Height**, **Layout_Mode**, **Wide_Layout**, **Medium_Layout**, **Compact_Layout**, **Layout_Selector**, **Stage_Fitter**, **Tab_Bar**, **Active_Panel**, **Panel_State**, **On_Screen_Keyboard**, **Transcript_Need**, **Scenes_Minimum**, **Download_Minimum**, **Ratio_Option**, **Ratio_Kind**, **Ratio_Platforms**: As defined in the `scenebeat-app-layout` glossary.
- **Scene_Row**, **Template_Chip**, **Inline_Editor**, **Edited_Marker**, **Current_Scene**: As defined in the `scenebeat-scene-list` glossary.
- **Scene_Painter**, **Fallback_View**: As defined in the `scenebeat-scene-visuals` glossary.
- **Presenter_Mode**, **Presentation_Surface**, **Present_Button**: As defined in the `scenebeat-presenter-mode` glossary.
- **Render_Script**, **App_State**, **Showcase_Set**, **Showcase_Definition**: As defined in the `scenebeat-install-showcase` glossary.
- **Agent_Tool**, **Write_Tool**, **Tool_Gate**, **Agent_Confirmation**, **Model_Context**: As defined in the `scenebeat-webmcp` glossary.
- **Help_Button**, **Help_Dialog**, **Guide_Content**, **Guide_Section**, **Guide_Image**, **Guide_Image_Set**, **Guide_Image_Definition**, **Guide_Checker**: As defined in the `scenebeat-help-guide` glossary.
- **Project_Repository**: The SceneBeat source repository, including `src/`, `tests/`, `scripts/`, `public/`, `.kiro/`, and `README.md`.
- **Fine_Pointer**: A primary pointing device that matches the media query `(pointer: fine)`.
- **Coarse_Pointer**: A primary pointing device that matches the media query `(pointer: coarse)`.
- **Default_Text_Size**: A root font size of 16 CSS px (the browser default; the SceneBeat root `font-size` is `100%`).
- **Reference_Conditions**: Chrome at 100% zoom, the Default_Text_Size, a Fine_Pointer unless a criterion names a Coarse_Pointer, the sample transcript loaded, the Aspect_Ratio 16:9 unless a criterion names another, video export supported, no Render_Job running, no notice in the Notice_Area, no export notice or validation error in the Export_Panel, no iOS install row, and no On_Screen_Keyboard.
- **Download_Bar**: The compact presentation of the Export_Panel defined by this spec: the Format_Toggles, the Subtitle_Switch while Subtitles is chosen, the Choice_Line, the Download_Button, the Render_Row during a Render_Job, and the existing export notices and validation errors.
- **Format_Toggle**: One of the three icon controls of the Download_Bar that choose the Export_Format: Video, Subtitles, and Storyboard (JSON). The three form one single-choice group.
- **Subtitle_Switch**: The two-segment control "SRT | VTT" of the Download_Bar that chooses the subtitle format while Subtitles is chosen.
- **Choice_Line**: The one line of text in the Download_Bar that describes the current choice (Requirement 4).
- **Download_Button**: The one control of the Download_Bar that starts the export of the chosen Export_Format, labelled "Download video", "Download subtitles", or "Download storyboard" as today.
- **Render_Row**: The row of the Download_Bar shown during a Render_Job: the progress bar, the percentage, the "Scene <current> / <total>" text, and the Cancel control.
- **Download_Height**: The border-box height of the Download_Panel, including its step heading "Download" and its padding.
- **Side_Column**: In the Medium_Layout, the left column of the Panel area. It holds the Side_Switch and the Side_View.
- **Main_Column**: In the Medium_Layout, the right column of the Panel area. It holds the Preview_Panel above the Download_Panel.
- **Side_View**: The Panel shown in the Side_Column: either the Transcript_Panel (`transcript`) or the Scenes_Panel (`scenes`). The Panel_State tracks the Side_View in every Layout_Mode; it decides what is shown only in the Medium_Layout.
- **Side_Switch**: The two-option control "Transcript | Scenes" at the top of the Side_Column that chooses the Side_View.
- **Hidden_Side_Panel**: In the Medium_Layout, the one of the Transcript_Panel and the Scenes_Panel that is not the Side_View.
- **Compact_Ratio_Picker**: The presentation of the Aspect_Ratio_Selector in the Medium_Layout and the Compact_Layout: one row of four Ratio_Buttons.
- **Ratio_Button**: One option of the Compact_Ratio_Picker: the shape icon and the ratio label (for example "16:9").
- **Preview_Header**: The top of the Preview_Panel: the step heading "Watch the preview", the scene count, and the Aspect_Ratio_Selector.
- **Stage_Group**: The Stage_Frame, the progress bar, and the Transport_Row of the Player, in that order.
- **Transport_Row**: The playback controls group of the Player ("Playback controls"): Previous, Play or Pause, Next, the position label "current / total", and the Present_Button.
- **Tab_Icon**: The inline SVG icon shown in a Tab_Bar tab or a Side_Switch option, one per Panel: a text icon for Transcript, a play icon for Preview, a list icon for Scenes, and the existing download icon for Download.
- **Reference_Viewports**: The Layout_Viewport sizes used for the measured criteria: 1280x720 and 1440x900 (Wide_Layout); 1024x700, 1024x768, 1080x802, and 768x1024 (Medium_Layout); 390x844, 360x780, and 320x568 (Compact_Layout).

## Requirements

### Requirement 1: Layout Modes and the Single Screen Stay

**User Story:** As a creator, I want the new arrangement to keep the app-like single screen and the same layout switch points, so that nothing I rely on moves to a different window size.

#### Acceptance Criteria

1. THE Layout_Selector SHALL keep returning `compact` below 768 CSS px of width or below 560 CSS px of height, `medium` from 768 to 1279 CSS px of width, and `wide` from 1280 CSS px of width, as app-layout Requirement 3 defines.
2. THE SceneBeat styles and components SHALL take the Layout_Mode only from the Layout_Selector result (the `data-layout` attribute) and SHALL repeat no Layout_Mode breakpoint number (560, 768, 1279, 1280) in a CSS media query or container query.
3. THE Root_Document SHALL keep the Root_Scroll_Offset at 0 in every Layout_Mode, and every content that does not fit SHALL scroll inside its own Scroll_Region, as app-layout Requirements 1 and 6 define.
4. WHILE the Layout_Mode is `wide` or `medium`, THE sum of the App_Bar height, the Panel area height, and the gaps SHALL equal the Visible_Area height, as app-layout criterion 4.6 defines.
5. WHEN the Layout_Mode changes, THE SceneBeat SHALL keep every piece of app state unchanged (the transcript text and caret, Scene_Overrides, an open Inline_Editor and its draft text, the Player position and playing state, the Aspect_Ratio, the export choices, and a Render_Job in progress), as app-layout criterion 3.5 defines.

### Requirement 2: Download Bar

**User Story:** As a creator, I want the Download step to take little space, so that the preview and the scene list get the room they need.

#### Acceptance Criteria

1. THE Download_Panel SHALL show the Export_Panel as the Download_Bar in the Wide_Layout, the Medium_Layout, and the Compact_Layout.
2. THE Download_Bar SHALL keep the step heading "Download" with its step number 3, and SHALL show the step heading and the three Format_Toggles on the same row WHERE the Download_Panel content box is at least 340 CSS px wide.
3. THE Download_Bar SHALL show the Choice_Line and the Download_Button on one row below the Format_Toggles WHERE the Download_Panel content box is at least 340 CSS px wide, and SHALL wrap the Choice_Line to a second line instead of clipping or truncating it.
4. WHERE the Download_Panel content box is narrower than 340 CSS px or the text size is larger than the Default_Text_Size, THE Download_Bar SHALL wrap its rows, keeping every control and every text fully visible inside the Download_Panel or reachable by scrolling the Download_Panel Scroll_Region.
5. THE Download_Bar SHALL keep the export notices ("Video saved as WebM", "Video export stopped", "Video export failed") and the validation error list with their existing texts and roles, shown below the Choice_Line row.
6. THE Download_Bar SHALL keep every behaviour of the Export_Panel of edit-export Requirements 9, 12, 14, 15, and 16: the Download_Button starts the same export, runs the same validation, and downloads the same file with the same name as today.
7. THE Download_Bar SHALL keep the ExportHandle (`handleRef`) used by the Agent_Tools unchanged, so that `export_subtitles`, `export_storyboard_json`, `start_video_export`, and `cancel_video_export` give the same results and files as before this spec.

### Requirement 3: Format Toggles and Subtitle Switch

**User Story:** As a creator, I want to pick the file type with small, clear buttons, so that the choice is quick and still easy to understand.

#### Acceptance Criteria

1. THE Download_Bar SHALL show the three Format_Toggles in this order: Video, Subtitles, Storyboard (JSON), each with an inline SVG icon (a film icon for Video, a captions icon for Subtitles, a braces icon for Storyboard (JSON)) and no visible text label.
2. THE Format_Toggles SHALL form one single-choice group with the accessible name "What do you want to download?", and each Format_Toggle SHALL have the accessible name "Video", "Subtitles", or "Storyboard (JSON)" and the accessible description of edit-export criterion 9.1 ("A ready-to-post video of your scenes (no sound)", "Captions to import into CapCut / 剪映, Premiere Pro, DaVinci Resolve, or YouTube", "Scene data for developers and other tools").
3. THE Format_Toggles SHALL each show a tooltip (`title` attribute) made of the accessible name, a colon, a space, and the accessible description, for example "Video: A ready-to-post video of your scenes (no sound)".
4. THE Format_Toggles SHALL mark the chosen Export_Format as checked for assistive technology and SHALL show it with a visible difference other than colour alone (for example a filled background together with a border).
5. WHEN the user chooses a Format_Toggle with a pointer, Space, or the arrow keys of a radio group, THE Export_Panel SHALL change the chosen Export_Format, as the radio cards do today.
6. WHILE video export is unsupported, THE Video Format_Toggle SHALL be disabled, SHALL have the unsupported message of edit-export Requirement 16 ("Video export isn't supported in this browser. …") as its accessible description and tooltip, and THE Download_Bar SHALL show that message as text below the Choice_Line row.
7. WHILE Subtitles is the chosen Export_Format, THE Download_Bar SHALL show the Subtitle_Switch on the row of the Format_Toggles, with the visible segment texts "SRT" and "VTT" in that order and SRT chosen by default.
8. THE Subtitle_Switch SHALL form one single-choice group with the accessible name "Subtitle file type", and its segments SHALL have the accessible names and tooltips "SRT (works almost everywhere)" and "WebVTT (web players and YouTube)", so that edit-export criterion 9.2 keeps its labels.
9. WHILE Subtitles is not the chosen Export_Format, THE Download_Bar SHALL show no Subtitle_Switch and SHALL keep the chosen subtitle format unchanged.
10. WHILE a Render_Job is running, THE Format_Toggles and the Subtitle_Switch SHALL be disabled, as edit-export criterion 15.3 requires for the Export_Format choice.

### Requirement 4: Choice Line and Download Button

**User Story:** As a creator, I want one short line that tells me what I am about to download, so that I don't need the long descriptions on screen.

#### Acceptance Criteria

1. WHILE Video is the chosen Export_Format and the Storyboard has at least one Scene, THE Choice_Line SHALL read "<ratio> · <seconds> seconds · no sound", where `<ratio>` is the Aspect_Ratio label (for example "16:9") and `<seconds>` is the video length of edit-export criterion 9.4.
2. WHILE Subtitles is the chosen Export_Format and the Storyboard has at least one Scene, THE Choice_Line SHALL read "<n> captions, one per scene" (or "1 caption, one per scene"), where `<n>` is the number of Scenes.
3. WHILE Storyboard (JSON) is the chosen Export_Format and the Storyboard has at least one Scene, THE Choice_Line SHALL read "<n> scenes with text, style, and timing" (or "1 scene with text, style, and timing").
4. WHILE the Storyboard has no Scenes, THE Choice_Line SHALL read "Add some text first. There is nothing to download yet." and THE Download_Button SHALL be disabled, as edit-export criterion 9.6 requires.
5. THE Download_Button SHALL show the download icon and its visible label "Download video", "Download subtitles", or "Download storyboard" for the chosen Export_Format, and SHALL be the only primary button of the Download_Bar.
6. THE Choice_Line SHALL use the text colour of the Export_Panel info line, with a contrast ratio of at least 4.5:1 against the Download_Panel background.

### Requirement 5: Render Row

**User Story:** As a creator rendering a video, I want progress and Cancel in one compact row, so that the render status doesn't push the rest of the app around.

#### Acceptance Criteria

1. WHILE a Render_Job is running, THE Download_Bar SHALL show the Render_Row in place of the Choice_Line row: the progress bar (accessible name "Video export progress"), the percentage, the text "Scene <current> / <total>", and the Cancel control, on one row WHERE the Download_Panel content box is at least 340 CSS px wide.
2. WHILE a Render_Job is running, THE Download_Bar SHALL show the message "Keep this tab open while the video renders. It takes about as long as the video itself." below the Render_Row, as edit-export criterion 15.2 requires.
3. WHILE a Render_Job is running, THE Render_Row SHALL keep the percentage and scene text in a polite live region and the Cancel control enabled, as edit-export criteria 15.1 and 15.4 require.
4. WHEN a Render_Job ends, THE Download_Bar SHALL replace the Render_Row with the Choice_Line row and SHALL show the export notice of the outcome, if any.

### Requirement 6: Download Height

**User Story:** As a creator on a short laptop screen, I want the Download step to stay small, so that the scene list shows several rows.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `wide` or `medium` and the Download_Panel content box is at least 340 CSS px wide, under the Reference_Conditions, THE Download_Height SHALL be at most 136 CSS px for each of the three Export_Formats.
2. WHILE the Layout_Mode is `wide` or `medium` and the Download_Panel content box is at least 340 CSS px wide, under the Reference_Conditions with a Coarse_Pointer, THE Download_Height SHALL be at most 188 CSS px for each of the three Export_Formats.
3. WHILE a Render_Job is running and the Layout_Mode is `wide` or `medium`, under the Reference_Conditions otherwise, THE Download_Height SHALL be at most 168 CSS px.
4. WHILE the Layout_Mode is `wide`, THE Download_Panel SHALL keep the row limit of app-layout criterion 4.11 (its content height, at most the larger of the Download_Minimum and the smaller of 60% of the Panel area and the Panel area minus the Scenes_Minimum and the gap), and THE Scenes_Panel SHALL take the rest of the right column.
5. WHILE the Layout_Viewport is 1280x720 under the Reference_Conditions, THE Storyboard_List Scroll_Region SHALL be at least 340 CSS px tall (about six Scene_Rows).
6. WHILE the Layout_Viewport is 1440x900 under the Reference_Conditions, THE Storyboard_List Scroll_Region SHALL be at least 500 CSS px tall.
7. IF the Download_Bar content is taller than the height the layout gives the Download_Panel (for example with a validation error list, an export notice, the unsupported message, or a large text size), THEN THE Download_Panel SHALL scroll its content as a Scroll_Region, as app-layout criterion 6.7 defines.

### Requirement 7: Preview-First Medium Layout

**User Story:** As a creator on a tablet or a small laptop, I want the preview to be the largest thing on screen, with the transcript or the scene list beside it, so that I can judge the scenes while I work.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `medium`, THE App_Frame SHALL arrange the Panel area in two columns: the Side_Column on the left and the Main_Column on the right.
2. WHILE the Layout_Mode is `medium`, THE Side_Column SHALL have a border-box width of 340 CSS px, and THE Main_Column SHALL take the remaining width of the Panel area.
3. WHILE the Layout_Mode is `medium`, THE Side_Column SHALL show the Side_Switch at its top and the Side_View below it, with the Side_View taking the full remaining height of the Side_Column.
4. WHILE the Layout_Mode is `medium`, THE Main_Column SHALL show the Preview_Panel above the Download_Panel, and THE Download_Panel SHALL take its content height, at most the larger of the Download_Minimum and 40% of the Main_Column height, scrolling the rest; THE Preview_Panel SHALL take the remaining height of the Main_Column.
5. WHILE the Layout_Mode is `medium`, THE SceneBeat SHALL hide the Hidden_Side_Panel from view, from the accessibility tree, and from the tab order, and SHALL keep the Hidden_Side_Panel mounted, so that its state (an open Inline_Editor and its draft text, the textarea caret, and its scroll position) is kept.
6. WHILE the Layout_Mode is `medium`, THE Preview_Panel, the Download_Panel, and the Side_View SHALL be visible at all times, and the Download_Panel SHALL count as visible for the "New result" marker rule of app-layout criterion 5.13.
7. WHILE the Layout_Mode is `medium`, THE Tab_Bar SHALL be absent.
8. WHILE the Layout_Mode is `medium`, THE tab order SHALL be: the App_Bar, the Side_Switch, the Side_View when it is the Transcript_Panel, the Preview_Panel, the Download_Panel, then the Side_View when it is the Scenes_Panel (the document order of app-layout criterion 10.6, with the Side_Switch first and the Hidden_Side_Panel skipped).
9. WHILE the Layout_Mode is `wide`, THE App_Frame SHALL keep the arrangement of app-layout Requirement 4 (Transcript | Preview | Scenes above Download) and SHALL show no Side_Switch.
10. WHILE the Layout_Mode is `compact`, THE App_Frame SHALL keep one Panel at a time with the Tab_Bar, as app-layout Requirement 5 defines, and SHALL show no Side_Switch.

### Requirement 8: Side Switch

**User Story:** As a keyboard, pointer, or screen reader user, I want the Transcript | Scenes switch to behave like tabs, so that I can move between the two views the way I move between the phone tabs.

#### Acceptance Criteria

1. THE Side_Switch SHALL show two options in this order: "Transcript" and "Scenes", each with its Tab_Icon before its visible label and no scene count or other added text.
2. THE Side_Switch SHALL expose `role="tablist"` with the accessible name "Side panel" and two elements with `role="tab"`; THE Side_Switch SHALL mark the option of the Side_View with `aria-selected="true"`, and THE Transcript_Panel and the Scenes_Panel SHALL each expose `role="tabpanel"` labelled by its Side_Switch option while the Layout_Mode is `medium`.
3. THE Side_Switch options SHALL use element ids that differ from the ids of the Tab_Bar tabs and the Panels' step headings.
4. WHEN the user activates a Side_Switch option with a pointer, Enter, or Space, THE Panel_State SHALL make that option's Panel the Side_View.
5. WHILE a Side_Switch option has keyboard focus, THE Side_Switch SHALL move focus to the other option on Left Arrow or Right Arrow (wrapping), to the first option on Home, and to the last option on End, and SHALL make the focused option's Panel the Side_View.
6. THE Side_Switch SHALL keep only the selected option in the tab order (roving `tabIndex`), as the Tab_Bar does.
7. THE Side_Switch SHALL change the Side_View without animation, with or without the reduced-motion preference.
8. THE Side_Switch SHALL be at most 44 CSS px tall with a Fine_Pointer, and each option SHALL be at least 44 by 44 CSS px with a Coarse_Pointer.

### Requirement 9: Side View State

**User Story:** As a creator, I want the side column to show the view I need when the app starts or a launch action runs, and to stay where I put it, so that I don't have to switch it back all the time.

#### Acceptance Criteria

1. WHEN SceneBeat starts, THE Panel_State SHALL make the Scenes_Panel the Side_View if the transcript is non-empty after trimming, and the Transcript_Panel otherwise.
2. WHEN SceneBeat handles the Launch_Intent `new-transcript`, THE Panel_State SHALL make the Transcript_Panel the Side_View before keyboard focus moves to the Transcript_Input.
3. WHEN SceneBeat applies the Launch_Intent `load-sample` or `share`, THE Panel_State SHALL make the Scenes_Panel the Side_View.
4. WHEN keyboard focus moves into the Transcript_Panel or the Scenes_Panel (for example through a screen reader command or a programmatic focus), THE Panel_State SHALL make that Panel the Side_View before the focused element is scrolled into view.
5. WHEN the user activates the "Transcript" or "Scenes" tab of the Tab_Bar in the Compact_Layout, THE Panel_State SHALL also make that Panel the Side_View, so that a later change to the Medium_Layout shows the Panel last chosen.
6. WHEN the Layout_Mode changes to `medium` while keyboard focus is inside the Transcript_Panel or the Scenes_Panel, THE Panel_State SHALL make that Panel the Side_View; WHEN the Layout_Mode changes to `medium` while keyboard focus is elsewhere, THE Panel_State SHALL keep the Side_View.
7. WHEN the user activates a Side_Switch option, THE Panel_State SHALL also make that Panel the Active_Panel, so that a later change to the Compact_Layout shows the Panel last chosen, unless app-layout criterion 3.6 picks the Panel that holds keyboard focus.
8. WHILE the Layout_Mode is `medium`, THE Panel_State SHALL keep the Side_View unchanged by a scene selection, playback, a render progress or render end event, a transcript change, and any Agent_Tool call, so that the Side_View changes only through criteria 9.2 to 9.6 and the Side_Switch.
9. THE Panel_State SHALL keep the Side_View in memory only, so that the Saved_Work format and the `scenebeat:work:v1` value stay unchanged and every page load starts with criterion 9.1.
10. FOR ALL sequences of Panel_State events (Side_Switch choice, tab activated, launch intent applied, scene selected, focus moved into a Panel, render progress, render ended, Layout_Mode changed), THE Panel_State SHALL report exactly one Side_View, equal to the Panel named by the most recent event of criteria 9.2 to 9.7 that names the Transcript_Panel or the Scenes_Panel, or to the start value of criterion 9.1 when no such event has occurred, and SHALL keep the Active_Panel and "New result" marker results of app-layout criterion 5.13 (candidate property).
11. FOR ALL Panel_States, THE Panel visibility derived from the Panel_State SHALL be: every Panel in the Wide_Layout; the Side_View, the Preview_Panel, and the Download_Panel in the Medium_Layout; and only the Active_Panel in the Compact_Layout (candidate property).

### Requirement 10: Medium Layout With Other Features

**User Story:** As a creator, I want editing, launch actions, help, presenting, and browser agents to keep working when one side view is hidden, so that the new layout never loses my work or traps focus.

#### Acceptance Criteria

1. WHILE an Inline_Editor is open in the Scenes_Panel and the Side_View is the Transcript_Panel, THE SceneBeat SHALL keep the Inline_Editor open with its draft text, SHALL keep the Editing_Session active (so that the Update_Prompt "Reload" stays disabled and the Tool_Gate reports `editing`), and SHALL show the Inline_Editor unchanged when the Scenes_Panel becomes the Side_View again.
2. WHEN the Scenes_Panel becomes the Side_View, THE Storyboard_List Scroll_Region SHALL show the scroll position it had when it was last hidden, and WHEN the Transcript_Panel becomes the Side_View, THE Transcript_Panel SHALL show its last scroll position and textarea caret.
3. WHEN keyboard focus moves to a Scene_Row control or an Inline_Editor field in the Side_View, THE Storyboard_List Scroll_Region SHALL bring it into view as scene-list criteria 6.6 and 7.10 and app-layout criteria 10.1, 10.3, and 10.4 define.
4. WHEN a Write_Tool or a Read_Tool runs (including `select_scene`, `set_scene_template`, `set_scene_text`, `reset_scene`, `set_transcript`, `load_sample`, and `clear_transcript`) while the Layout_Mode is `medium`, THE SceneBeat SHALL apply the same state change as in the other Layout_Modes, whichever Side_View is shown, and SHALL change neither the Side_View nor keyboard focus, as webmcp criteria 6.8, 7.11, 9.5, and 14.4 require for the Active_Panel.
5. WHEN the Replace_Confirmation closes while the Layout_Mode is `medium` and the element that had focus before it opened is in the Hidden_Side_Panel, THE SceneBeat SHALL move keyboard focus to the step heading of the Side_View, unless the Transcript_Input is about to receive focus for the Launch_Intent `new-transcript`.
6. WHILE the Help_Dialog or the Presentation_Surface is open, THE Side_Switch SHALL be unreachable (inert with the App_Frame), and WHEN either closes, THE Side_View SHALL be the one shown before it opened.
7. WHEN Presenter_Mode closes in the Medium_Layout, THE SceneBeat SHALL return focus to the Present_Button in the Main_Column, as presenter-mode criterion 8.4 requires.
8. WHILE a Render_Job is running, THE Side_Switch SHALL stay enabled, so that the user can read the transcript or the scene list during the render.

### Requirement 11: Medium Layout Sizes

**User Story:** As a creator on a 1024-pixel screen, I want a preview several times larger than today with every control in view, so that the medium layout is comfortable to use.

#### Acceptance Criteria

1. WHILE the Layout_Viewport is 1024x700 under the Reference_Conditions, THE Player SHALL show a 16:9 Stage_Frame at least 544 CSS px wide and 306 CSS px tall, and a Stage_Frame at least 306 CSS px tall for 9:16, 1:1, and 4:5.
2. WHILE the Layout_Viewport is 1024x768 or 1080x802 under the Reference_Conditions, THE Player SHALL show a 16:9 Stage_Frame at least 544 CSS px wide, and a Stage_Frame at least 340 CSS px tall for 9:16, 1:1, and 4:5.
3. WHILE the Layout_Viewport is 768x1024 under the Reference_Conditions, THE Player SHALL show a 16:9 Stage_Frame at least 330 CSS px wide.
4. WHILE the Layout_Viewport is any Medium_Layout Reference_Viewport under the Reference_Conditions, THE Preview_Panel SHALL show the Preview_Header, the Stage_Frame, the progress bar, and the Transport_Row without scrolling, and THE Download_Panel SHALL show the whole Download_Bar without scrolling.
5. WHILE the Layout_Viewport is any Medium_Layout Reference_Viewport under the Reference_Conditions and the Side_View is the Transcript_Panel, THE Transcript_Panel SHALL show the textarea, the "Load sample" and "Clear" buttons, and the "Saved on this device only" note without scrolling and unclipped.
6. WHILE the Layout_Viewport is 1024x700 under the Reference_Conditions and the Side_View is the Scenes_Panel, THE Storyboard_List Scroll_Region SHALL be at least 400 CSS px tall.
7. WHILE the Layout_Mode is `medium` and the Stage_Region is shorter than Min_Stage_Height, THE Preview_Panel SHALL scroll as a Scroll_Region, as app-layout criterion 7.3 defines.

### Requirement 12: Compact Ratio Picker

**User Story:** As a creator on a tablet or phone, I want the video shape choice in one short row, so that it doesn't take the space of the preview.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `medium` or `compact`, THE Aspect_Ratio_Selector SHALL show the Compact_Ratio_Picker: four Ratio_Buttons in the order 16:9, 9:16, 1:1, 4:5, each with its shape icon and its ratio label visible and no visible Ratio_Kind or Ratio_Platforms.
2. WHILE the Layout_Mode is `wide`, THE Aspect_Ratio_Selector SHALL keep the Ratio_Option cards of app-layout Requirement 16.
3. THE Compact_Ratio_Picker SHALL keep the "Video shape" group name (visible or visually hidden), the radio values, and the accessible name of each option ("label hint", for example "16:9 Landscape · YouTube"), and SHALL give each Ratio_Button the tooltip (`title` attribute) "label hint".
4. THE Compact_Ratio_Picker SHALL show its four Ratio_Buttons in one row at most 52 CSS px tall at every Layout_Viewport width of at least 360 CSS px, and at 320 CSS px SHALL keep all four Ratio_Buttons fully visible and unclipped, in one or two rows.
5. THE Compact_Ratio_Picker SHALL mark the chosen Aspect_Ratio as checked for assistive technology and SHALL show it with a visible difference other than colour alone.
6. WHILE a Render_Job is running, THE Compact_Ratio_Picker SHALL be disabled, as edit-export criterion 15.3 requires for the Aspect_Ratio_Selector.
7. THE Compact_Ratio_Picker SHALL derive its labels, hints, and shapes from `ASPECT_RATIOS` in `src/core/aspectRatio.ts`, so that that module stays unchanged.

### Requirement 13: Preview Arrangement in Medium and Compact

**User Story:** As a creator, I want the preview controls packed tightly around the stage, so that the stage gets every spare pixel and there are no empty bands.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `medium` or `compact` and the Preview_Panel content box is at least 34rem (544 CSS px at the Default_Text_Size) wide, THE Preview_Header SHALL show the step heading, the scene count, and the Compact_Ratio_Picker on one row.
2. WHILE the Layout_Mode is `medium` or `compact` and the Preview_Panel content box is narrower than 34rem, THE Preview_Header SHALL show the step heading and the scene count on one row and the Compact_Ratio_Picker on the next row.
3. WHILE the Layout_Mode is `medium` or `compact`, THE Preview_Panel SHALL keep the Preview_Header and the Stage_Group adjacent, with at most 16 CSS px between the Preview_Header and the Stage_Frame, between the Stage_Frame and the progress bar, and between the progress bar and the Transport_Row, and SHALL place any height left over below the Transport_Row.
4. WHILE the Layout_Mode is `medium` or `compact`, THE Player SHALL centre the Stage_Frame horizontally in the Stage_Region and SHALL size it with the Stage_Fitter from the Stage_Region width and the height left for the Stage_Frame, as app-layout criteria 7.1 to 7.5 define.
5. WHILE the Layout_Mode is `wide`, THE Player SHALL keep the Stage_Frame centred horizontally and vertically in the Stage_Region, as app-layout criterion 7.7 defines.
6. WHILE the Layout_Viewport is 390x844 under the Reference_Conditions with a Coarse_Pointer and the Preview_Panel is the Active_Panel, THE vertical distance from the top of the Preview_Panel content box to the top of the Stage_Frame SHALL be at most 120 CSS px for every Aspect_Ratio.
7. THE Player SHALL keep painting the stage with the Scene_Painter and the Stage_Fitter output, so that the Preview frames and the exported video frames stay identical, as scene-visuals Requirement 17 defines.

### Requirement 14: Transport Row

**User Story:** As a creator on a phone, I want all playback controls and Present in one row, so that the stage gets the height of the second row.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `compact` or `medium` and the Layout_Viewport width is at least 360 CSS px, THE Transport_Row SHALL show Previous, Play or Pause, Next, the position label, and the Present_Button on one row, in that order.
2. WHILE the Layout_Viewport width is less than 360 CSS px, THE Transport_Row SHALL keep every control fully visible and unclipped, in one or two rows.
3. WHERE the Player is at least 22rem (352 CSS px at the Default_Text_Size) wide, THE Present_Button SHALL show its presentation icon and the visible text "Present"; WHERE the Player is narrower than 22rem, THE Present_Button SHALL show only its presentation icon.
4. THE Present_Button SHALL keep the accessible name "Present full screen" in every Layout_Mode and SHALL show the tooltip (`title` attribute) "Present".
5. THE Transport_Row SHALL keep the accessible names, tooltips, and disabled rules of the Previous, Play or Pause, and Next controls and of the Present_Button (MVP Requirement 5, presenter-mode criteria 1.2 to 1.6), and the polite live region of the position label.
6. WHILE the Transport_Row is on one row, THE Transport_Row SHALL be at most 56 CSS px tall.
7. WHILE the Layout_Mode is `wide`, THE Transport_Row SHALL keep its current arrangement: the three transport controls centred and the position label and the Present_Button with its visible text at the right end.

### Requirement 15: Tab Bar Icons

**User Story:** As a creator on a phone, I want icons on the tabs, so that I can find a panel at a glance.

#### Acceptance Criteria

1. THE Tab_Bar SHALL show in each tab its Tab_Icon above its visible label "Transcript", "Preview", "Scenes", or "Download".
2. THE Tab_Icons SHALL be inline SVG with `aria-hidden="true"`, so that each tab's accessible name stays its label text (plus the percentage and the "New result" marker of the Download tab).
3. THE Tab_Bar SHALL keep its height of 60 CSS px plus the bottom safe-area inset (`--sb-tabbar-h`) and tabs of at least 44 by 44 CSS px.
4. WHILE a Render_Job is in progress and the Download_Panel is not the Active_Panel, THE "Download" tab SHALL show the render percentage, as app-layout criterion 5.11 defines.
5. WHEN a Render_Job ends while the Download_Panel is not the Active_Panel, THE "Download" tab SHALL show the "New result" marker until the Download_Panel becomes the Active_Panel, as app-layout criterion 5.12 defines.
6. THE Tab_Bar SHALL keep its roles, keyboard behaviour, and selected-tab marking of app-layout criteria 5.3 to 5.5.
7. THE Tab_Icon of the selected tab SHALL use the colour of the selected tab label, and every Tab_Icon SHALL have a contrast ratio of at least 3:1 against the Tab_Bar background.

### Requirement 16: Accessibility and Large Text

**User Story:** As a creator who uses a keyboard, a screen reader, touch, or large text, I want the smaller controls to stay easy to use, so that saving space never costs me access.

#### Acceptance Criteria

1. THE SceneBeat SHALL give every icon-only control added or changed by this spec (the Format_Toggles, the Ratio_Buttons, and the icon-only Present_Button) an accessible name and a visible tooltip (`title` attribute).
2. WHILE the primary pointer is a Coarse_Pointer, THE Format_Toggles, the Subtitle_Switch segments, the Download_Button, the Cancel control, the Ratio_Buttons, the Side_Switch options, the Transport_Row controls, and the Tab_Bar tabs SHALL each have a target of at least 44 by 44 CSS px.
3. WHILE the primary pointer is a Fine_Pointer, THE controls of criterion 16.2 SHALL each have a target of at least 32 by 32 CSS px.
4. THE controls of criterion 16.2 SHALL be operable with the keyboard alone and SHALL show the existing `:focus-visible` outline uncut by the edges of their Panel or Scroll_Region.
5. THE icons of the controls of criterion 16.2 SHALL have a contrast ratio of at least 3:1, and their text SHALL have a contrast ratio of at least 4.5:1, against their background in the normal, hover, checked, and selected states.
6. WHEN the root font size is 200% of the Default_Text_Size, THE SceneBeat SHALL keep every control and text of the Download_Bar, the Side_Switch, the Compact_Ratio_Picker, the Transport_Row, and the Tab_Bar reachable by scrolling within Scroll_Regions, with no horizontal scrolling and the Root_Scroll_Offset at 0, as app-layout criterion 11.2 defines.
7. THE SceneBeat SHALL size the text and the spacing of the Download_Bar, the Side_Switch, the Compact_Ratio_Picker, and the Transport_Row in `rem` or `em`, so that they follow the browser text size.
8. THE icons added by this spec SHALL be inline SVG components in `src/components/icons.tsx` with `aria-hidden="true"` and `currentColor` strokes or fills, and SHALL add no file, font, or URL to the build output.

### Requirement 17: Help Guide Stays Accurate

**User Story:** As a reader of the in-app guide, I want the guide to describe the new layout and the new Download controls, so that the words and pictures match the screen.

#### Acceptance Criteria

1. THE Guide_Content `getting-started` Guide_Section SHALL describe the Medium_Layout as the Preview with Download below it and a side column that switches between Transcript and Scenes with the "Transcript" and "Scenes" switch, and SHALL keep the descriptions of the Wide_Layout and the Compact_Layout true.
2. THE Guide_Content `exporting` Guide_Section SHALL describe choosing a file type with the Video, Subtitles, and Storyboard (JSON) buttons, the Choice_Line, the "SRT" and "VTT" switch, and the Render_Row, using the UI names exactly as the Download_Bar shows them or names them for assistive technology.
3. THE Guide_Content `video-shapes` Guide_Section SHALL state that on smaller screens the video shapes are small buttons whose tooltip names the use of each shape.
4. THE Guide_Content `keyboard-shortcuts` Guide_Section SHALL list the Side_Switch keys (Left Arrow and Right Arrow for the other option, Home and End for the first and last option), so that help-guide criterion 7.11 keeps listing every keyboard action.
5. THE Guide_Content `presenting` Guide_Section SHALL state that on small screens the Present button shows only its icon.
6. THE Guide_Content SHALL keep passing the Guide_Checker and the existing guide tests, including the test that every UI name the Guide_Content cites exists in `src/`.
7. THE `download-panel` Guide_Image SHALL show the Download_Bar of the Wide_Layout (a crop of the Download_Panel), and its alt text and caption in the Guide_Image_Definition SHALL describe the Format_Toggles, the Choice_Line, and the Download_Button.
8. THE Guide_Image_Set SHALL be re-rendered with `pnpm render:screenshots --set guide` from a Production_Build that includes this spec, SHALL keep its eight file names, and SHALL keep passing the Guide_Image rules (each PNG of its defined size, at most 512 KiB, at most 2 MiB for the set), with the sizes in the Guide_Image_Definition updated where a crop changes.

### Requirement 18: Install Showcase Stays Accurate

**User Story:** As someone installing SceneBeat, I want the store-style screenshots to show the app as it looks now, so that the install dialog doesn't promise an old interface.

#### Acceptance Criteria

1. THE Showcase_Set SHALL be re-rendered with `pnpm render:screenshots --set showcase` from a Production_Build that includes this spec, keeping its seven file names, sizes, and the install-showcase screenshot rules.
2. THE Showcase_Definition SHALL keep a label, Headline, and Subline for each Showcase screenshot that describe what the new capture shows; the label of `wide-4-export` SHALL describe the Download_Bar instead of option cards where it names the controls.
3. THE Showcase_Definition SHALL give the `narrow-3-offline` screenshot (N3) an App_State that captures the Compact_Layout with the Scenes_Panel as the Active_Panel instead of the Download_Panel, SHALL keep its file name `narrow-3-offline`, and SHALL replace its label with one that describes the Scenes_Panel capture.
4. THE Showcase_Definition SHALL keep the Headline and Subline of `narrow-3-offline` about working offline and keeping the transcript and edits on the device, changing their text only where the install-showcase text-fit check fails or the text no longer matches the capture.
5. THE Showcase_Set and the Guide_Image_Set SHALL be committed together with the source change of this spec, so that `pnpm check:pwa` passes on the Production_Build.

### Requirement 19: Tests, Documentation, and Manual Check

**User Story:** As the maintainer, I want tests and docs that pin the new layout, so that a later change cannot bring back the cramped medium layout or the tall Download step.

#### Acceptance Criteria

1. THE Project_Repository SHALL contain component tests (React Testing Library, fake `LayoutDeps`) for: the Download_Bar Format_Toggle names, descriptions, tooltips, and checked state; the Subtitle_Switch names and its absence when Subtitles is not chosen; each Choice_Line text of Requirement 4; the Render_Row content during a fake Render_Job; the Side_Switch roles, keys, and roving `tabIndex` in the Medium_Layout and its absence in the other Layout_Modes; the Hidden_Side_Panel being inert and `aria-hidden` while mounted; an open Inline_Editor and its draft surviving a Side_Switch change; the Compact_Ratio_Picker names and tooltips in the Medium_Layout and the Compact_Layout and the Ratio_Option cards in the Wide_Layout; the icon-only Present_Button name and tooltip; and the Tab_Bar icons with unchanged accessible names.
2. THE Project_Repository SHALL contain CSS rule tests (with `tests/cssRules.ts`) for: the Medium_Layout column template with the 340 CSS px Side_Column; the Medium_Layout Download_Panel limit built from the Download_Minimum and 40%; the absence of Layout_Mode breakpoint numbers in media and container queries; and the Coarse_Pointer 44 CSS px target rules of criterion 16.2.
3. THE Project_Repository SHALL contain WebMCP tests (with `tests/manualModelContext.ts`) showing that `select_scene` and `set_scene_text` give the same results in the Medium_Layout with either Side_View and change neither the Side_View nor keyboard focus.
4. THE Project_Repository SHALL implement each correctness property chosen in the design as one fast-check property test file `tests/properties/pNN-<name>.property.test.ts` with at least 100 runs, numbered from P119, each carrying the comment `Feature: scenebeat-compact-layout, Property N: <text>` and its `**Validates: Requirements X.Y**` line.
5. THE SceneBeat test suite SHALL keep passing every existing test, with changes limited to the selectors and layout expectations that this spec replaces (Requirement 20).
6. THE design SHALL document a manual Chrome check that measures, at every Reference_Viewport, the sizes of Requirements 6, 11, 12, 13, and 14, and covers a Coarse_Pointer (device emulation), 200% text size, reduced motion, VoiceOver or NVDA on the Side_Switch and the Format_Toggles, and keyboard-only use.
7. THE Project_Repository SHALL update the steering files: in `product.md`, the layout description of item 8 (the preview-first Medium_Layout with the Side_Switch, the Download_Bar, the Compact_Ratio_Picker, the one-row Transport_Row, and the Tab_Bar icons) and the scope lines of this spec; in `tech.md`, the property numbering (P119 onward for `scenebeat-compact-layout`) and the next free number; in `structure.md`, this spec's directory, the changed components and modules, and the new tests.
8. THE Project_Repository SHALL update `README.md` where it describes the layouts, the Download panel, or the video shape picker, and its manual check list.

### Requirement 20: Scope and Replaced Criteria

**User Story:** As the maintainer, I want the scope and the replaced criteria written down, so that this change stays a layout change and earlier specs stay readable.

#### Acceptance Criteria

1. THE SceneBeat SHALL keep every feature, text, control, and notice of the earlier specs, and SHALL change only where, at what size, and in what visual form they are shown, plus the Side_Switch of Requirement 8 and the Choice_Line texts of Requirement 4.
2. THE SceneBeat SHALL leave unchanged: the Layout_Selector and its breakpoint numbers; the content, MIME types, and file names of every export; Saved_Work and its format; the Storyboard JSON; the Agent_Tool names, input schemas, and results; the Web_App_Manifest; the Service_Worker and its Precache rules; the Scene_Painter and the stage rendering; Presenter_Mode behaviour; and the `dependencies` of `package.json` (only `react` and `react-dom`).
3. THE SceneBeat requirements of this spec SHALL replace these criteria of earlier specs, and the design SHALL record the replacement in each affected test: app-layout criteria 4.2, 4.3, 4.4, and the Medium_Layout part of 4.7 (by Requirement 7); the Medium_Layout part of 4.5 ("every Panel visible") (by criteria 7.5 and 7.6); 4.10 (the stacked format options, by Requirement 2); the Medium_Layout tab order of 10.6 (by criterion 7.8); 7.7 in the Medium_Layout and the Compact_Layout (by criterion 13.4); Requirement 15 (by Requirement 11); criteria 16.1, 16.2, and 16.5 in the Medium_Layout and the Compact_Layout (by Requirement 12); the visual form, but not the labels and descriptions, of edit-export criteria 9.1, 9.2, and 9.4 (by Requirements 3 and 4); the visible text "Present" of presenter-mode criterion 1.1 below a Player width of 22rem (by criterion 14.3); and help-guide criterion 9.1 for the `exporting` figure (by criterion 17.7); and the N3 App_State ("Compact_Layout, Download tab") of install-showcase criterion 2.2 (by criterion 18.3).
4. THE SceneBeat scope of this spec SHALL exclude: new features; user-resizable split panes; persisting the Side_View, the Active_Panel, or any layout choice; a light theme; changes to the Layout_Mode breakpoints; changes to the Scene_Row design beyond the height the Storyboard_List is given; changes to the Player stage rendering or the Scene_Painter; automatic scrolling of the Storyboard_List to follow the playing Scene; showing both the Transcript_Panel and the Scenes_Panel at once in the Medium_Layout; and changes to the Help_Dialog layout, the Presentation_Surface, or the Presenter_Controls.

## Candidate Correctness Properties

Numbering starts at P119, the next free number. The design chooses the final list and the pure functions that carry them.

- **P119: Side_View model.** For any start transcript and any sequence of Panel_State events (Side_Switch choice, tab activated, launch intent applied, scene selected, focus moved into a Panel, render progress, render ended, Layout_Mode changed with or without a focused Panel), the reducer reports exactly one Side_View, equal to a reference model of criteria 9.1 to 9.8, and its Active_Panel and "New result" results equal those of the reducer without the Side_View events (app-layout criterion 5.13 still holds). Validates 9.1 to 9.10.
- **P120: Panel visibility.** For any Panel_State, the derived set of visible Panels is all four in the Wide_Layout, exactly the Side_View plus the Preview_Panel and the Download_Panel in the Medium_Layout, and exactly the Active_Panel in the Compact_Layout; the Download_Panel counts as visible for the "New result" rule exactly when it is in that set. Validates 7.5, 7.6, 9.11.

The other criteria are component, CSS rule, or smoke tests over fixed data, or measured in the manual check of criterion 19.6. The Choice_Line texts (Requirement 4) are example tests over a few Storyboards; the plural rule is the only input variation.

## Decisions

The project owner chose these; the requirements above already follow them.

1. **Importance order.** Preview, then the scene list, then the transcript input, then the downloads (Introduction).
2. **Compact Download panel in every layout.** One row of three icon Format_Toggles with accessible names and tooltips, one Choice_Line, a small SRT | VTT switch while Subtitles is chosen, one primary Download_Button, progress and Cancel on one row during a render, and the notices kept (Requirements 2 to 5). Target about 130 CSS px; the stated upper bound is 136 CSS px with a Fine_Pointer (criterion 6.1). The freed height goes to the Scenes_Panel in the Wide_Layout (criteria 6.4 to 6.6).
3. **Preview-first Medium_Layout.** A fixed-width Side_Column with a "Transcript | Scenes" switch that shows one at a time at full column height; the Main_Column holds the Player with the Download_Panel below (Requirement 7).
4. **Compact_Ratio_Picker in medium and compact.** One row of four small buttons with the shape icon and the ratio label, the use hint in the accessible name and tooltip (Requirement 12).
5. **Phone details.** One Transport_Row with Present, Tab_Icons next to the labels, and the Download tab percentage and "New result" marker kept (Requirements 14 and 15).
6. **Constraints.** Same breakpoints, single screen, no change to exports, Saved_Work, Storyboard JSON, Agent_Tools, manifest, Service_Worker, Scene_Painter, or Presenter_Mode, no new runtime dependency, inline SVG icons (Requirements 1, 16, and 20).
7. **Follow-on updates in scope.** The Showcase_Set and the Guide_Image_Set re-rendered, the Help guide text, `README.md`, and the steering files (Requirements 17 to 19).

### Choices made in this document

The request left these open; the owner confirmed items 1 and 3 in review (see "Resolved questions") and can change the others during review.

1. **Side_Column width 340 CSS px** (the request said about 360; confirmed in review). At 1024 CSS px a 360 CSS px column leaves the Preview_Panel about 574 CSS px of content width, so a 16:9 stage could not reach the roughly 600 CSS px asked for; 340 leaves about 594 (criterion 7.2). The Scenes_Panel at 340 CSS px puts the Row_Actions of the Current_Scene on the second line of its row, as the Wide_Layout already does at 1280.
2. **Stage minimum at 1024x700: 544x306 CSS px** (the request said roughly 600x340). The Panel area at 700 CSS px tall is about 628 CSS px; after the 136 CSS px Download_Bar, the gap, the Preview_Header, the progress bar, and the Transport_Row, about 306 to 330 CSS px remain for the stage. The bound is the measurable floor; the design aims higher (criterion 11.1).
3. **Side_View default: Scenes when there is a transcript, Transcript when it is empty** (confirmed in review), the same blank-transcript test as the compact start Panel (app-layout criterion 5.7). With a transcript, the Preview already shows the result and the scene list is the next most important view (criterion 9.1). `load-sample` and `share` show Scenes; `new-transcript` shows Transcript (criteria 9.2, 9.3).
4. **One remembered side.** The Compact_Layout Tab_Bar and the Side_Switch share the last choice between Transcript and Scenes, so a rotation or window resize keeps the view the user picked (criteria 9.5 to 9.7).
5. **Hidden side stays mounted, like hidden tabs.** Switching away from an open Inline_Editor keeps it open and the Editing_Session active (criterion 10.1), instead of closing it or discarding the draft.
6. **Wide keeps the Ratio_Option cards.** The Wide_Layout Preview_Panel is width-limited for 16:9 and has room for the Ratio_Kind text, which helps first-time users; unifying would save about 24 CSS px only for portrait shapes (criterion 12.2).
7. **Format_Toggles are a radio group.** The toggles keep radio semantics ("What do you want to download?") so that the arrow keys, screen readers, and the existing tests behave as today; only the visual form changes (criteria 3.2, 3.5).
8. **Visible "SRT" and "VTT", full names for assistive technology** (criteria 3.7, 3.8), so that edit-export criterion 9.2 keeps its labels.
9. **Choice_Line texts** of Requirement 4 are new short strings; the long descriptions move to accessible descriptions and tooltips.
10. **Icon-only Present below 22rem** of Player width, so that the five transport items fit on one row on 360 to 430 CSS px phones (criterion 14.3).
11. **Medium Download limit 40%** of the Main_Column instead of the Preview_Need formula, since the Download_Bar is far below the limit in normal use (criterion 7.4).
12. **The `download-panel` Guide_Image moves to the Wide_Layout**, because the Compact_Layout Download_Panel would now be mostly empty (criterion 17.7).

## Resolved Questions

The owner answered the four review questions with the recommended options; the criteria above follow these answers.

1. **Side_View default.** The Medium_Layout starts on the Scenes_Panel when the transcript is non-empty after trimming, and on the Transcript_Panel otherwise (criterion 9.1, unchanged from the draft).
2. **Side_Column width.** 340 CSS px, with the 16:9 stage minimum of 544x306 CSS px at 1024x700 (criteria 7.2 and 11.1, unchanged from the draft).
3. **`narrow-3-offline` showcase capture.** The N3 App_State captures the Compact_Layout Scenes_Panel instead of the Download_Panel, which would now be mostly empty. The file name stays `narrow-3-offline`; the label describes the new capture; the Headline and Subline stay about working offline and keeping the work on the device, with a copy change only where the text no longer fits or no longer matches (criteria 18.3 and 18.4, added).
4. **Side_Switch scene count.** The "Scenes" option shows no scene count (criterion 8.1, now explicit).
