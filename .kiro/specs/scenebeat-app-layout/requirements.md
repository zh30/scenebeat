# Requirements Document

## Introduction

This feature changes how SceneBeat lays out its screen so that it behaves like an app instead of a web page. SceneBeat becomes a single-screen interface: the root document never scrolls, the app fills exactly one viewport, and any content that does not fit scrolls inside its own region. It builds on `.kiro/specs/scenebeat-mvp/`, `.kiro/specs/scenebeat-edit-export/`, and `.kiro/specs/scenebeat-pwa/`; all requirements of those specs remain in force, except where this spec replaces a layout detail (listed in Requirement 14).

**Current state (the starting point).** `src/components/App.tsx` renders `.sb-app` with a header (brand, Install_UI, an `h1` title, and a tagline), a `.sb-main` grid (the transcript card, a column with the preview card and the download card, then a full-width "All scenes" card), a footer, the Notice_Area, and the Replace_Confirmation. In `src/styles/app.css`, `.sb-app` has `min-height: 100dvh` and grows with its content, so the page scrolls: the transcript textarea has `min-height: 320px` and a vertical resize handle, the scene list has its own `max-height` (420 px or 560 px), the Player screen is sized from its width and capped at `min(62vh, 640px)`, and the layout switches to one column below 900 px. `overscroll-behavior: none` is set on the root only in Standalone_Mode.

**What changes.** The root document (`html`, `body`, `#root`) gets a fixed size equal to the viewport and never scrolls in any display mode. The app arranges the existing sections as Panels inside one App_Frame: several Panels side by side on wide screens, and one Panel at a time with a Tab_Bar on small screens. The Player stage scales to fit both the width and the height of its region.

**What does not change.** No feature, core logic, storyboard, subtitle, video, or Saved_Work behaviour changes. Every existing control, text, and notice stays available. Exports are byte-identical for the same input.

**Testable pure logic.** The following areas are pure and deterministic and are the targets of correctness properties in the design (property numbering continues from P66): the Layout_Selector (viewport size to Layout_Mode), the Stage_Fitter (region size and Aspect_Ratio to stage size), the Panel_State reducer for the Compact_Layout, and the scroll offset that brings a focused element into view inside a Scroll_Region. Criteria that state a property over all inputs are marked with the property kind in parentheses.

**Decisions** taken with the user during review are listed at the end of this document.

## Glossary

- **SceneBeat**, **Transcript_Input**, **Player**, **Storyboard_List**, **Scene_Editor**, **Aspect_Ratio**, **Export_Panel**, **Render_Job**: As defined in the glossaries of the `scenebeat-mvp` and `scenebeat-edit-export` specs.
- **Standalone_Mode**, **Window_Controls_Overlay**, **Title_Bar_Region**, **Install_UI**, **Update_Prompt**, **Offline_Ready_Notice**, **Notice_Area**, **Replace_Confirmation**, **Editing_Session**, **Saved_Work**, **Launch_Intent**, **Deployment_Base**, **Production_Build**, **App_Shell**, **iOS_Safari**: As defined in the glossary of the `scenebeat-pwa` spec.
- **Root_Document**: The `html` element, the `body` element, and the `#root` element of the HTML entry page.
- **Root_Scroll_Offset**: The horizontal and vertical scroll position of the Root_Document, read as `document.scrollingElement.scrollLeft` and `scrollTop` (and `window.scrollX`, `window.scrollY`).
- **Layout_Viewport**: The browser's layout viewport, whose size in CSS pixels is `window.innerWidth` by `window.innerHeight`.
- **Visual_Viewport**: The part of the Layout_Viewport that is visible on screen, reported by `window.visualViewport`; it shrinks when the On_Screen_Keyboard opens on some browsers.
- **Safe_Area_Insets**: The `env(safe-area-inset-top|right|bottom|left)` values.
- **App_Frame**: The SceneBeat element that contains all visible app content (`.sb-app` today). Its size equals the Visible_Area.
- **Visible_Area**: The Visual_Viewport minus the Safe_Area_Insets, and, in Window_Controls_Overlay, minus the title bar area.
- **App_Bar**: The fixed top row of the App_Frame that shows the SceneBeat brand mark, the name "SceneBeat", and the Install_UI. In Window_Controls_Overlay the App_Bar is the Title_Bar_Region.
- **Panel**: One of the four content regions of the App_Frame: the Transcript_Panel, the Preview_Panel, the Scenes_Panel, and the Download_Panel.
- **Transcript_Panel**: The Panel holding step 1, "Paste your transcript": the intro text (title and tagline), the Transcript_Input with its textarea, hint, "Load sample" and "Clear" buttons, and the "Saved on this device only" note.
- **Preview_Panel**: The Panel holding step 2, "Watch the preview": the scene count, the Aspect_Ratio picker, and the Player.
- **Scenes_Panel**: The Panel holding "All scenes": the per-template counts and the Storyboard_List with its Scene_Editors.
- **Download_Panel**: The Panel holding step 3, "Download": the Export_Panel, including render progress and export notices.
- **Scroll_Region**: An element inside the App_Frame that scrolls its own content vertically when the content is taller than the element.
- **Stage_Region**: The area of the Preview_Panel that remains for the Player screen after the Aspect_Ratio picker, the progress bar, and the playback controls are laid out.
- **Stage_Frame**: The Player screen element (`.sb-player__screen`) that shows the scaled stage in the chosen Aspect_Ratio.
- **Min_Stage_Height**: 120 CSS pixels, the smallest height the Stage_Frame is given.
- **Layout_Mode**: One of `wide`, `medium`, or `compact`, chosen from the Layout_Viewport size.
- **Wide_Layout**: The Layout_Mode `wide`, in which all four Panels are visible in three columns.
- **Medium_Layout**: The Layout_Mode `medium`, in which all four Panels are visible in two columns.
- **Compact_Layout**: The Layout_Mode `compact`, in which one Panel is visible at a time and the Tab_Bar switches between Panels.
- **Layout_Selector**: The pure SceneBeat module that maps a Layout_Viewport width and height to a Layout_Mode.
- **Stage_Fitter**: The pure SceneBeat module that maps a Stage_Region width and height and an Aspect_Ratio to the width and height of the Stage_Frame.
- **Tab_Bar**: The row of four tabs, "Transcript", "Preview", "Scenes", and "Download", shown at the bottom of the App_Frame in the Compact_Layout.
- **Active_Panel**: In the Compact_Layout, the one Panel that is visible.
- **Panel_State**: The pure SceneBeat module (a reducer) that computes the Active_Panel and the Download tab marker from user and app events.
- **On_Screen_Keyboard**: The software keyboard of a touch device. It is open when a text field has focus and the Visual_Viewport height is at least 120 CSS pixels smaller than the Layout_Viewport height.
- **Overlay**: An element drawn above the App_Frame without taking part in its layout: the Notice_Area (Update_Prompt, Offline_Ready_Notice, storage notices) and the Replace_Confirmation.
- **Preview_Need**: The height the Preview_Panel needs to show its step heading, the Aspect_Ratio picker, a Stage_Frame 240 CSS pixels tall, the progress bar, and the playback controls without scrolling. At the default root font size it is about 520 CSS pixels with the one-row Aspect_Ratio picker of Requirement 16.
- **Transcript_Need**: The height the Transcript_Panel needs to show its whole content (intro, step heading, a 120-pixel textarea, saved note, hint, "Load sample", "Clear", and footer) without scrolling. Measured in Chrome at about 461 CSS pixels at the default root font size.
- **Scenes_Minimum**: 13rem (208 CSS pixels at the default root font size): the Scenes_Panel padding, the "All scenes" heading line, the per-template counts, and a 120-pixel Storyboard_List.
- **Download_Minimum**: 10rem (160 CSS pixels at the default root font size), the smallest height the Download_Panel is given in the Wide_Layout and the Medium_Layout.
- **Ratio_Option**: One option of the Aspect_Ratio picker ("Video shape"): a radio input with the shape preview, the Aspect_Ratio label (for example "16:9"), and the hint from `ASPECT_RATIOS` in `src/core/aspectRatio.ts`.
- **Ratio_Kind**: The part of a Ratio_Option hint before " · ", or the whole hint when it has no " · ": "Landscape", "Portrait", "Square", "Portrait post".
- **Ratio_Platforms**: The part of a Ratio_Option hint from " · " on, for example " · YouTube"; "Square" has none.

## Requirements

### Requirement 1: Root Document Never Scrolls

**User Story:** As a creator, I want SceneBeat to stay still like an app, so that the page never slides, bounces, or scrolls away from the controls I am using.

#### Acceptance Criteria

1. THE Root_Document SHALL have a width equal to the Layout_Viewport width and a height equal to the Layout_Viewport height in every display mode (browser tab, Standalone_Mode, Window_Controls_Overlay).
2. THE Root_Document SHALL keep the Root_Scroll_Offset at 0 horizontally and 0 vertically in every Layout_Mode and every display mode.
3. THE Root_Document SHALL clip any content that extends past the Layout_Viewport, so that no root scrollbar appears in either direction.
4. THE SceneBeat styles SHALL set `overscroll-behavior: none` on the Root_Document in every display mode, including a browser tab, so that pull-to-refresh, overscroll bounce, and scroll chaining to the root are off. (This replaces criterion 10.4 of the `scenebeat-pwa` spec.)
5. WHEN a user scrolls with a wheel, trackpad, touch drag, or keyboard (Space, Page Up, Page Down, Home, End, arrow keys) outside every Scroll_Region, THE Root_Scroll_Offset SHALL stay at 0.
6. WHEN a Scroll_Region reaches the start or end of its content during a scroll gesture, THE Scroll_Region SHALL keep the gesture inside the Scroll_Region and THE Root_Scroll_Offset SHALL stay at 0.
7. IF the Root_Scroll_Offset becomes non-zero for any reason (for example a browser focus scroll or `scrollIntoView`), THEN SceneBeat SHALL reset the Root_Scroll_Offset to 0 within one animation frame.
8. THE error screen of the top-level error boundary SHALL fit the Visible_Area and SHALL scroll inside its own Scroll_Region when its content is taller than the Visible_Area.

### Requirement 2: App Frame Fills One Screen

**User Story:** As a creator on any device, I want SceneBeat to fill exactly my screen, so that it looks like a native app with every control in view.

#### Acceptance Criteria

1. THE App_Frame SHALL have a height equal to the Visible_Area height, using dynamic viewport units (`100dvh`) with `100vh` as the fallback for browsers without dynamic viewport units.
2. THE App_Frame SHALL keep its content clear of the Safe_Area_Insets on all four sides, so that no control sits under a notch, rounded corner, or home indicator.
3. THE App_Frame SHALL have a width equal to the Layout_Viewport width; WHILE the Layout_Mode is `wide`, THE Panels SHALL fill the App_Frame width inside its padding and the Safe_Area_Insets, with no maximum content width. (Amended for the full-width Wide_Layout: the Panels were centred with a maximum content width of 1600 CSS pixels. The `medium` and `compact` layouts keep their existing width rules.)
4. THE App_Frame SHALL show the App_Bar at its top edge in every Layout_Mode, with the SceneBeat brand mark, the name "SceneBeat", and the Install_UI.
5. THE App_Bar SHALL have a height of at most 56 CSS pixels outside Window_Controls_Overlay, and SHALL occupy the title bar area in Window_Controls_Overlay as defined by Requirement 11 of the `scenebeat-pwa` spec.
6. WHILE the Install_UI shows the iOS_Safari Add to Home Screen instructions, THE App_Frame SHALL show the instructions in a row directly below the App_Bar and SHALL reduce the height given to the Panels by the height of that row.
7. THE Transcript_Panel SHALL show the header title "Turn a transcript into an animated storyboard." and the tagline above the Transcript_Input in every Layout_Mode (the arrangement used today in Window_Controls_Overlay).
8. THE HTML entry page SHALL expose exactly one level-1 heading with the text "Turn a transcript into an animated storyboard." in every Layout_Mode.
9. THE footer text "Made with Kiro for Kiroween 2026 · MIT licensed" SHALL appear at the end of the Transcript_Panel's scrollable content in every Layout_Mode.
10. WHEN the Layout_Viewport or the Visual_Viewport changes size (window resize, device rotation, browser toolbar showing or hiding), THE App_Frame SHALL resize to the new Visible_Area before the next frame is painted, without changing the Root_Scroll_Offset.

### Requirement 3: Layout Mode Selection

**User Story:** As a creator, I want the layout to use the space my screen has, so that I see as much as possible on a desktop and get a focused view on a phone.

#### Acceptance Criteria

1. WHEN the Layout_Viewport width is at least 1280 CSS pixels and the Layout_Viewport height is at least 560 CSS pixels, THE Layout_Selector SHALL return `wide`.
2. WHEN the Layout_Viewport width is at least 768 and less than 1280 CSS pixels and the Layout_Viewport height is at least 560 CSS pixels, THE Layout_Selector SHALL return `medium`.
3. WHEN the Layout_Viewport width is less than 768 CSS pixels or the Layout_Viewport height is less than 560 CSS pixels, THE Layout_Selector SHALL return `compact`.
4. FOR ALL non-negative Layout_Viewport widths and heights, THE Layout_Selector SHALL return exactly one Layout_Mode without throwing, and the result SHALL be monotonic: increasing the width or the height never moves the result from `wide` to `medium` or `compact`, or from `medium` to `compact` (invariant).
5. WHEN the Layout_Mode changes, THE SceneBeat app SHALL keep every piece of app state unchanged: the transcript text and its caret position, Scene_Overrides, an open Scene_Editor and its unsaved text, the Player position and playing state, the Aspect_Ratio, the export choices, and a Render_Job in progress.
6. WHEN the Layout_Mode changes while keyboard focus is inside a Panel, THE SceneBeat app SHALL keep keyboard focus on the same element, and WHEN the new Layout_Mode is `compact`, THE Panel_State SHALL make the Panel that contains the focused element the Active_Panel.

### Requirement 4: Wide and Medium Layouts

**User Story:** As a desktop creator, I want to see my transcript, the preview, the scene list, and the download options at once, so that I can edit and check results without switching views.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `wide`, THE App_Frame SHALL arrange the Panels in three columns below the App_Bar: the Transcript_Panel on the left, the Preview_Panel alone in the centre, and the Scenes_Panel above the Download_Panel on the right, with the centre column wider than each side column. (Amended for the full-height Preview: the Preview_Panel was above the Download_Panel in the centre and the Scenes_Panel had the whole right column; see "Amendment: Full-Height Preview in the Wide_Layout".)
2. WHILE the Layout_Mode is `medium`, THE App_Frame SHALL arrange the Panels in two columns below the App_Bar: the Transcript_Panel above the Scenes_Panel on the left, and the Preview_Panel above the Download_Panel on the right.
3. WHILE the Layout_Mode is `medium`, THE Download_Panel SHALL take the height of its content, limited to the larger of the Download_Minimum and the smaller of 50% of its column height and the column height left after the Preview_Need and the gap, and THE Preview_Panel SHALL take the remaining height of the column. (Amended after the manual Chrome check: the limit was 50% of the column, which left the Preview_Panel too short for its controls; see the Amendment section. Amended again for the full-height Preview: this criterion applied to the Wide_Layout too; criteria 4.11 and 4.12 now cover the Wide_Layout.)
4. WHILE the Layout_Mode is `medium`, THE Transcript_Panel SHALL take the larger of half the left column height (after the gap) and the smaller of the Transcript_Need and the left column height minus the Scenes_Minimum and the gap, and THE Scenes_Panel SHALL take the remaining height of the left column. (Amended: the two Panels each took 50%.)
5. WHILE the Layout_Mode is `wide` or `medium`, THE Tab_Bar SHALL be absent and every Panel SHALL be visible and reachable with the keyboard.
6. WHILE the Layout_Mode is `wide` or `medium`, THE sum of the App_Bar height, the Panel heights, and the gaps between them SHALL equal the Visible_Area height, so that the App_Frame ends at the bottom edge of the Visible_Area.
7. WHILE the Layout_Mode is `medium`, THE App_Frame SHALL give each of its two columns a width of at least 320 CSS pixels; WHILE the Layout_Mode is `wide`, THE App_Frame SHALL give the Transcript_Panel column a width from 320 to 360 CSS pixels, the Scenes_Panel column a width from 362 to 434 CSS pixels, and the centre column a width of at least 470 CSS pixels, SHALL share the width above the three minimums between the two side columns until each reaches its maximum, and SHALL give all remaining width to the centre column. (Amended twice. First: the minimums were 320, 440, and 320 and the proportion 1 : 1.5 : 1, then 320, 470, and 362 with the proportion 1 : 1.4 : 1.2. Second, for the full-width Wide_Layout: the side columns have fixed maximums and the centre column takes the rest. At the smallest `medium` width of 768 CSS pixels, two 320-pixel columns plus the frame padding and the column gap fit; at the smallest `wide` width of 1280 CSS pixels, 320 + 470 + 362 = 1152 CSS pixels of minimums fit in the 1192 CSS pixels left after the frame padding and the two column gaps. The 470-pixel centre minimum gives the Preview_Panel a content width of 428 CSS pixels, so Requirement 16.1 holds and a 16:9 Stage_Frame is 240 CSS pixels tall at 1280; the 362-pixel Scenes minimum gives the Scenes_Panel a content width of 320 CSS pixels.)
8. WHILE the Layout_Mode is `wide` and the Layout_Viewport is at least 1352 CSS pixels wide (for example 1366) at the default zoom and root font size, THE Storyboard_List SHALL be 384 CSS pixels wide inside its padding (the content box of `.sb-list__rows`, the Scene_List_Width, which is the Scenes_Panel column width minus 50 CSS pixels), so that the Row_Actions of an unedited Current_Scene share the first line of its row (scene-list Requirement 5.12); at 1280 CSS pixels wide the Scene_List_Width SHALL be 332 CSS pixels. At every `wide` width from 1280 CSS pixels, THE Preview_Panel content width SHALL be at least 26rem and the 16:9 Stage_Frame at least 240 CSS pixels tall, and THE Transcript_Panel column SHALL be at least 320 CSS pixels wide. (Amended for the full-width Wide_Layout: this criterion expected a Scene_List_Width of at least 424 CSS pixels from 1600 CSS pixels wide, so that the Row_Actions of an edited Current_Scene also share the first line. With the 434-pixel Scenes column maximum that width is never reached; in the Wide_Layout the Row_Actions of an edited Current_Scene use the second line of its row at every width.)
9. THE SceneBeat test suite SHALL verify, by reading `src/styles/app.css`, that the Wide_Layout column template of `.sb-panels` is `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)` and that the Wide_Layout rule of `.sb-panels` removes the 1600-pixel maximum width.
10. WHILE the Layout_Mode is `wide`, THE Download_Panel SHALL show its content (the format choice, the subtitle choice, the export details, and the export controls) at the width of the Download_Panel content box, with the three format options stacked in one column. (Amended for the full-height Preview. Added for the full-width Wide_Layout, this criterion capped the content at 45rem in the centre column and showed the three format options in one row; in the right column the Download_Panel content box is 340 to 392 CSS pixels wide, so the cap no longer applies.)
11. WHILE the Layout_Mode is `wide`, THE Download_Panel SHALL take the height of its content, limited to the larger of the Download_Minimum and the smaller of 60% of the Panel area height and the Panel area height minus the Scenes_Minimum and the gap, and THE Scenes_Panel SHALL take the remaining height of the right column. (Added for the full-height Preview.)
12. WHILE the Layout_Mode is `wide`, THE Preview_Panel SHALL take the full height of the Panel area, with no height limit taken from the Download_Panel or the Preview_Need. (Added for the full-height Preview.)
13. THE SceneBeat test suite SHALL verify, by reading `src/styles/app.css`, that the Wide_Layout rule of `.sb-panels` places the Preview_Panel in both rows of the centre column and the Download_Panel below the Scenes_Panel in the right column, that `.sb-column` is `display: contents` in the Wide_Layout, that the Wide_Layout Download row limit is built from the Download_Minimum, 60%, and the Scenes_Minimum, and that the Download_Panel height limit built from the Preview_Need applies only in the Medium_Layout. (Added for the full-height Preview.)

### Requirement 5: Compact Layout

**User Story:** As a creator on a phone, I want to see one step at a time at full size, so that each step is easy to read and use on a small screen.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `compact`, THE App_Frame SHALL show the App_Bar at the top, the Active_Panel in the space between, and the Tab_Bar at the bottom, above the bottom Safe_Area_Inset.
2. THE Tab_Bar SHALL show four tabs in this order: "Transcript", "Preview", "Scenes", "Download", each at least 44 CSS pixels tall and wide.
3. THE Tab_Bar SHALL expose the tabs with `role="tablist"` and `role="tab"`, SHALL mark the tab of the Active_Panel with `aria-selected="true"`, and SHALL give each Panel `role="tabpanel"` labelled by its tab.
4. WHEN the user activates a tab, THE Panel_State SHALL make the Panel of that tab the Active_Panel.
5. WHILE a tab in the Tab_Bar has keyboard focus, THE Tab_Bar SHALL move focus to the previous or next tab on Left Arrow or Right Arrow (wrapping at the ends), to the first tab on Home, and to the last tab on End, and SHALL activate the focused tab.
6. WHILE the Layout_Mode is `compact`, THE SceneBeat app SHALL hide every Panel other than the Active_Panel from view, from the accessibility tree, and from the tab order, and SHALL keep the hidden Panels mounted so that their state (open Scene_Editor, unsaved text, scroll position, render progress) is kept.
7. WHEN SceneBeat starts in the Compact_Layout, THE Panel_State SHALL make the Transcript_Panel the Active_Panel if the transcript is empty after trimming, and the Preview_Panel otherwise.
8. WHEN SceneBeat handles the Launch_Intent `new-transcript`, THE Panel_State SHALL make the Transcript_Panel the Active_Panel before keyboard focus moves to the Transcript_Input.
9. WHEN SceneBeat applies the Launch_Intent `load-sample` or `share`, THE Panel_State SHALL make the Preview_Panel the Active_Panel.
10. WHEN the user selects a scene in the Storyboard_List, THE Panel_State SHALL keep the Scenes_Panel as the Active_Panel.
11. WHILE a Render_Job is in progress and the Download_Panel is not the Active_Panel, THE "Download" tab SHALL show the render progress as a percentage next to its label.
12. WHEN a Render_Job completes, is cancelled, or fails while the Download_Panel is not the Active_Panel, THE "Download" tab SHALL show a marker with the accessible name "New result", and WHEN the Download_Panel becomes the Active_Panel, THE Panel_State SHALL remove the marker.
13. FOR ALL sequences of Panel_State events (tab activated, launch intent applied, scene selected, focus moved into a Panel, render progress, render ended, Layout_Mode changed), THE Panel_State SHALL report exactly one Active_Panel, and SHALL report the "New result" marker exactly when a render end has occurred and the Download_Panel has not been visible since the most recent render end, where the Download_Panel counts as visible while it is the Active_Panel in the Compact_Layout and at all times in the Wide_Layout and the Medium_Layout (invariant).
14. THE Panel_State SHALL keep the Active_Panel in memory only, so that the Saved_Work format of the `scenebeat-pwa` spec stays unchanged.

### Requirement 6: Scrolling Inside Regions

**User Story:** As a creator with a long transcript or many scenes, I want long content to scroll inside its own area, so that the rest of the app stays in place.

#### Acceptance Criteria

1. THE Transcript_Panel SHALL size the transcript textarea to fill the Panel height left after the step heading, the intro text, and the Transcript_Input footer (hint, "Load sample", "Clear", saved note), and the textarea SHALL scroll its own text when the text is taller than the textarea.
2. THE Transcript_Panel SHALL show the "Load sample" and "Clear" buttons in normal flow directly below the textarea, so that the buttons are visible without scrolling whenever the Transcript_Panel is tall enough for its content with a textarea of 120 CSS pixels.
3. THE transcript textarea SHALL have no manual resize handle, because the textarea height follows the Panel height.
4. IF the Transcript_Panel is shorter than the space its content needs with a textarea of 120 CSS pixels, THEN THE Transcript_Panel SHALL keep the textarea at 120 CSS pixels and SHALL scroll its whole content as one Scroll_Region.
5. THE Scenes_Panel SHALL keep the "All scenes" heading and the per-template counts fixed at its top, and the Storyboard_List rows SHALL fill the remaining Panel height and scroll as a Scroll_Region.
6. WHILE a Scene_Editor is open, THE Storyboard_List Scroll_Region SHALL scroll the Scene_Editor fields, buttons, and validation message so that each one can be brought into view.
7. THE Download_Panel SHALL scroll its content (format choice, subtitle format choice, download summary, Download button, render progress, Cancel button, and export notices) as a Scroll_Region when the content is taller than the Panel.
8. THE Preview_Panel SHALL scroll its content as a Scroll_Region only when the Stage_Region is smaller than Min_Stage_Height, as defined in Requirement 7.
9. THE SceneBeat layout SHALL make each Scroll_Region scroll only vertically, wrap or truncate its content to its width at all Layout_Viewport widths of 320 CSS pixels and more, and contain scroll chaining (`overscroll-behavior: contain`).
10. WHEN the content of a Scroll_Region is taller than the Scroll_Region, THE Scroll_Region SHALL show a scrollbar or the platform's scroll indicator.

### Requirement 7: Player Stage Fits Its Region

**User Story:** As a creator, I want the preview to be as large as my screen allows in every video shape, so that I can judge the scenes without scrolling.

#### Acceptance Criteria

1. THE Stage_Fitter SHALL return the largest width and height that have the proportion of the chosen Aspect_Ratio (16:9, 9:16, 1:1, or 4:5) and fit within the Stage_Region width and height.
2. FOR ALL Stage_Region widths and heights of at least 1 CSS pixel and all four Aspect_Ratios for which the largest fitting height is at least Min_Stage_Height, THE Stage_Fitter output SHALL have a width at most the Stage_Region width, a height at most the Stage_Region height, a width-to-height proportion within 1 CSS pixel of the Aspect_Ratio (the width differs from the height times the Aspect_Ratio by at most 1 CSS pixel), and either a width within 1 CSS pixel of the Stage_Region width or a height within 1 CSS pixel of the Stage_Region height (invariant).
3. IF the largest fitting Stage_Frame height is less than Min_Stage_Height, THEN THE Stage_Fitter SHALL return the width Min_Stage_Height times the Aspect_Ratio capped to the Stage_Region width, with the height that keeps the Aspect_Ratio proportion, and SHALL report that the Preview_Panel scrolls, and THE Preview_Panel SHALL scroll as a Scroll_Region.
4. THE Player SHALL size the Stage_Frame from the Stage_Fitter output and SHALL scale the stage to the Stage_Frame width as in the `scenebeat-edit-export` spec, so that the Player text layout stays identical to the video text layout.
5. WHEN the Aspect_Ratio changes, the Stage_Region changes size, or the Preview_Panel becomes visible, THE Player SHALL recompute the Stage_Frame size before the next frame is painted.
6. THE Preview_Panel SHALL keep the Aspect_Ratio picker, the progress bar, the playback controls, and the "current / total" position visible together with the Stage_Frame whenever the Stage_Region is at least Min_Stage_Height.
7. THE Player SHALL centre the Stage_Frame horizontally and vertically within the Stage_Region.

### Requirement 8: On-Screen Keyboard

**User Story:** As a creator on a phone, I want typing in the transcript or a scene editor to keep the field in view, so that the page is never left shifted after the keyboard closes.

#### Acceptance Criteria

1. WHILE the On_Screen_Keyboard is open, THE App_Frame SHALL fit the Visual_Viewport height, so that the focused text field and its Panel remain visible above the On_Screen_Keyboard.
2. WHILE the On_Screen_Keyboard is open and the Layout_Mode is `compact`, THE App_Frame SHALL hide the Tab_Bar, so that the Active_Panel gets the height the Tab_Bar used.
3. WHEN a text field receives focus and the On_Screen_Keyboard opens, THE Scroll_Region that contains the text field SHALL scroll the text field (and, for a textarea, the caret line) into view within that Scroll_Region.
4. WHEN the On_Screen_Keyboard closes, THE App_Frame SHALL return to the Visible_Area height, THE Tab_Bar SHALL reappear in the Compact_Layout, and THE Root_Scroll_Offset SHALL be 0.
5. THE text fields of SceneBeat SHALL keep a font size of at least 16 CSS pixels on coarse pointers, so that iOS Safari does not zoom the page when a field receives focus.

### Requirement 9: Overlays

**User Story:** As a creator, I want notices and dialogs to appear on top of the app, so that they never push the layout around or scroll the page.

#### Acceptance Criteria

1. THE Notice_Area SHALL be drawn as an Overlay above the App_Frame and SHALL leave the App_Frame size and the Panel sizes unchanged when a notice appears or disappears.
2. WHILE the Layout_Mode is `compact`, THE Notice_Area SHALL sit above the Tab_Bar, so that no notice covers a tab.
3. WHILE the Notice_Area shows at least one notice, THE SceneBeat layout SHALL give each Scroll_Region whose bottom edge is the bottom edge of the Panel area a bottom padding at least equal to the Notice_Area height, so that the last content of that Scroll_Region can scroll clear of the notices. (This replaces the bottom padding rule on `.sb-app` that exists today.)
4. WHILE the Replace_Confirmation is open, THE Root_Scroll_Offset SHALL stay at 0, the App_Frame SHALL keep its scroll positions, and the Replace_Confirmation SHALL scroll its own content when its content is taller than the Visible_Area minus 32 CSS pixels.
5. WHEN the Replace_Confirmation closes, THE SceneBeat app SHALL move keyboard focus to the Transcript_Input when the Launch_Intent `new-transcript` was applied, to the step heading of the Active_Panel when the element that had focus before the Replace_Confirmation opened is now in a hidden Panel, and to the element that had focus before the Replace_Confirmation opened otherwise.
6. THE Overlays SHALL keep the behaviour of the `scenebeat-pwa` spec: the Update_Prompt stays non-blocking, and every other SceneBeat control stays usable while a notice is visible.

### Requirement 10: Focus Stays in View Without Page Scroll

**User Story:** As a keyboard or screen reader user, I want the element I move to to be visible, so that I can always see where I am.

#### Acceptance Criteria

1. WHEN keyboard focus moves to an element inside a Scroll_Region, THE Scroll_Region SHALL scroll so that the focused element is fully visible within the Scroll_Region (or its top edge is visible when the element is taller than the Scroll_Region), and THE Root_Scroll_Offset SHALL stay at 0.
2. WHEN keyboard focus moves to an element inside a hidden Panel in the Compact_Layout (for example through a screen reader command or a launch action), THE Panel_State SHALL make that Panel the Active_Panel before the element is scrolled into view.
3. WHEN a Scene_Editor opens, THE Storyboard_List Scroll_Region SHALL scroll so that the Scene_Editor text field is visible.
4. WHEN a Scene_Editor shows a validation message, THE Storyboard_List Scroll_Region SHALL scroll so that the validation message is visible.
5. THE focused element SHALL show the existing `:focus-visible` outline uncut by the edges of its Scroll_Region.
6. THE tab order SHALL follow the step order in every Layout_Mode: in the Wide_Layout and the Medium_Layout the App_Bar, Transcript_Panel, Preview_Panel, Download_Panel, Scenes_Panel; in the Compact_Layout the App_Bar, the Active_Panel, then the Tab_Bar. (One document order for all Layout_Modes, so a Layout_Mode change never moves elements in the document and focus and scroll positions are kept. In the Medium_Layout and, since the full-height Preview amendment, in the Wide_Layout the tab order differs from the visual order: in the Wide_Layout focus moves from the Preview_Panel to the Download_Panel at the bottom of the right column, then up to the Scenes_Panel. The step order 1, 2, 3 is the meaningful order, so the document order stays.)

### Requirement 11: Accessibility, Zoom, and Large Text

**User Story:** As a creator who zooms in or uses large text, I want every control to stay reachable, so that the no-scroll layout never hides part of the app from me.

#### Acceptance Criteria

1. THE SceneBeat layout SHALL make every control and every piece of text reachable, either directly or by scrolling a Scroll_Region, at every Layout_Viewport size of at least 320 by 320 CSS pixels.
2. WHEN the browser zoom is 200% or the root font size is 200% of the default, THE SceneBeat layout SHALL keep every control and text reachable by scrolling within Scroll_Regions, without horizontal scrolling and with the Root_Scroll_Offset at 0.
3. IF the Visible_Area is smaller than the App_Bar, the Tab_Bar, and a Panel of 120 CSS pixels together, THEN THE App_Frame SHALL scroll as one Scroll_Region instead of clipping content, and THE Root_Scroll_Offset SHALL stay at 0.
4. THE SceneBeat layout SHALL keep pinch-zoom available (no `maximum-scale` or `user-scalable=no` in the viewport meta tag).
5. THE Panels SHALL each be exposed as a landmark or labelled region with the step heading as its accessible name, so that screen reader users can jump between Panels.
6. WHILE the user prefers reduced motion, THE Tab_Bar and the Panel switch SHALL change the Active_Panel without animation.

### Requirement 12: Deployment and Build

**User Story:** As the maintainer, I want the new layout to work wherever SceneBeat is deployed, so that the sub-path deployment and the PWA checks keep passing.

#### Acceptance Criteria

1. THE SceneBeat layout SHALL work at the Deployment_Base `/` and under a sub-path Deployment_Base such as `/scenebeat/` with the same Production_Build output.
2. THE SceneBeat layout SHALL add no URLs, images, fonts, or other files to the build output, so that `pnpm check:pwa` passes without changes to its rules.
3. THE SceneBeat layout SHALL add no runtime dependencies; `dependencies` in `package.json` SHALL hold only `react` and `react-dom`.
4. THE SceneBeat layout SHALL work offline as an App_Shell file of the `scenebeat-pwa` spec, with the same Precache list rules.

### Requirement 13: Quality Gates

**User Story:** As the maintainer, I want automated checks for the single-screen layout, so that a later change cannot bring back page scrolling.

#### Acceptance Criteria

1. THE SceneBeat test suite (`pnpm test`) SHALL verify the Layout_Selector thresholds of Requirement 3 and the monotonic invariant of criterion 3.4.
2. THE SceneBeat test suite SHALL verify the Stage_Fitter invariant of criterion 7.2 for all four Aspect_Ratios and generated Stage_Region sizes, and the Min_Stage_Height rule of criterion 7.3.
3. THE SceneBeat test suite SHALL verify the Panel_State invariant of criterion 5.13 for generated event sequences.
4. THE SceneBeat test suite SHALL verify, by reading `src/styles/app.css`, that the Root_Document rules set a viewport-sized height, hide root overflow in both directions, and set `overscroll-behavior: none` outside any display-mode media query.
5. THE SceneBeat test suite SHALL verify in jsdom, with an injected viewport size, that the App renders the Tab_Bar with four tabs in the Compact_Layout and no Tab_Bar in the Wide_Layout and the Medium_Layout, and that switching tabs keeps an open Scene_Editor and its unsaved text.
6. THE SceneBeat test suite SHALL verify that the Root_Scroll_Offset reset of criterion 1.7 runs when a scroll event reports a non-zero Root_Scroll_Offset, using injected viewport and frame dependencies.
7. THE SceneBeat test suite SHALL keep passing every existing test of the `scenebeat-mvp`, `scenebeat-edit-export`, and `scenebeat-pwa` specs, with test changes limited to selectors and layout expectations that this spec replaces.

### Requirement 14: Scope Boundaries

**User Story:** As the maintainer, I want the layout scope written down, so that this change stays a display change and adds no features.

#### Acceptance Criteria

1. THE SceneBeat app SHALL keep every feature, text, control, and notice of the `scenebeat-mvp`, `scenebeat-edit-export`, and `scenebeat-pwa` specs, and SHALL change only where and at what size they are displayed.
2. THE SceneBeat layout SHALL leave `src/core/` modules other than the new pure layout modules (Layout_Selector, Stage_Fitter, Panel_State), the storyboard JSON, the subtitle files, the video output, and the Saved_Work format unchanged.
3. THE SceneBeat layout SHALL replace these layout details of earlier specs: the growing page height of `.sb-app` (`min-height: 100dvh`), the tab-mode default overscroll behaviour (`scenebeat-pwa` criterion 10.4), the bottom padding added to `.sb-app` while notices are shown, the fixed `max-height` values of the Storyboard_List, the `min(62vh, 640px)` cap of the Player screen, the single-column breakpoint at 900 px, the vertical resize handle and 320 px minimum height of the transcript textarea, and the large header title and tagline outside Window_Controls_Overlay.
4. THE SceneBeat scope SHALL exclude: new features or controls other than the Tab_Bar and its "Download" tab progress and "New result" marker; user-resizable split panes; persisting the Active_Panel or any layout choice; automatic scrolling of the Storyboard_List to follow the playing scene; an orientation lock; a light theme; a print layout; and changes to exports, the Web_App_Manifest, or the Service_Worker.

### Requirement 15: Medium Layout Fits Common Laptop Windows

**User Story:** As a creator on a laptop, I want the preview, its controls, and the transcript buttons in view at once, so that I can work in the two-column layout without scrolling inside the Panels.

Added after the manual Chrome check, which measured, at a 1080 by 802 window, rows of 357 pixels in both columns, a Preview_Panel whose content was 480 pixels tall in 347 pixels (Stage_Frame held at 120 pixels, playback controls below the fold), a Transcript_Panel needing 461 pixels in 355, and a Download_Panel needing 477 pixels in 363.

#### Acceptance Criteria

1. WHILE the Layout_Viewport is 1080 by 802 CSS pixels at the default zoom and root font size, with a non-empty transcript, no notice, and no iOS install row, THE Player SHALL show a Stage_Frame at least 240 CSS pixels tall for every Aspect_Ratio, and THE Preview_Panel SHALL show the Aspect_Ratio picker, the progress bar, the playback controls, and the "current / total" position without scrolling.
2. WHILE the Layout_Viewport is 1024 by 768 CSS pixels under the conditions of criterion 1, THE Player SHALL show a Stage_Frame at least 220 CSS pixels tall for every Aspect_Ratio, and THE Preview_Panel SHALL show the Aspect_Ratio picker, the progress bar, the playback controls, and the position without scrolling.
3. WHILE the Layout_Viewport is 1080 by 802 or 1024 by 768 CSS pixels under the conditions of criterion 1, THE Transcript_Panel SHALL show the textarea, the "Load sample" and "Clear" buttons, and the "Saved on this device only" note without scrolling.
4. WHILE the Layout_Viewport is 1080 by 802 or 1024 by 768 CSS pixels under the conditions of criterion 1, THE Scenes_Panel SHALL be at least the Scenes_Minimum tall, and THE Download_Panel SHALL be at least the Download_Minimum tall and SHALL scroll the rest of its content as a Scroll_Region (criterion 6.7).
5. WHILE the Layout_Viewport is 1080 by 802 or 1024 by 768 CSS pixels, THE Aspect_Ratio picker SHALL show its four Ratio_Options in one row (Requirement 16).
6. THE SceneBeat test suite SHALL verify, by reading `src/styles/app.css`, that the Medium_Layout row template of `.sb-panels` gives the Transcript_Panel a minimum built from the Transcript_Need and the Scenes_Minimum, that the Download_Panel height limit in the Medium_Layout is built from the Download_Minimum, 50%, and the Preview_Need, and that the Stage_Region keeps its 120-pixel minimum height. (Amended for the full-height Preview: the limit applied in the Wide_Layout too; criterion 4.13 covers the Wide_Layout.)

### Requirement 16: Aspect Ratio Options Without Truncation

**User Story:** As a creator, I want every video shape option readable at any column width, so that I can tell the options apart without guessing from cut-off labels.

Added after the manual Chrome check, which found the Ratio_Option labels cut off with an ellipsis in the Wide_Layout ("Landsca…", "Portrait · Ti…") and the picker drawn as a two-by-two grid of large cards in the Medium_Layout.

#### Acceptance Criteria

1. WHERE the Preview_Panel content width is at least 26rem (416 CSS pixels at the default root font size), THE Aspect_Ratio picker SHALL show its four Ratio_Options in one row.
2. WHERE the Preview_Panel content width is less than 26rem, THE Aspect_Ratio picker SHALL show its four Ratio_Options in two rows of two.
3. THE Aspect_Ratio picker SHALL show in every Ratio_Option the Aspect_Ratio label and the Ratio_Kind in full, wrapping the Ratio_Kind between words when the option is too narrow, with no ellipsis and no clipped text.
4. WHILE the Ratio_Options are in one row, THE Aspect_Ratio picker SHALL hide the Ratio_Platforms visually and SHALL keep them in the accessible name of the Ratio_Option.
5. WHILE the Ratio_Options are in two rows, THE Aspect_Ratio picker SHALL show the Ratio_Platforms after the Ratio_Kind, wrapping without truncation.
6. THE Aspect_Ratio picker SHALL keep the "Video shape" group name, the radio values, the accessible name of each Ratio_Option ("label hint", for example "16:9 Landscape · YouTube"), and a target of at least 44 by 44 CSS pixels per Ratio_Option.
7. THE Aspect_Ratio picker SHALL derive the Ratio_Kind and the Ratio_Platforms from the existing hints in `ASPECT_RATIOS`, so that `src/core/aspectRatio.ts` and the shown text stay unchanged (criterion 14.1).
8. THE SceneBeat test suite SHALL verify with React Testing Library that each Ratio_Option shows its Ratio_Kind and Ratio_Platforms in separate elements with an unchanged accessible name, and SHALL verify, by reading `src/styles/app.css`, that no `.sb-ratio` rule sets `text-overflow: ellipsis`, that the base rule shows four columns, and that a container rule below 26rem shows two columns and the Ratio_Platforms.

## Decisions

Confirmed with the user during review; the requirements above already state them.

1. **Small screens (Requirement 5):** a bottom Tab_Bar with four tabs (Transcript, Preview, Scenes, Download), one Panel at a time.
2. **Breakpoints (Requirement 3):** conventional width breakpoints (the Tailwind `md` and `xl` values): `compact` below 768 CSS pixels, `medium` from 768 to 1279, `wide` from 1280. `medium` and `wide` also need a Layout_Viewport height of at least 560 CSS pixels, so phones in landscape (for example 844x390) stay in the Compact_Layout. Tablets in portrait (for example 820x1180) get the Medium_Layout. The column minimum widths of criterion 4.7 are chosen so that both multi-column layouts fit at their smallest width.
3. **Arrangement (Requirement 4):** Wide: Transcript | Preview | Scenes over Download (amended for the full-height Preview; was Transcript | Preview over Download | Scenes). Medium: Transcript over Scenes | Preview over Download.
4. **Header copy (Requirements 2.7 to 2.9):** the title and tagline move into the top of the Transcript_Panel, and the footer line moves to the end of the Transcript_Panel.
5. **Start Panel on small screens (Requirement 5.7):** Preview when a transcript is present, Transcript when it is empty.
6. **Selecting a scene on small screens (Requirement 5.10):** stay on the Scenes_Panel.
7. **Render status on small screens (Requirements 5.11, 5.12):** the "Download" tab shows the render percentage and a "New result" marker.
8. **Typing on small screens (Requirement 8.2):** the Tab_Bar hides while the On_Screen_Keyboard is open.
9. **Textarea (Requirement 6.3):** no resize handle.

## Amendment: Follow-up Fixes from the Manual Chrome Check

A manual check in Chrome (dev server) after implementation found two layout problems. The criteria above already include the fixes; this section records what changed.

1. **Cramped Medium_Layout.** At 1080 by 802 the Stage_Frame was held at its 120-pixel minimum with the playback controls below the fold, and the Transcript_Panel had to scroll to reach its buttons. Causes: the Medium_Layout split the left column into two equal rows, the Download_Panel took up to 50% of the right column, and the Aspect_Ratio picker used two rows of large cards. (The right column was already its own flex column; the shared grid rows constrained only the left column.) Changed: the glossary (Preview_Need, Transcript_Need, Scenes_Minimum, Download_Minimum), criteria 4.3 and 4.4, and new Requirement 15.
2. **Truncated Aspect_Ratio labels.** In the Wide_Layout the hints were cut off with an ellipsis. Changed: the glossary (Ratio_Option, Ratio_Kind, Ratio_Platforms) and new Requirement 16.

The scope of Requirement 14 is unchanged: both fixes change only where and at what size existing content is shown, and the picker text comes from the existing hints.

A third follow-up (wide column widths) came from a Chrome measurement at 1440 by 900: the Scenes_Panel's `.sb-list__rows` was 344 pixels wide (336 pixels inside its padding), below the 384 pixels (unedited row) and 424 pixels (edited row) at which the Row_Actions share the first line, so the Current_Scene's row was 98 pixels tall. The user chose a column proportion of about 1 : 1.4 : 1.2 instead of 1 : 1.5 : 1. Changed: criterion 4.7 (minimums 320, 470, 362 instead of 320, 440, 320), new criteria 4.8 and 4.9. Nothing else changes; the Preview_Need and Requirement 16 still hold at every `wide` width.

## Amendment: Full-Width Wide_Layout

The user asked for the Wide_Layout to use the whole screen: the left and right columns get fixed widths and the centre column (Preview above Download) takes the remaining width. Chosen option (measured in Chrome with the real grid algorithm, App_Frame padding of 24 CSS pixels per side and 20-pixel column gaps): the Panels lose their 1600-pixel maximum width in the Wide_Layout, and the column template becomes `minmax(320px, 360px) minmax(470px, 1fr) minmax(362px, 434px)`. The grid grows the two side columns to their maximums before the centre column gets the leftover width. Measured column widths (Transcript / centre / Scenes border boxes): 340 / 470 / 382 at 1280, 360 / 484 / 434 at 1366, 360 / 558 / 434 at 1440, 360 / 718 / 434 at 1600, 360 / 1038 / 434 at 1920, and 360 / 1678 / 434 at 2560.

Consequences:

1. The Scene_List_Width is 332 CSS pixels at 1280 and 384 CSS pixels from 1352 CSS pixels wide. The Row_Actions of an unedited Current_Scene share the first line from 1352 (for example 1366); those of an edited one need 424 CSS pixels and use the second line at every `wide` width. This replaces the expectation of the previous amendment's criterion 4.8 (at least 424 CSS pixels from 1600 CSS pixels wide).
2. The Preview_Panel content width is at least 428 CSS pixels at every `wide` width, so the Ratio_Options stay in one row (Requirement 16.1) and the 16:9 Stage_Frame is at least 240 CSS pixels tall at 1280. The Stage_Frame keeps fitting both the width and the height of its Stage_Region and stays centred (Requirement 7); on very wide screens it is limited by the height and leaves empty space on its sides, which is accepted.
3. The Download_Panel stays below the Preview_Panel in the centre column and widens with it; its content is capped at 45rem and aligned to the start of the Panel (new criterion 4.10). (Replaced by the next amendment, which moves the Download_Panel to the right column.)

Changed: criteria 2.3, 4.7, 4.8, and 4.9; new criterion 4.10. The Medium_Layout and the Compact_Layout do not change, and the scope of Requirement 14 is unchanged.

## Amendment: Full-Height Preview in the Wide_Layout

The user asked for a bigger preview picture and for the Download_Panel to move elsewhere, for example to the right. Chosen option: in the Wide_Layout only, the centre column holds only the Preview_Panel at the full Panel area height, and the right column stacks the Scenes_Panel (top) over the Download_Panel (bottom). The column widths of criterion 4.7 do not change.

Consequences:

1. The Stage_Region gets the whole Panel area height minus about 280 CSS pixels of Preview content (heading, Aspect_Ratio picker, progress bar, controls, padding). The earlier Download_Panel limit built from the Preview_Need no longer applies in the Wide_Layout (criteria 4.3, 4.12). A 16:9 Stage_Frame is limited by the Preview_Panel width at every common wide size (for example 516 by 290 CSS pixels at 1440 by 900); portrait, square, and 4:5 frames grow the most at 1280 and 1440 CSS pixels wide.
2. The Download_Panel takes its content height in the right column, at most 60% of the Panel area while the Scenes_Panel keeps its Scenes_Minimum, and never less than the Download_Minimum; it scrolls the rest (criterion 4.11, criterion 6.7). With a content box of 340 to 392 CSS pixels, the three format options stack in one column through the existing 520-pixel container rule, and the 45rem cap of criterion 4.10 is dropped.
3. The Scenes_Panel loses the height the Download_Panel takes (about 270 CSS pixels left at 1280 by 800, about 330 at 1440 by 900), and stays at least the Scenes_Minimum. Its width, and so the scene-list container-query thresholds, do not change (criterion 4.8).
4. The document order and the tab order stay Transcript, Preview, Download, Scenes (criterion 10.6). In the Wide_Layout the visual order of the right column (Scenes over Download) now differs from the tab order, as the Medium_Layout already does.
5. The "New result" marker logic is unchanged: the Download_Panel is visible at all times in the Wide_Layout (criterion 5.13).

Changed: criteria 4.1, 4.3, 4.10, 10.6, and 15.6, and Decision 3; new criteria 4.11, 4.12, and 4.13. The Medium_Layout and the Compact_Layout do not change, no property changes, and the scope of Requirement 14 is unchanged.
