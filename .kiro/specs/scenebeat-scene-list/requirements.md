# Requirements Document

## Introduction

This feature redesigns the rows of the "All scenes" list (the Storyboard_List in the Scenes_Panel) so that the list is compact, shows each fact once, and is easy to operate with a mouse, a keyboard, a screen reader, and touch. It builds on `.kiro/specs/scenebeat-mvp/`, `.kiro/specs/scenebeat-edit-export/`, `.kiro/specs/scenebeat-pwa/`, and `.kiro/specs/scenebeat-app-layout/`. All requirements of those specs remain in force, except the ones this spec supersedes (listed in Requirement 14).

**Current state (the starting point).** `src/components/StoryboardList.tsx` renders, for every Scene, an `li.sb-list__item` that contains a row button (`.sb-list__row`: position number, text on one line with an ellipsis, and a coloured template badge) and below it a `SceneEditor` (`src/components/SceneEditor.tsx`) with a visible "Template" label and a native `<select>` named "Template for scene N", an "Auto" or "Edited" chip, an "Edit text" button, and a "Reset to automatic" button that is disabled when the Scene is not edited. Every Scene therefore takes two lines and five controls, the Scene_Template appears twice (badge and select), and a disabled Reset button shows on every unedited row. Opening "Edit text" shows a labelled textarea with Save and Cancel above the controls.

**What changes.** Each Scene becomes one compact Scene_Row: position number on the left, the Effective_Text in the middle (at most two lines), and the Template_Chip on the right. The Template_Chip is the template picker. Only edited Scenes show an Edited_Marker. The Row_Actions (edit text and reset) appear only on the row of the Current_Scene. Text editing happens in place in the row. The List_Summary becomes one compact line.

**What does not change.** No feature, core logic, or data changes: Scene_Overrides keyed by Source_Text and Occurrence_Rank, the empty-text validation message, one open Inline_Editor at a time, the Enter/Shift+Enter/Escape and IME rules, the controls disabled during a Render_Job, the Editing_Session flag that disables the Update_Prompt "Reload" button, the reveal behaviour of the `scenebeat-app-layout` spec, Saved_Work, the storyboard JSON, subtitle files, and video output all stay the same. No runtime dependency is added; styling stays plain CSS in `src/styles/app.css`.

**Testable pure logic.** Most of this spec is UI and is covered by component tests with React Testing Library. Where the design extracts small pure functions (row control visibility, the template choice rule, the focus target after a control disappears), criteria marked "(candidate property)" can become property tests. Property numbering continues from P73.

**Decisions.** Where the request left a choice open, the user confirmed the default stated in the criteria. The confirmed choices are listed under Decisions at the end.

## Glossary

- **SceneBeat**, **Scene**, **Scene_Template**, **Storyboard**, **Player**, **Storyboard_List**, **Transcript_Input**: As defined in the `scenebeat-mvp` glossary.
- **Automatic_Scene**, **Source_Text**, **Scene_Override**, **Edited_Text**, **Manual_Template**, **Effective_Text**, **Template_Source**, **Occurrence_Rank**, **Render_Job**: As defined in the `scenebeat-edit-export` glossary.
- **Editing_Session**, **Update_Prompt**, **Saved_Work**: As defined in the `scenebeat-pwa` glossary.
- **Scenes_Panel**, **Scroll_Region**, **Layout_Mode**, **Wide_Layout**, **Medium_Layout**, **Compact_Layout**, **Active_Panel**, **Panel_State**: As defined in the `scenebeat-app-layout` glossary.
- **Template_Name**: The plain-language name of a Scene_Template shown in the UI, from `src/components/templateLabels.ts`: "Big number", "Keywords", "Quote", "Timeline".
- **Edited_Scene**: A Scene that has a Scene_Override (an Edited_Text, a Manual_Template, or both).
- **Current_Scene**: The Scene the Player currently displays (the Player position index).
- **Scene_Row**: The entry of one Scene in the Storyboard_List.
- **Row_Select_Control**: The button inside a Scene_Row that holds the position number, the Effective_Text, and the Edited_Marker, and makes the Scene the Current_Scene when activated.
- **Template_Chip**: The coloured control on the right of a Scene_Row that shows the Template_Name of the Scene and lets the user choose a Scene_Template.
- **Edited_Marker**: The visible "Edited" label shown in the Scene_Row of an Edited_Scene.
- **Row_Actions**: The Edit_Text_Button and the Reset_Button of a Scene_Row.
- **Edit_Text_Button**: An icon button with a pencil icon that opens the Inline_Editor of a Scene.
- **Reset_Button**: An icon button that removes the Scene_Override of a Scene ("Reset to automatic").
- **Inline_Editor**: The text field with a Save button and a Cancel button that replaces the Effective_Text inside a Scene_Row while the Scene's text is being edited.
- **Scene_Editor**: In this spec, the Template_Chip, the Row_Actions, and the Inline_Editor of a Scene_Row together. The term keeps its meaning for the `scenebeat-edit-export`, `scenebeat-pwa`, and `scenebeat-app-layout` criteria that refer to it.
- **List_Summary**: The total number of Scenes and the count of Scenes per Scene_Template at the top of the Scenes_Panel. Since the follow-up amendment (Requirement 11, criteria 11.7 to 11.9) the total sits in the Scenes_Header and the per-template counts form the Count_Line below it.
- **Scenes_Header**: The first line of the Scenes_Panel: the "All scenes" heading, the scene total, and the hint.
- **Count_Line**: The line below the Scenes_Header that shows one entry per Scene_Template (colour dot, Template_Name, count).
- **Scene_List_Width**: The content-box inline size of the Storyboard_List Scroll_Region (`.sb-list__rows`), the size its container queries measure. It is 8 CSS pixels less than the element's border-box width because of the 4-pixel inline padding.
- **Touch_Target**: The area that responds to a pointer or touch activation of a control; at least 44 by 44 CSS pixels.

## Requirements

### Requirement 1: Compact Scene Row

**User Story:** As a content creator, I want each scene on one compact row, so that I can scan the whole storyboard with little scrolling.

#### Acceptance Criteria

1. THE Storyboard_List SHALL display one Scene_Row per Scene in position order.
2. THE Scene_Row SHALL show, from left to right, the 1-based position number, the Effective_Text, and the Template_Chip.
3. THE Scene_Row SHALL show the Scene_Template of the Scene exactly once, in the Template_Chip.
4. THE Scene_Row SHALL show the Effective_Text on at most two lines, including in the row of the Current_Scene (Decision 5), and SHALL end the second line with an ellipsis (`…`) when the Effective_Text needs more than two lines.
5. WHILE a Scene_Row is not the row of the Current_Scene and has no open Inline_Editor, THE Scene_Row SHALL contain no controls other than the Row_Select_Control and the Template_Chip.
6. THE Scene_Row of a Scene whose Effective_Text fits on one line SHALL have a height of at most 56 CSS pixels at the default root font size, excluding the row of the Current_Scene when its Row_Actions wrap (criterion 5.6).
7. THE Storyboard_List SHALL keep the position number and the Template_Chip at their full width and SHALL give the remaining row width to the Effective_Text.
8. THE Storyboard_List SHALL wrap the Effective_Text of a Scene_Row at any character for Chinese text and inside words or URLs that are longer than the text column, so that no Scene_Row overflows horizontally at a Scenes_Panel width of 280 CSS pixels or more.
9. THE Storyboard_List SHALL keep the complete Effective_Text in the accessible name of the Row_Select_Control when the visible text is shortened by criterion 4.
10. THE Storyboard_List SHALL leave the Effective_Text selectable for copying (as today for `.sb-list__text`).

### Requirement 2: Selecting a Scene

**User Story:** As a content creator, I want to click or tap a row to show that scene in the preview, so that I can check it and act on it.

#### Acceptance Criteria

1. WHEN the user activates the Row_Select_Control of a Scene_Row (click, tap, Enter, or Space), THE Player SHALL display that Scene and THE Scene SHALL become the Current_Scene.
2. THE Storyboard_List SHALL mark the Scene_Row of the Current_Scene with a visible highlight that does not depend on colour alone (a border or background change of at least 3:1 contrast against the other rows, plus the Row_Actions of Requirement 5) and SHALL set `aria-current="true"` on its Row_Select_Control.
3. THE Storyboard_List SHALL set no `aria-current` attribute on the Row_Select_Control of any other Scene_Row.
4. WHILE a Render_Job is running, THE Row_Select_Control of every Scene_Row SHALL stay enabled, as today.
5. WHEN the user selects a Scene in the Compact_Layout, THE Panel_State SHALL keep the Scenes_Panel as the Active_Panel (unchanged from `scenebeat-app-layout` criterion 5.10).
6. WHEN the Current_Scene changes through the Player controls or playback, THE Storyboard_List SHALL leave the scroll position of its Scroll_Region unchanged (the `scenebeat-app-layout` exclusion of automatic list scrolling stays in force).

### Requirement 3: Template Chip as Template Picker

**User Story:** As a content creator, I want to change a scene's template from the coloured chip itself, so that the template is shown once and changing it takes one control.

#### Acceptance Criteria

1. THE Template_Chip SHALL show the Template_Name of the Scene's current Scene_Template, coloured with that Scene_Template's colour from the existing badge styles.
2. THE Template_Chip SHALL show a visible indicator (a chevron) that the Template_Chip opens a choice.
3. WHEN the user activates the Template_Chip of a Scene_Row, THE Template_Chip SHALL offer all four Scene_Templates by Template_Name only, with the Scene's current Scene_Template marked as selected and no marker for the Template_Assigner result (Decision 7).
4. THE Template_Chip SHALL be operable in every Scene_Row, including Scene_Rows that are not the row of the Current_Scene (Decision 6).
5. WHEN the user chooses a Scene_Template that differs from the Scene's current Scene_Template, THE SceneBeat SHALL record the chosen Scene_Template as the Manual_Template of that Scene's Scene_Override, as in `scenebeat-edit-export` criteria 1.3 and 1.4, including when the chosen Scene_Template equals the Template_Assigner result for the Effective_Text.
6. WHEN the user chooses the Scene_Template that is already the Scene's current Scene_Template, THE SceneBeat SHALL leave the Scene_Overrides unchanged, so that choosing the shown template never turns an automatic Scene into an Edited_Scene. (candidate property)
7. WHEN the user chooses a Scene_Template in the Template_Chip of a Scene that is not the Current_Scene, THE SceneBeat SHALL keep the Current_Scene unchanged, stop playback, and keep the Player position, as in `scenebeat-edit-export` criterion 7.2 (Decision 3).
8. THE Template_Chip SHALL have the accessible role of a single-choice picker (`combobox` for a native `<select>`), the accessible name "Template for scene N" where N is the 1-based position number, and the current Template_Name as its announced value.
9. THE Template_Chip SHALL be reachable with Tab and SHALL be operable with the keyboard: opening with Enter, Space, Alt+Down Arrow, or the platform's picker key, moving between Scene_Templates with Up Arrow and Down Arrow, choosing with Enter, and closing without a change on Escape.
10. WHEN the open choice of the Template_Chip loses focus or the user clicks or taps outside the choice, THE Template_Chip SHALL close the choice without changing the Scene_Template.
11. THE Template_Chip SHALL have a Touch_Target of at least 44 by 44 CSS pixels, and on touch devices SHALL open the platform's native picker.
12. THE Template_Chip SHALL be implemented as a native `<select>` element styled as a chip, with no menu or popover library (Decision 1).
13. THE Template_Chip SHALL keep a font size of at least 16 CSS pixels on coarse pointers (as `scenebeat-app-layout` criterion 8.5 requires for `.sb-editor__select` today).
14. WHEN the Template_Chip has keyboard focus, THE Template_Chip SHALL show the existing `:focus-visible` outline.

### Requirement 4: Edited Marker

**User Story:** As a content creator, I want to see at a glance which scenes I changed, so that I know which ones can be reset.

#### Acceptance Criteria

1. WHILE a Scene is an Edited_Scene, THE Scene_Row SHALL show the Edited_Marker with the visible text "Edited" between the Effective_Text and the Template_Chip.
2. WHILE a Scene is not an Edited_Scene, THE Scene_Row SHALL show no Edited_Marker and no "Auto" label.
3. THE Edited_Marker SHALL be part of the accessible name of the Row_Select_Control (for example "3 Then we launched the beta. Edited"), so that screen reader users hear the state without relying on colour.
4. THE Edited_Marker SHALL keep its text visible at every Scenes_Panel width of 280 CSS pixels or more and SHALL shorten the Effective_Text instead of itself.
5. WHEN a Scene_Override is created or removed, THE Scene_Row SHALL show or remove the Edited_Marker in the same render as the change of the Scene.
6. FOR ALL Storyboards and sets of Scene_Overrides, THE Storyboard_List SHALL show the Edited_Marker on exactly the Scene_Rows of Edited_Scenes. (candidate property, with criterion 5.8)

### Requirement 5: Row Actions on the Current Row Only

**User Story:** As a content creator, I want the edit and reset buttons only on the scene I am working on, so that the other rows stay clean and I don't press the wrong row's button.

#### Acceptance Criteria

1. WHILE a Scene is the Current_Scene and its Inline_Editor is closed, THE Scene_Row of that Scene SHALL show the Edit_Text_Button.
2. WHILE a Scene is the Current_Scene, is an Edited_Scene, and its Inline_Editor is closed, THE Scene_Row of that Scene SHALL show the Reset_Button after the Edit_Text_Button.
3. WHILE a Scene is not an Edited_Scene, THE Scene_Row SHALL show no Reset_Button (no disabled placeholder).
4. WHILE a Scene is not the Current_Scene, THE Scene_Row SHALL show no Row_Actions.
5. THE Storyboard_List SHALL place the Row_Actions on the same line as the Template_Chip, after it, when the Effective_Text column keeps at least 160 CSS pixels of width on a Scene_Row without the Edited_Marker, or at least 104 CSS pixels of width on a Scene_Row with the Edited_Marker. (Amended after the manual Chrome check: the 104-pixel minimum for edited rows replaces 160 pixels, because the Edited_Marker and the Reset_Button take about 110 pixels more and the Player already shows the full text of the Current_Scene.)
6. IF placing the Row_Actions on the same line would leave the Effective_Text column narrower than the minimum of criterion 5.5, THEN THE Storyboard_List SHALL show the Row_Actions on a second line inside the same Scene_Row, aligned to the right edge.
7. THE Edit_Text_Button and the Reset_Button SHALL each have a Touch_Target of at least 44 by 44 CSS pixels, a pencil or reset icon from `src/components/icons.tsx`, and a tooltip (`title`) with the text "Edit text" or "Reset to automatic".
8. THE Edit_Text_Button SHALL have the accessible name "Edit text of scene N", and THE Reset_Button SHALL have the accessible name "Reset scene N to automatic", where N is the 1-based position number.
9. WHEN the user activates the Reset_Button, THE SceneBeat SHALL remove the Scene's Scene_Override and restore its Automatic_Scene, as in `scenebeat-edit-export` criteria 3.3 and 3.4.
10. FOR ALL Storyboards, Current_Scene positions, sets of Scene_Overrides, open Inline_Editor positions, and Render_Job states, THE Storyboard_List SHALL show an Edit_Text_Button on exactly the Current_Scene's Scene_Row when its Inline_Editor is closed, a Reset_Button on exactly that Scene_Row when the Scene is also an Edited_Scene, and no Row_Actions elsewhere. (candidate property, combined with criterion 4.6)
11. WHILE the Scene_List_Width is at least 434 CSS pixels, the root font size is the default, and the pointer is fine, THE Storyboard_List SHALL show the Row_Actions of the Current_Scene's Scene_Row on the first line, edited or not, so that a Scene_Row whose Effective_Text fits on one line stays at most 56 CSS pixels tall. (434 pixels is the measured Scene_List_Width of the Compact_Layout in a 500-pixel-wide window; the Medium_Layout at 1024 and 1080 pixels wide gives 438 and 466 pixels.)
12. WHILE the pointer is coarse, THE Storyboard_List SHALL apply criteria 5.5 and 5.6 with the coarse-pointer Template_Chip width (16-pixel text, criterion 3.13), so that the Effective_Text column keeps its minimum width on touch devices too.

### Requirement 6: Keyboard Access and Focus Order

**User Story:** As a keyboard or screen reader user, I want a predictable way to reach a scene's actions, so that I can edit any scene without a mouse.

#### Acceptance Criteria

1. THE Storyboard_List SHALL place, in document and Tab order within each Scene_Row, the Row_Select_Control, then the Template_Chip, then the Edit_Text_Button, then the Reset_Button (each only when present), so that visual order and focus order match.
2. WHEN a keyboard user activates the Row_Select_Control of a Scene_Row that is not the row of the Current_Scene, THE Storyboard_List SHALL keep keyboard focus on that Row_Select_Control and SHALL show the Row_Actions of that Scene_Row after the Template_Chip in Tab order, so that the next Tab presses reach the Template_Chip and then the Edit_Text_Button.
3. WHILE keyboard focus is on a Row_Action and the Current_Scene changes to another Scene (through the Player controls or playback), THE Storyboard_List SHALL move keyboard focus to the Row_Select_Control of the Scene_Row that had focus before the Row_Action disappears. (candidate property for the focus target rule, with criteria 6.4 and 7.9)
4. WHEN the user activates the Reset_Button and the Reset_Button disappears because the Scene is no longer an Edited_Scene, THE Storyboard_List SHALL move keyboard focus to the Edit_Text_Button of the same Scene_Row.
5. THE Storyboard_List SHALL keep the Up Arrow and Down Arrow keys without list-specific behaviour on Row_Select_Controls (no roving focus, Decision 4).
6. WHEN keyboard focus moves to any control of a Scene_Row, THE Scroll_Region of the Storyboard_List SHALL bring the focused control into view, as in `scenebeat-app-layout` criterion 10.1.

### Requirement 7: In-Place Text Editing

**User Story:** As a content creator, I want to fix a scene's text right where it is shown, so that editing feels direct and takes no extra space.

#### Acceptance Criteria

1. WHEN the user activates the Edit_Text_Button, THE Scene_Row SHALL replace the displayed Effective_Text with the Inline_Editor, prefilled with the Effective_Text, with keyboard focus in the text field and its text selected.
2. THE Inline_Editor SHALL contain exactly one text field, one Save button with the visible text "Save", and one Cancel button with the visible text "Cancel", and the Scene_Row SHALL hide the Row_Actions while the Inline_Editor is open.
3. THE Inline_Editor text field SHALL have the accessible name "Text of scene N", the Save button the accessible name "Save text of scene N", and the Cancel button the accessible name "Cancel editing scene N", where N is the 1-based position number; the field label MAY be visually hidden.
4. THE Inline_Editor text field SHALL grow with its content and wrap long text, so that the whole draft is visible without scrolling inside the field.
5. WHILE the Inline_Editor is open, THE Scene_Row SHALL keep the position number and the Template_Chip visible, and the Template_Chip SHALL stay operable.
6. WHEN the user presses Enter in the Inline_Editor text field outside an IME composition, THE Inline_Editor SHALL save; WHEN the user presses Shift+Enter, THE Inline_Editor SHALL insert no line break and SHALL not save; WHEN the user presses Escape, THE Inline_Editor SHALL cancel; WHILE an IME composition is in progress, THE Inline_Editor SHALL ignore Enter and Escape (unchanged from today).
7. WHEN the user saves, THE SceneBeat SHALL apply the text rules of `scenebeat-edit-export` Requirement 2 (trim, line breaks to spaces, one Scene, equal-to-Source_Text removal) and close the Inline_Editor.
8. IF the user saves text that is empty after trimming, THEN THE Inline_Editor SHALL stay open, keep the draft, mark the field invalid (`aria-invalid="true"`), and show the message "Scene text can't be empty." with `role="alert"` directly below the field.
9. WHEN the Inline_Editor closes by Save or Cancel while keyboard focus is inside it, THE Storyboard_List SHALL move keyboard focus to the Edit_Text_Button of that Scene_Row when the Scene is the Current_Scene, and to its Row_Select_Control otherwise.
10. WHEN the Inline_Editor opens or shows the validation message, THE Storyboard_List Scroll_Region SHALL bring the text field or the message into view, as in `scenebeat-app-layout` criteria 10.3 and 10.4.
11. THE Storyboard_List SHALL keep at most one Inline_Editor open; WHEN the user opens the Inline_Editor of another Scene, THE Storyboard_List SHALL close the open Inline_Editor without saving its draft (unchanged from today).
12. WHILE an Inline_Editor is open, THE SceneBeat SHALL report an open Editing_Session, so that the Update_Prompt "Reload" button stays disabled as in `scenebeat-pwa` criterion 7.5.
13. WHEN the Inline_Editor opens, THE Player SHALL stop playback and keep its position (unchanged from today).
14. THE Storyboard_List SHALL open the Inline_Editor only from the Edit_Text_Button; a double-click on the Effective_Text SHALL select words as plain text does (Decision 2).

### Requirement 8: Open Editor When Another Scene Becomes Current

**User Story:** As a content creator, I want my unsaved text to stay put when I look at another scene, so that I never lose typing by accident.

#### Acceptance Criteria

1. WHEN another Scene becomes the Current_Scene while an Inline_Editor is open (by row selection, Player controls, or playback), THE Storyboard_List SHALL keep that Inline_Editor open in its own Scene_Row with its draft, its validation message, and its Save and Cancel buttons.
2. WHILE an Inline_Editor is open in a Scene_Row that is not the row of the Current_Scene, THE Scene_Row of the Current_Scene SHALL show its Row_Actions under Requirement 5.
3. WHEN the user activates the Edit_Text_Button of the Current_Scene while the Inline_Editor of another Scene is open, THE Storyboard_List SHALL close the other Inline_Editor without saving and open the Inline_Editor of the Current_Scene (criterion 7.11).
4. WHILE a Scene_Row has an open Inline_Editor, THE Scene_Row SHALL show a highlight that distinguishes it from the row of the Current_Scene and from other rows.

### Requirement 9: Disabled State During a Render

**User Story:** As a content creator, I want editing locked while a video renders, so that the video matches what I approved.

#### Acceptance Criteria

1. WHILE a Render_Job is running, THE Storyboard_List SHALL disable the Template_Chip of every Scene_Row, the Row_Actions, and the Inline_Editor text field, Save button, and Cancel button, as in `scenebeat-edit-export` criterion 15.3.
2. WHILE a Render_Job is running, THE Storyboard_List SHALL keep the Template_Chip showing its Template_Name in a dimmed style and SHALL keep the Edited_Marker visible.
3. WHEN a Render_Job ends, THE Storyboard_List SHALL re-enable every control of criterion 1 within the same render that ends the Render_Job.

### Requirement 10: Empty State

**User Story:** As a new user, I want the empty scene list to tell me what will appear, so that I know what to do next.

#### Acceptance Criteria

1. WHILE the Storyboard contains zero Scenes, THE Storyboard_List SHALL show the message "Scenes will be listed here, one per sentence." and no Scene_Rows.
2. WHILE the Storyboard contains zero Scenes, THE List_Summary SHALL show a total of 0 and a count of 0 for every Scene_Template.
3. WHEN the Storyboard becomes empty while an Inline_Editor is open, THE Storyboard_List SHALL close the Inline_Editor and report that no Editing_Session is open.

### Requirement 11: Compact List Summary

**User Story:** As a content creator, I want the scene totals in one short line, so that more of the panel is left for the scenes.

#### Acceptance Criteria

1. THE List_Summary SHALL show the total number of Scenes with the word "scene" for 1 and "scenes" otherwise, and one entry per Scene_Template in the order of `TEMPLATES`, each entry with a colour dot, the Template_Name, and the count, including Scene_Templates with a count of 0 (Decision 8). (Amended: the total moves to the Scenes_Header by criterion 11.7; the entries form the Count_Line.)
2. THE Count_Line SHALL fit on one line at a Scenes_Panel content width of at least 320 CSS pixels at the default root font size, and SHALL wrap to further lines without truncation at narrower widths or larger font sizes. (Amended: was 360 pixels for a line that also held the total; the Wide_Layout side column at a 1440-pixel window gives about 344 pixels.)
3. THE Count_Line SHALL have a height of at most 28 CSS pixels when the Count_Line fits on one line at the default root font size.
4. THE List_Summary SHALL stay fixed at the top of the Scenes_Panel above the Storyboard_List Scroll_Region (unchanged from `scenebeat-app-layout` criterion 6.5).
5. WHEN a Scene_Override changes, THE List_Summary SHALL show the per-template counts of the edited Storyboard (unchanged from `scenebeat-edit-export` criterion 1.5).
6. THE List_Summary SHALL keep the test ids `storyboard-total` and `storyboard-count-<template>` and the `.sb-list__num` count element.
7. WHERE the Storyboard_List is shown in the Scenes_Panel of the app, THE Scenes_Panel SHALL show the scene total (the `storyboard-total` element and the word "scene" or "scenes") in the Scenes_Header directly after the "All scenes" heading, and THE Storyboard_List SHALL show no second total in the Count_Line.
8. THE Scenes_Header SHALL keep the "All scenes" heading as the accessible name of the Scenes_Panel region (`scenebeat-app-layout` criterion 11.5) with its id `sb-scenes`, and SHALL show the hint "Click to preview" after the total (shortened from "Click a scene to jump to it"), hidden on narrow viewports as the other step hints are today.
9. THE Scenes_Header SHALL fit on one line at a Scenes_Panel content width of at least 320 CSS pixels at the default root font size, and SHALL wrap without truncation otherwise.
10. WHERE the Storyboard_List is rendered on its own (the read-only mode and the component tests), THE Storyboard_List SHALL keep showing the total at the start of the List_Summary, as before this amendment.

### Requirement 12: Motion, Layouts, and Accessibility

**User Story:** As a creator on any device or with reduced motion, I want the list to behave the same everywhere, so that I learn it once.

#### Acceptance Criteria

1. THE Storyboard_List SHALL use the same Scene_Row structure, controls, accessible names, and focus order in the Wide_Layout, the Medium_Layout, and the Compact_Layout.
2. WHERE the pointer is coarse, THE Storyboard_List SHALL show the Row_Actions on the Current_Scene's Scene_Row only after the row is selected (tap a row, then act), with no hover-only controls.
3. WHERE the pointer is fine and supports hover, THE Storyboard_List SHALL show a hover background on Scene_Rows and SHALL show no Row_Actions on hover.
4. WHILE the user prefers reduced motion, THE Storyboard_List SHALL change the row highlight, show and hide the Row_Actions, and open and close the Inline_Editor without transitions or animation.
5. WHILE the user does not prefer reduced motion, THE Storyboard_List SHALL limit Scene_Row transitions to background colour, border colour, and opacity with a duration of at most 160 milliseconds, and SHALL animate no change of row height or position.
6. THE Storyboard_List SHALL give the Template_Chip text, the Edited_Marker text, and the position number a contrast ratio of at least 4.5:1 against their backgrounds, and the Row_Action icons a contrast ratio of at least 3:1.
7. THE Storyboard_List SHALL nest no interactive control inside another interactive control (the Template_Chip and the Row_Actions are siblings of the Row_Select_Control, not children).
8. THE Storyboard_List SHALL keep the `section` landmark with the accessible name "Storyboard" and the ordered list (`ol`) of Scene_Rows.

### Requirement 13: Read-Only List and Implementation Constraints

**User Story:** As the maintainer, I want the redesign to stay inside the existing component and style conventions, so that the change is small and safe.

#### Acceptance Criteria

1. WHERE the Storyboard_List is rendered without editor bindings (the MVP read-only mode), THE Storyboard_List SHALL show the same compact Scene_Row with the Template_Chip as a static, non-interactive label and no Edited_Marker or Row_Actions.
2. THE redesign SHALL add no runtime dependencies; `dependencies` in `package.json` SHALL hold only `react` and `react-dom`.
3. THE redesign SHALL use plain CSS in `src/styles/app.css` and inline SVG icons in `src/components/icons.tsx`, with no menu, popover, or animation library and no new image or font files.
4. THE redesign SHALL leave `src/core/` modules unchanged, except for new pure helper functions that the design extracts for row control visibility, the template choice rule of criterion 3.6, or the focus target of criteria 6.3, 6.4, and 7.9.
5. THE redesign SHALL leave the Saved_Work format, the storyboard JSON, the subtitle files, and the video output byte-identical for the same transcript and Scene_Overrides.
6. THE SceneBeat test suite SHALL keep passing every existing test, with test changes limited to the behaviour this spec replaces: no "Auto" label, Row_Actions only on the Current_Scene's row (tests select a Scene before using its Edit_Text_Button or Reset_Button), no disabled Reset_Button, and no visible "Template" label.
7. THE SceneBeat test suite SHALL verify with React Testing Library: one Scene_Row per Scene with number, text, and Template_Chip; the Template_Chip names and value; the Edited_Marker only on Edited_Scenes; Row_Actions only on the Current_Scene's row; the focus order of criterion 6.1; the focus moves of criteria 6.3, 6.4, and 7.9; the Inline_Editor keys and validation; the open Inline_Editor kept by criterion 8.1; and the disabled state of Requirement 9.
8. THE SceneBeat test suite SHALL verify, by reading `src/styles/app.css`, that the Effective_Text of a Scene_Row is clamped to two lines and that a `prefers-reduced-motion: reduce` rule removes the Scene_Row transitions.
9. THE SceneBeat test suite SHALL verify, by reading `src/styles/app.css`, that the `sb-scenes` container rules move the Row_Actions to the first line from at most 24rem (rows without the Edited_Marker) and 26.5rem (all rows) for fine pointers, and from at most 25rem and 28rem for coarse pointers.
10. THE SceneBeat test suite SHALL verify with React Testing Library that the app shows exactly one `storyboard-total` element, inside the Scenes_Header, and that the Storyboard_List without app bindings still shows it in the List_Summary.

### Requirement 14: Superseded Requirements and Scope

**User Story:** As the maintainer, I want the replaced rules of earlier specs listed, so that the specs do not contradict each other.

#### Acceptance Criteria

1. THE SceneBeat specs SHALL treat these `scenebeat-edit-export` criteria as superseded by this spec:
   - 1.1 (a template choice in a separate Scene_Editor for each Scene) is replaced by Requirement 3: the Template_Chip in each Scene_Row is the template choice.
   - 1.2 (label "Auto" when the Template_Source is `"auto"` and "Edited" when the Scene has a Scene_Override) is replaced by Requirement 4: only Edited_Scenes show the Edited_Marker; no "Auto" label exists. Showing the current Scene_Template as the selected choice stays in force through criterion 3.3.
   - 2.1 (an edit action for each Scene presenting the Effective_Text in an editable field with Save and Cancel) is replaced by Requirements 5 and 7: the Edit_Text_Button appears only on the Current_Scene's Scene_Row and the field opens in place.
   - 3.1 (an enabled "Reset to automatic" control for every Scene with a Scene_Override) is replaced by criteria 5.2 and 5.4: the Reset_Button appears only on the Current_Scene's Scene_Row.
   - 3.2 (a disabled "Reset to automatic" control for every Scene without a Scene_Override) is replaced by criterion 5.3: no Reset_Button is shown.
2. THE SceneBeat specs SHALL treat these earlier details as refined, not changed in behaviour: `scenebeat-mvp` criterion 6.1 (the Scene_Template name is shown in the Template_Chip) and criterion 6.4 (shown in the compact List_Summary); the `scenebeat-edit-export` design note that the template select shows the visible label "Template" (removed; the accessible name "Template for scene N" stays).
3. THE SceneBeat specs SHALL keep in force, unchanged: `scenebeat-edit-export` criteria 1.3 to 1.5, Requirement 2 criteria 2.2 to 2.10, criteria 3.3 to 3.5, Requirements 6 and 7, and criterion 15.3; `scenebeat-pwa` criterion 7.5 and the Editing_Session definition; and `scenebeat-app-layout` criteria 3.5, 5.6, 5.10, 6.5, 6.6, 10.1, 10.3, 10.4, and 14.4.
4. THE SceneBeat scope of this spec SHALL exclude: new Scene features (reordering, deleting, merging, splitting, or adding Scenes), bulk actions, changes to the Scene_Override rules or the Saved_Work format, automatic scrolling of the Storyboard_List to follow the playing Scene, a context menu, swipe gestures, and changes to the Player, the Export_Panel, the Transcript_Panel, or the Tab_Bar.

## Candidate Correctness Properties

Numbering continues from P72 (`scenebeat-app-layout`). The final list, with the pure functions in `src/core/` that carry them, is in `design.md`.

- **P73 (candidate): Row control visibility.** For any scene count, Current_Scene position, set of Edited_Scenes, open Inline_Editor position (or none), and Render_Job state, a pure `rowControls` function reports the Edited_Marker exactly on Edited_Scenes, the Edit_Text_Button exactly on the Current_Scene when its Inline_Editor is closed, the Reset_Button exactly on the Current_Scene when it is also edited and its Inline_Editor is closed, at most one open Inline_Editor, and every Scene_Editor control disabled exactly while a Render_Job runs. Validates criteria 4.2, 4.6, 5.1 to 5.4, 5.10, 7.2, 7.11, 9.1.
- **P74 (candidate): Choosing the shown template is a no-op.** For any Automatic_Scene, Occurrence_Rank, set of Scene_Overrides, and Scene_Template `t`, the template choice rule returns the Scene_Overrides unchanged when `t` equals the Scene's current Scene_Template and otherwise returns `setManualTemplate(overrides, auto, rank, t)`. Validates criteria 3.5, 3.6.
- **P75 (candidate): Focus target after a control disappears.** For any row control that held focus and any change of Current_Scene, Edited state, or Inline_Editor state, the focus target function returns a control that exists after the change: the Edit_Text_Button of the same row when that row is still the Current_Scene's row, otherwise the row's Row_Select_Control. Validates criteria 6.3, 6.4, 7.9.

The List_Summary counts (Requirement 11) reuse `countByTemplate`, which existing MVP tests already cover; no new property is proposed for them.

## Decisions

The user confirmed every default. The criteria above already follow these choices.

1. **Picker implementation:** a native `<select>` styled as a chip (criterion 3.12). It keeps the `combobox` role and the name "Template for scene N", and the platform supplies keyboard, Escape, outside-click, and touch behaviour.
2. **No double-click to edit:** the Edit_Text_Button is the only way to open the Inline_Editor (criterion 7.14); double-click keeps selecting words for copying.
3. **A template change on another row does not select it:** the Current_Scene and the Player position stay as they are (criterion 3.7).
4. **No arrow-key row navigation:** rows are reached with Tab (criterion 6.5).
5. **The selected row stays clamped:** the Current_Scene's row also shows at most two lines (criterion 1.4); the full text is in the Player, the Inline_Editor, and the accessible name.
6. **The chip is operable on every row** (criterion 3.4), so a template change takes one control.
7. **No "(auto)" marker in the picker:** the options are the four Template_Names (criterion 3.3); Reset returns to the automatic result.
8. **Zero-count templates stay in the List_Summary** (criterion 11.1).

## Amendment: Follow-up Fixes from the Manual Chrome Check

A manual check in Chrome (dev server) after implementation found two problems. The criteria above already include the fixes; this section records what changed and why.

1. **Row_Actions always on a second line.** On the Current_Scene's row the Row_Actions dropped to a second line at every measured width, so the row was 98 CSS pixels tall instead of 54, with an empty band. The measured `.sb-list__rows` border-box widths were 442 pixels (Compact_Layout, 500-pixel window) and 474 pixels (Medium_Layout, 1080-pixel window), so the Scene_List_Width was 434 and 466 pixels, below the old 30rem (480 pixels) and 34rem (544 pixels) container thresholds. Changed: criteria 5.5 and 5.6 (104-pixel text minimum on edited rows), new criteria 5.11 and 5.12, and new test criterion 13.9.
2. **List_Summary on two lines in the Wide_Layout side column.** The summary line with the total did not fit in about 344 pixels. Changed: the glossary (List_Summary, Scenes_Header, Count_Line), criteria 11.1 to 11.3, new criteria 11.7 to 11.10, and new test criterion 13.10. The test ids of criterion 11.6 stay.

No other criterion changes. The scope of Requirement 14 is unchanged: the Scenes_Header is part of the Scenes_Panel, and no new feature or control is added.
