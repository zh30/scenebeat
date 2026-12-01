# Requirements Document

## Introduction

This feature adds an in-app user guide to SceneBeat. A small question-mark Help_Button at the right end of the App_Bar opens the Help_Dialog, a modal dialog that holds one long Guide_Article: every feature of SceneBeat and how to use it, with headings, lists, key tables, and Guide_Images captured from the real app. It builds on `.kiro/specs/scenebeat-mvp/`, `scenebeat-edit-export/`, `scenebeat-pwa/`, `scenebeat-app-layout/`, `scenebeat-scene-list/`, `scenebeat-scene-visuals/`, `scenebeat-presenter-mode/`, and `scenebeat-install-showcase/`. All requirements of those specs remain in force, except the scope exclusions this spec narrows (Requirement 12).

**Current state (the starting point).** The App_Bar (`src/components/AppBar.tsx`) shows the brand mark, the product name, a visually hidden `h1`, and the Install_UI slot (`InstallButton`, shown only in the `install-available` state; the iOS hint sits in its own row under the App_Bar). The only dialog is the Replace_Confirmation (`src/components/ConfirmReplaceDialog.tsx`): a native `<dialog>` opened with `showModal()` where supported, otherwise a `role="dialog" aria-modal="true"` element with its own Escape and Tab handling, rendered outside `.sb-app`; it moves focus in on open and back to the previously focused element on close. The Presentation_Surface covers the App_Frame during Presenter_Mode. The Root_Document never scrolls (app-layout Requirement 1); long content scrolls in its own Scroll_Region. User documentation exists only in `README.md`. The Render_Script (`pnpm render:screenshots`, `scripts/render-screenshots.ts` and `scripts/screenshots/*`) captures the Production_Build in headless Chrome in App_States defined in `src/pwa/showcase.ts` and writes the Showcase_Set to `public/screenshots/`, which is excluded from the Precache.

**What changes.**

1. **Help_Button.** A question-mark button with the accessible name "Help" at the right end of the App_Bar.
2. **Help_Dialog.** A modal dialog with a header (title and close button), a Table_Of_Contents, and the Guide_Article in its own Scroll_Region; a centred large panel in the Wide_Layout and Medium_Layout, a full-screen sheet in the Compact_Layout.
3. **Guide_Content.** The article as structured TypeScript data with twelve Guide_Sections, from "Getting started" to "FAQ and troubleshooting", including a section on using SceneBeat with an AI_Assistant through WebMCP.
4. **Guide_Image_Set.** PNG captures of the real app, rendered by the existing Render_Script as a second output set under `public/guide/`, committed, precached (Decision 10), and loaded lazily inside the dialog.
5. **Checks.** A pure Guide_Checker and tests that keep the sections, anchors, headings, key tables, and images consistent with the app, and `pnpm check:pwa` rules for the built Guide_Image_Set.

**What does not change.** The scene pipeline, the Storyboard JSON, Saved_Work and its format, the exports, the layout breakpoints, the Tab_Bar, the panels, the Player, Presenter_Mode behaviour, the Web_App_Manifest, the Showcase_Set and its rules, and the Service_Worker strategy (precache only, no runtime caching). No runtime dependency and no network request in app code are added.

**Testable pure logic.** The Guide_Checker, the Table_Of_Contents derivation, and the Guide_Image_Checker are pure functions and the targets of correctness properties in the design. Criteria marked "(candidate property)" are proposed for property tests. Property numbering starts at P115: the `scenebeat-webmcp` spec, written in parallel, takes P105 onward and P105 to P114 are reserved for it.

**Decisions.** Choices made by the project owner are recorded in the Decisions section; choices this document makes where the request was silent are listed after them. No question is open: the two former Open Questions are resolved as Decisions 10 and 11.

## Glossary

- **SceneBeat**, **Scene**, **Storyboard**, **Player**, **Transcript_Input**, **Display_Duration**: As defined in the `scenebeat-mvp` glossary.
- **Aspect_Ratio**, **Render_Job**, **Scene_Override**, **Video_Container**: As defined in the `scenebeat-edit-export` glossary.
- **Web_App_Manifest**, **Service_Worker**, **App_Shell**, **Precache**, **Base_Relative_URL**, **Production_Build**, **Install_UI**, **Update_Prompt**, **Offline_Ready_Notice**, **Notice_Area**, **Replace_Confirmation**, **Launch_Intent**, **Saved_Work**, **Editing_Session**, **Window_Controls_Overlay**, **Title_Bar_Region**, **iOS_Safari**: As defined in the `scenebeat-pwa` glossary.
- **Root_Document**, **Root_Scroll_Offset**, **Visual_Viewport**, **Safe_Area_Insets**, **App_Frame**, **Visible_Area**, **App_Bar**, **Panel**, **Transcript_Panel**, **Preview_Panel**, **Scenes_Panel**, **Download_Panel**, **Stage_Frame**, **Scroll_Region**, **Layout_Mode**, **Wide_Layout**, **Medium_Layout**, **Compact_Layout**, **Layout_Selector**, **Tab_Bar**, **Active_Panel**: As defined in the `scenebeat-app-layout` glossary.
- **Template_Chip**, **Scene_Row**, **Edited_Marker**: As defined in the `scenebeat-scene-list` glossary.
- **Scene_Variant**, **Settled_Frame**, **Fallback_View**: As defined in the `scenebeat-scene-visuals` glossary.
- **Presenter_Mode**, **Presentation_Surface**, **Presenter_Controls**, **Present_Button**, **Key_Map**, **Auto_Advance**, **Manual_Advance**, **Presentation_Clicker**, **Wake_Lock**: As defined in the `scenebeat-presenter-mode` glossary.
- **Render_Script**, **App_State**, **App_Capture**, **Capture_Server**, **Capture_Profile**, **Showcase_Set**, **Showcase_Definition**, **Image_Size_Reader**, **Screenshot_Checker**, **Build_Checker**: As defined in the `scenebeat-install-showcase` glossary.
- **Project_Repository**: The SceneBeat source repository, including `src/`, `tests/`, `scripts/`, `public/`, `.kiro/`, and `README.md`.
- **Regeneration_Delay**: The 300 ms debounce between the last change of the transcript text and the rebuild of the Storyboard (MVP criterion 1.5).
- **Help_Button**: The App_Bar button showing a question mark, with the accessible name "Help", that opens the Help_Dialog.
- **Help_Dialog**: The modal dialog that shows the Guide_Article. It holds the Dialog_Header, the Table_Of_Contents, and the Article_Region.
- **Dialog_Header**: The top bar of the Help_Dialog: the dialog title "SceneBeat guide" and the "Close guide" button.
- **Article_Region**: The Scroll_Region of the Help_Dialog that holds the Guide_Article.
- **Guide_Content**: The single structured TypeScript data module that holds the text of the Guide_Article: an ordered list of Guide_Sections made of Guide_Blocks.
- **Guide_Article**: The rendered Guide_Content inside the Article_Region.
- **Guide_Section**: One top-level part of the Guide_Content with a stable Section_Id, a title, and Guide_Blocks.
- **Section_Id**: The fixed identifier of a Guide_Section (for example `getting-started`), used as the anchor target of its heading.
- **Guide_Block**: One element of a Guide_Section: a subheading, a paragraph, a bulleted or numbered list, a table, a note, or a Guide_Figure. Inline text may contain plain text, strong text, code, and Key_Names.
- **Key_Name**: An inline element naming a keyboard key (for example `Page Down`), rendered as `<kbd>`.
- **Guide_Figure**: A Guide_Block that shows one Guide_Image with its alt text and a caption.
- **Table_Of_Contents**: The navigation list of the Help_Dialog with one Contents_Link per Guide_Section, in Guide_Content order.
- **Contents_Link**: A link in the Table_Of_Contents that brings its Guide_Section heading into view in the Article_Region.
- **Guide_Image**: One committed PNG file under `public/guide/`, a capture of the real SceneBeat Production_Build (one App_Capture, or a grid of App_Captures with gaps and no added text).
- **Guide_Image_Set**: The list of all Guide_Images.
- **Guide_Image_Definition**: The single list in the Project_Repository that names, for each Guide_Image, its file name, pixel width and height, alt text, caption, and App_States. The app, the Render_Script, and the tests read it.
- **Guide_Image_Budget**: At most 512 KiB (524,288 bytes) per Guide_Image and at most 2 MiB (2,097,152 bytes) for the whole Guide_Image_Set.
- **Display_Size**: The CSS pixel size at which a Guide_Image is laid out at full size: half its pixel width and height (captured at device pixel ratio 2).
- **Guide_Checker**: The pure function that takes the Guide_Content and the Guide_Image_Definition and returns one problem message per broken Guide_Content rule (an empty list means the content passes).
- **Guide_Image_Checker**: The pure function that takes the Guide_Image_Definition and the bytes of each referenced file and returns one problem message per broken Guide_Image rule.
- **WebMCP**: The browser feature, specified by the `scenebeat-webmcp` spec, through which a web page offers tools that an AI_Assistant in the browser can call.
- **AI_Assistant**: An AI agent built into or connected to the user's browser that can call tools a page offers through WebMCP.
- **Help_Gate**: The pure SceneBeat logic that decides from Presenter_Mode, the Replace_Confirmation, and the Help_Dialog state whether the Help_Button is shown and enabled and whether the Help_Dialog stays open.

## Requirements

### Requirement 1: Help Button

**User Story:** As a user who doesn't know what a control does, I want a help button that is always in the same place, so that I can find the guide without searching.

#### Acceptance Criteria

1. THE App_Bar SHALL show the Help_Button as its last item, at the right end of the App_Bar, in the Wide_Layout, the Medium_Layout, and the Compact_Layout, after the Install_UI button when the Install_UI is shown.
2. THE Help_Button SHALL show a question-mark icon, have the accessible name "Help", and show the tooltip "Help" (`title` attribute).
3. THE Help_Button SHALL have a hit area of at least 44 by 44 CSS px on a coarse pointer and at least 32 by 32 CSS px on a fine pointer.
4. THE Help_Button SHALL have a focus outline and an icon with a contrast ratio of at least 3:1 against the App_Bar background.
5. WHILE the Window_Controls_Overlay is active, THE Help_Button SHALL sit in the Title_Bar_Region as a no-drag area, so that a click on the Help_Button opens the Help_Dialog instead of dragging the window.
6. WHEN the user activates the Help_Button with a pointer, Enter, or Space, THE SceneBeat SHALL open the Help_Dialog.
7. WHILE a Render_Job is running or an Editing_Session is open, THE Help_Button SHALL stay enabled.
8. THE Help_Button SHALL keep the App_Bar on one line from a Visual_Viewport width of 320 CSS px, with the brand, the Install_UI button, and the Help_Button visible and unclipped.

### Requirement 2: Dialog Behaviour

**User Story:** As a user reading the guide, I want it to behave like a proper dialog, so that I can read it with a keyboard or a screen reader and get back to where I was.

#### Acceptance Criteria

1. WHEN the Help_Dialog opens, THE Help_Dialog SHALL be modal: the App_Frame and the Notice_Area are inert and hidden from assistive technology until the Help_Dialog closes.
2. THE Help_Dialog SHALL use a native `<dialog>` opened with `showModal()` where the browser supports `showModal()`, and otherwise an element with `role="dialog"` and `aria-modal="true"`, following the pattern of the Replace_Confirmation.
3. THE Help_Dialog SHALL name itself by the dialog title "SceneBeat guide" through `aria-labelledby`.
4. WHEN the Help_Dialog opens, THE Help_Dialog SHALL move focus to the dialog title, so that a screen reader starts reading at the top of the dialog.
5. WHILE the Help_Dialog is open, THE Help_Dialog SHALL keep keyboard focus inside the Help_Dialog: Tab from the last focusable element moves to the first, and Shift+Tab from the first moves to the last.
6. WHEN the user presses Escape or activates the "Close guide" button, THE Help_Dialog SHALL close.
7. WHEN the Help_Dialog closes, THE SceneBeat SHALL return focus to the Help_Button.
8. THE "Close guide" button SHALL stay visible in the Dialog_Header while the Article_Region scrolls.
9. THE Help_Dialog SHALL leave the application state unchanged: the transcript, Scene_Overrides, the selected Scene, playback, the Aspect_Ratio, the export choices, a running Render_Job, an open Editing_Session and its draft text, the Active_Panel, and Saved_Work are the same after the Help_Dialog closes as before it opened.
10. WHEN the Help_Dialog closes and opens again while the page stays open, THE Article_Region SHALL show the scroll position it had when it closed; WHEN the page loads, THE Article_Region SHALL start at the top.
11. WHILE the Help_Dialog is open, THE Help_Dialog SHALL keep the browser URL, the history length, and the Root_Scroll_Offset `(0, 0)` unchanged.
12. WHEN the reduced-motion preference is set, THE Help_Dialog SHALL open and close with no animation and scroll to Contents_Link targets with no smooth scrolling.
13. WHEN the reduced-motion preference is not set, THE Help_Dialog SHALL open with the existing dialog entrance (at most 200 ms) and close with no exit animation longer than 200 ms.

### Requirement 3: Interaction with Other Modes and Dialogs

**User Story:** As a presenter or a user in the middle of a task, I want the guide to stay out of the way of presenting, rendering, and confirmations, so that opening help never breaks what I am doing.

#### Acceptance Criteria

1. WHILE Presenter_Mode is active, THE SceneBeat SHALL show no Help_Button and no Help_Dialog, so that the Presentation_Surface keeps only the stage and the Presenter_Controls.
2. WHILE the Help_Dialog is open, THE Present_Button SHALL be unreachable (inert behind the modal Help_Dialog), so that Presenter_Mode cannot start under the Help_Dialog.
3. WHILE the Help_Dialog is open, THE SceneBeat SHALL ignore the Presenter_Mode keys of the Key_Map and leave Arrow, Page Up, Page Down, Space, Home, and End to the Article_Region for scrolling.
4. WHILE the Replace_Confirmation is open, THE Help_Button SHALL be unreachable (inert behind the modal Replace_Confirmation).
5. WHEN a Launch_Intent needs the Replace_Confirmation while the Help_Dialog is open, THE SceneBeat SHALL close the Help_Dialog and then open the Replace_Confirmation, so that only one modal dialog is open at a time.
6. WHEN the Help_Dialog closes because the Replace_Confirmation opens, THE SceneBeat SHALL move focus to the Replace_Confirmation as pwa Requirement 15 requires, instead of to the Help_Button.
7. WHILE a Render_Job is running, THE Help_Dialog SHALL keep the document visible and SHALL leave the Render_Job running, so that opening the guide does not stop a render (edit-export hidden-tab rule).
8. WHEN the Update_Prompt or the Offline_Ready_Notice appears while the Help_Dialog is open, THE SceneBeat SHALL keep the notice in the Notice_Area and make the notice operable after the Help_Dialog closes.
9. FOR ALL sequences of Help_Gate events (open Help, close Help, Presenter_Mode opened and closed, Replace_Confirmation opened and closed), THE Help_Gate SHALL keep at most one of the Help_Dialog, the Replace_Confirmation, and the Presentation_Surface open, and SHALL show the Help_Button exactly when Presenter_Mode is not active (candidate property).

### Requirement 4: Dialog Layout

**User Story:** As a user on a phone or a large monitor, I want the guide to use the screen well, so that it is comfortable to read in either case.

#### Acceptance Criteria

1. WHILE the Layout_Mode is `wide` or `medium`, THE Help_Dialog SHALL be a centred panel at most 960 CSS px wide and at most the Visible_Area height minus 48 CSS px tall, with at least 24 CSS px between the panel and every edge of the Visible_Area.
2. WHILE the Layout_Mode is `compact`, THE Help_Dialog SHALL be a full-screen sheet that covers the whole Visible_Area, with its content kept inside the Safe_Area_Insets.
3. THE Help_Dialog SHALL follow the Layout_Mode from the Layout_Selector (for example through a `data-layout` attribute) and SHALL repeat no Layout_Mode breakpoint number in a CSS media query.
4. WHILE the Layout_Mode is `wide` or `medium` and the Help_Dialog is at least 720 CSS px wide, THE Help_Dialog SHALL show the Table_Of_Contents as a column beside the Article_Region that stays visible while the Article_Region scrolls.
5. WHILE the Layout_Mode is `compact` or the Help_Dialog is narrower than 720 CSS px, THE Help_Dialog SHALL show the Table_Of_Contents at the top of the Article_Region, before the first Guide_Section.
6. THE Article_Region SHALL be the only part of the Help_Dialog that scrolls vertically, with `overscroll-behavior: contain`, so that scrolling past its ends moves neither the App_Frame nor the Root_Document.
7. THE Guide_Article SHALL lay out body text at a font size of at least `1rem`, a line height of at least 1.5, and a line length of at most 72 characters (`72ch`).
8. THE Guide_Article SHALL render text with a contrast ratio of at least 4.5:1 against its background, using the SceneBeat dark theme and the system font stacks, with no downloaded or bundled font.
9. WHEN the browser text size is 200%, THE Guide_Article SHALL reflow with no horizontal scroll of the Article_Region, except inside a table, which scrolls horizontally in its own container.
10. THE Guide_Figure SHALL show its Guide_Image at its Display_Size or narrower, scaled down to the Article_Region width with its aspect ratio kept.

### Requirement 5: Table of Contents and Headings

**User Story:** As a user with a specific question, I want a list of sections I can jump to, so that I don't have to scroll through the whole guide.

#### Acceptance Criteria

1. THE Table_Of_Contents SHALL be a `nav` element with the accessible name "Guide contents" that lists one Contents_Link per Guide_Section, in Guide_Content order, with the Guide_Section title as the link text.
2. WHEN the user activates a Contents_Link, THE Help_Dialog SHALL scroll the Article_Region so that the heading of the target Guide_Section is at the top of the Article_Region, and SHALL move focus to that heading.
3. WHEN the user activates a Contents_Link, THE Help_Dialog SHALL leave the browser URL (including its hash), the history length, and the Root_Scroll_Offset `(0, 0)` unchanged.
4. THE Help_Dialog SHALL use the heading levels `h2` for the dialog title, `h3` for Guide_Section titles, and `h4` for subheadings inside a Guide_Section, with no level skipped.
5. THE Guide_Section heading SHALL carry its Section_Id as its element `id`, prefixed so that it does not collide with other `id` values of the page.
6. FOR ALL Guide_Content values, THE Table_Of_Contents derivation SHALL return exactly one entry per Guide_Section, in Guide_Content order, each with that Guide_Section's Section_Id and title (candidate property).

### Requirement 6: Guide Content Format

**User Story:** As the maintainer, I want the guide written as typed data in the repository, so that it is checked by the compiler and the tests and needs no Markdown library.

#### Acceptance Criteria

1. THE Project_Repository SHALL hold the Guide_Content as one TypeScript data module of typed Guide_Sections and Guide_Blocks, with no Markdown or HTML string parsed at runtime and no runtime dependency added.
2. THE Guide_Article SHALL render every Guide_Block as semantic HTML: paragraphs as `p`, lists as `ul` or `ol`, tables as `table` with `th` header cells and a caption or accessible name, notes as a labelled block, Key_Names as `kbd`, code as `code`, and Guide_Figures as `figure` with `figcaption`.
3. THE Guide_Article SHALL render Guide_Content text as text content only, with no `dangerouslySetInnerHTML`.
4. THE Guide_Content SHALL be in English, in the plain style of `README.md`, with UI names written exactly as the app shows them (for example "Load sample", "Present", "Auto-advance", "Exit presentation", "Reset to automatic").
5. THE Guide_Article SHALL contain no link to a page outside SceneBeat and SHALL need no network request to be read.
6. THE Guide_Checker SHALL report a problem for every Guide_Content in which two Guide_Sections share a Section_Id, a Section_Id is not lowercase kebab-case, a Guide_Section or subheading title is empty, a Guide_Section has no Guide_Block, a table row has a different cell count from its header, or a Guide_Figure names a file that is not in the Guide_Image_Definition.
7. THE Guide_Checker SHALL report a problem for every Guide_Image_Definition entry whose alt text or caption is empty or only whitespace, whose alt text is longer than 250 characters, or that no Guide_Figure uses.
8. FOR ALL generated Guide_Content values and Guide_Image_Definitions, THE Guide_Checker SHALL return an empty list exactly when every rule of criteria 6.6 and 6.7 holds, and at least one problem naming the offending Section_Id or file for each broken rule (candidate property).
9. THE Guide_Checker and the Table_Of_Contents derivation SHALL be pure and deterministic: no DOM, no file system, no clock, and no exceptions for any input.

### Requirement 7: Guide Sections

**User Story:** As a new user, I want the guide to explain every feature and how to use it, so that I can get from a transcript to a finished video or presentation without help from anyone.

#### Acceptance Criteria

1. THE Guide_Content SHALL contain these Guide_Sections, in this order, with these Section_Ids: `getting-started` (Getting started), `scene-styles` (Scene styles), `editing-scenes` (Editing scenes), `video-shapes` (Video shapes), `preview-playback` (Preview and playback), `presenting` (Presenting full screen), `exporting` (Exporting), `install-offline` (Install and offline), `saved-work-privacy` (Saved work and privacy), `ai-assistant` (Using with an AI assistant), `keyboard-shortcuts` (Keyboard shortcuts), and `faq` (FAQ and troubleshooting).
2. THE `getting-started` Guide_Section SHALL explain pasting a Chinese and/or English transcript or pressing "Load sample", that the Storyboard rebuilds 300 ms (the Regeneration_Delay) after typing stops, how sentences are split, the four panels (Transcript, Preview, Scenes, Download), and the Tab_Bar on small screens.
3. THE `scene-styles` Guide_Section SHALL describe the four templates (big number, quote, timeline, keyword highlight), the rule that the first matching template wins in the order quote, timeline, big number, keyword highlight, and the Scene_Variants of each template as the product steering file lists them (currency, percent bar, multiplier, scaled count, rise and fall arrows; short and long quotes and the speaker line; year, date, sequence step; statement or question with the marker sweep).
4. THE `editing-scenes` Guide_Section SHALL explain choosing a template from the Template_Chip, editing the text of the selected Scene (Save or Enter, Escape or Cancel, line breaks become spaces, the Scene stays one Scene, empty text is rejected), "Reset to automatic", the Edited_Marker, that edits stay with their sentence when other sentences change, and that "Clear", "Load sample", and changing the sentence itself drop the edit.
5. THE `video-shapes` Guide_Section SHALL contain a table of the four Aspect_Ratios with their pixel sizes and typical uses, equal to the Aspect_Ratio definitions in `src/core/aspectRatio.ts`, and SHALL state that 9:16 keeps text clear of the top 12% and bottom 20% of the frame.
6. THE `preview-playback` Guide_Section SHALL explain Play, Pause, Previous, Next, the position label, selecting a Scene row to preview it, the reading-pace Display_Duration (2 to 8 seconds by reading length), that the preview shows the same frames as the exported video, and the fade-only preview under the reduced-motion preference.
7. THE `presenting` Guide_Section SHALL explain the Present_Button and when it is disabled, Manual_Advance as the default, the navigation keys and Presentation_Clicker use, "Auto-advance" and when it turns off, the auto-hiding Presenter_Controls and pointer (2 seconds), leaving with Escape or "Exit presentation", the full-window overlay on iPhone and other browsers without full screen, and the screen staying on where the browser allows it.
8. THE `exporting` Guide_Section SHALL explain the three exports and their file names exactly as `src/core/exportFilename.ts` forms them: the silent video (MP4 with H.264 where supported, else WebM; real-time rendering with progress and Cancel; keep the tab visible), subtitles (SRT as the default or WebVTT, one cue per Scene, UTF-8) with short import steps for CapCut, Premiere Pro, DaVinci Resolve, and YouTube, and the Storyboard JSON.
9. THE `install-offline` Guide_Section SHALL explain the "Install app" button and the Add to Home Screen steps on iOS_Safari, offline use after the first visit and the "Ready to work offline" notice, the "New version available" prompt with Reload and Later and when Reload is disabled, and the app shortcuts and sharing text into SceneBeat with the replace confirmation.
10. THE `saved-work-privacy` Guide_Section SHALL state that SceneBeat runs entirely in the browser and uploads nothing, that the transcript, scene edits, video shape, and export choices are saved in this browser's local storage on this device only, that "Clear" removes the saved copy, and that very large transcripts are not saved.
11. THE `keyboard-shortcuts` Guide_Section SHALL contain a table of every keyboard action of SceneBeat: the Presenter_Mode keys of the Key_Map (next, previous, first, last, exit), the Scene text editor keys (Enter saves, Escape cancels), the Template_Chip keys (Space, Enter, or Alt+Down open the picker), the Tab_Bar arrow keys, and Escape closing the Help_Dialog and the Replace_Confirmation.
12. THE `faq` Guide_Section SHALL answer at least: why the Video option is disabled in some browsers (and that subtitles and JSON still work); why a WebM file shows no duration and how to convert it to MP4; why the presentation covers the window instead of going full screen on iPhone; why a render stopped (the tab was hidden); why a transcript was not saved; and how to start over ("Clear").
13. THE Guide_Content SHALL describe only behaviour that the specs listed in the Introduction and the `scenebeat-webmcp` spec define, and SHALL state a feature's browser limits wherever a feature depends on the browser (video recording, full screen, Wake_Lock, install, WebMCP).
14. THE Guide_Content SHALL mention the Help_Button in the `getting-started` Guide_Section, so that a reader learns where to find the guide again.

### Requirement 8: AI Assistant Section

**User Story:** As a user whose browser has an AI assistant, I want to know what the assistant can do with SceneBeat, so that I can use it, and know what happens when my browser can't.

#### Acceptance Criteria

1. THE `ai-assistant` Guide_Section SHALL explain that some browsers let an AI_Assistant use web pages through WebMCP, and that where the browser supports WebMCP, SceneBeat offers the tools that the `scenebeat-webmcp` spec defines, described by what they let the AI_Assistant do.
2. THE `ai-assistant` Guide_Section SHALL state that where the browser does not support WebMCP, SceneBeat works the same as without an AI_Assistant and nothing needs to be turned on or off.
3. THE `ai-assistant` Guide_Section SHALL state that SceneBeat itself sends nothing to a server, and that text the user or the AI_Assistant passes to the AI_Assistant is handled by the AI_Assistant's provider under that provider's terms.
4. THE `ai-assistant` Guide_Section SHALL name no specific browser version, product, or release date as supporting WebMCP, so that the text stays true as browser support changes.
5. THE `ai-assistant` Guide_Section SHALL describe only capabilities that the `scenebeat-webmcp` requirements define, and SHALL be updated in the same change that alters those capabilities (see Decision 11).

### Requirement 9: Guide Images in the Dialog

**User Story:** As a reader, I want pictures that look exactly like the app I am using, loaded without slowing the app down, so that I can match the guide to the screen.

#### Acceptance Criteria

1. THE Guide_Content SHALL contain these Guide_Figures, one per listed Guide_Section, each with its Guide_Image from the Guide_Image_Set: `getting-started` (the Transcript_Panel with the sample transcript loaded, Wide_Layout), `scene-styles` (a grid of four Settled_Frames at 16:9: the first big-number, quote, timeline, and keyword-highlight Scene of the sample), `editing-scenes` (the Scenes_Panel with a selected, edited Scene row showing the Template_Chip, the edit and reset buttons, and the Edited_Marker), `video-shapes` (a grid of the same Scene's Settled_Frame at 16:9, 9:16, 1:1, and 4:5), `preview-playback` (the Preview_Panel with the stage and playback controls, Wide_Layout, and the Compact_Layout with the Tab_Bar and the Preview tab active), `presenting` (the Presentation_Surface with the Presenter_Controls shown), and `exporting` (the Download_Panel in the Compact_Layout at 9:16).
2. THE Guide_Figure SHALL render its Guide_Image as an `img` with `width` and `height` attributes equal to the Display_Size from the Guide_Image_Definition, so that the Article_Region does not shift when the image loads.
3. THE Guide_Figure SHALL render its Guide_Image with `loading="lazy"` and `decoding="async"`, so that opening the Help_Dialog fetches only the images near the visible part of the Article_Region.
4. THE Guide_Figure SHALL give its `img` the alt text of the Guide_Image_Definition, describing what the image shows in one or two English sentences, and a caption that says what to look at.
5. THE Guide_Figure SHALL load its Guide_Image from a Base_Relative_URL of the form `./guide/<file name>`, so that the Help_Dialog works at `/` and under a sub-path.
6. THE SceneBeat SHALL fetch no Guide_Image before the Help_Dialog first opens.
7. IF a Guide_Image fails to load, THEN THE Guide_Figure SHALL keep its reserved box, show its alt text and caption, and leave the rest of the Guide_Article readable.

### Requirement 10: Guide Image Rendering

**User Story:** As the maintainer, I want the guide images rendered from the real app by the same command as the install screenshots, so that the pictures stay truthful when the UI changes.

#### Acceptance Criteria

1. THE Render_Script SHALL render the Guide_Image_Set in addition to the Showcase_Set when `pnpm render:screenshots` runs with no option, and SHALL accept an option (for example `--set showcase` or `--set guide`) that renders only one of the two sets.
2. THE Render_Script SHALL take every Guide_Image from App_Captures of the Production_Build served by the Capture_Server with a new Capture_Profile, under the same rules as the Showcase_Set: launch with `./?action=sample`, user-equivalent interactions only, device pixel ratio 2, reduced motion emulated as off, capture at least 1500 ms after the last interaction with playback paused, and exit with code 1 when the Fallback_View is shown or a required element is missing within 10 s (install-showcase criteria 5.3 to 5.9).
3. THE Render_Script SHALL capture Wide_Layout App_States at a 1280x800 CSS px viewport, the Presentation_Surface at 1280x720 CSS px, and Compact_Layout App_States at 390x844 CSS px, as the Showcase_Set does.
4. THE Render_Script SHALL crop each App_Capture to the element its App_State names (a Panel, the Stage_Frame, the Presentation_Surface, or the App_Frame), and SHALL compose a grid Guide_Image from its App_Captures with fixed gaps on the SceneBeat dark background and no added text.
5. THE Render_Script SHALL verify with the Image_Size_Reader that every Guide_Image is a PNG whose pixel width and height equal its Guide_Image_Definition, and SHALL run the Guide_Image_Checker on the whole Guide_Image_Set before writing.
6. THE Render_Script SHALL replace the contents of `public/guide/` only after every Guide_Image has rendered and passed the Guide_Image_Checker, and IF any step fails, THEN THE Render_Script SHALL leave every existing file under `public/guide/` and `public/screenshots/` unchanged.
7. WHEN the Render_Script succeeds, THE Render_Script SHALL print each written Guide_Image with its pixel size and file size, and the total size of the Guide_Image_Set.
8. THE Render_Script SHALL keep the Showcase_Set output, its rules, and install-showcase Requirement 5 unchanged, add no runtime dependency or devDependency, and stay out of `pnpm build`, `pnpm test`, and CI.
9. THE Project_Repository SHALL derive the Guide_Figure image attributes and the Render_Script outputs from the same Guide_Image_Definition, so that file names, sizes, alt texts, and captions agree; the Guide_Image_Definition SHALL import no `node:` module, so that the app can import it.

### Requirement 11: Guide Image Rules, Precache, and Offline Use

**User Story:** As a user who installed SceneBeat, I want the guide to work offline like the rest of the app, without making the install heavy.

#### Acceptance Criteria

1. THE Guide_Image_Checker SHALL report a problem for every Guide_Image whose file is missing, is not a PNG by its bytes, has a pixel width or height different from its Guide_Image_Definition, has an odd pixel width or height, has a side longer than 1600 px, or is larger than 512 KiB.
2. THE Guide_Image_Checker SHALL report a problem when the Guide_Image_Set totals more than 2 MiB, when two Guide_Image_Definition entries share a file name, or when `public/guide/` (or `dist/guide/`) holds a file that is not in the Guide_Image_Definition.
3. FOR ALL Guide_Image_Definitions and maps from file name to bytes (PNG headers of generated sizes, other formats, missing files, oversized files), THE Guide_Image_Checker SHALL return an empty list exactly when every rule of criteria 11.1 and 11.2 holds, and at least one problem naming the file for each broken rule (candidate property).
4. THE Production_Build SHALL include every Guide_Image in the Service_Worker Precache, so that the Help_Dialog shows its images offline after the first visit (Decision 10).
5. THE Build_Checker SHALL run the Guide_Image_Checker on `dist/guide/` and SHALL report a problem for every Guide_Image that is missing from the Precache.
6. WHILE SceneBeat is offline after the Precache is complete, THE Help_Dialog SHALL open and show the whole Guide_Article and every Guide_Image.
7. THE Production_Build SHALL keep excluding `og-image.png` and the files under `screenshots/` from the Precache (install-showcase Requirement 7).
8. THE Guide_Image_Checker SHALL be pure and deterministic: no file system access, no clock, and no exceptions for any input.

### Requirement 12: Tests, Documentation, and Scope

**User Story:** As the project owner, I want tests that pin the guide to the app and the docs and scope updated, so that the guide does not drift and nobody adds unplanned features.

#### Acceptance Criteria

1. THE Project_Repository SHALL contain a test that runs the Guide_Checker on the Guide_Content and the Guide_Image_Definition and expects no problem, and that checks the Section_Ids and titles of criterion 7.1 in order.
2. THE Project_Repository SHALL contain a test that runs the Guide_Image_Checker on the committed files under `public/guide/` and expects no problem.
3. THE Project_Repository SHALL contain tests that check the `keyboard-shortcuts` and `presenting` key tables against the Key_Map constants (`NEXT_KEYS`, `PREVIOUS_KEYS`, and the first, last, and exit keys), the `video-shapes` table against `ASPECT_RATIOS`, and the file names in the `exporting` Guide_Section against `src/core/exportFilename.ts`.
4. THE Project_Repository SHALL contain component tests, with fake browser dependencies where needed, for: the Help_Button name, tooltip, and position; opening, Escape, the close button, and focus return; the focus trap; the Contents_Links moving focus without changing the URL or history; the state left unchanged by opening and closing (criterion 2.9); the scroll position kept between openings; no Help_Button during Presenter_Mode; and the Help_Dialog closing when the Replace_Confirmation opens.
5. THE Project_Repository SHALL contain CSS rule tests (with `tests/cssRules.ts`) for the Article_Region scroll and `overscroll-behavior`, the reduced-motion rules, the Help_Button no-drag rule in the Window_Controls_Overlay, and the absence of Layout_Mode breakpoint numbers in Help_Dialog media queries.
6. THE Project_Repository SHALL implement each correctness property chosen in the design as one fast-check property test file `tests/properties/pNN-<name>.property.test.ts` with at least 100 runs, numbered from P115, each carrying the comment `Feature: scenebeat-help-guide, Property N: <text>` and its `**Validates: Requirements X.Y**` line.
7. THE Project_Repository SHALL document, in the design, a manual check covering: the Help_Dialog in Wide_Layout, Medium_Layout, and Compact_Layout; VoiceOver or NVDA reading the title, headings, tables, and alt texts; keyboard-only use; 200% text size; reduced motion; offline use of an installed build with all Guide_Images shown; the Window_Controls_Overlay title bar; and iOS_Safari.
8. THE Project_Repository SHALL update the steering files: in `product.md`, a Help guide item and the scope lines of this spec; in `tech.md`, the `render:screenshots` and `check:pwa` rows (the Guide_Image_Set, its budget, and its precache rule) and the property numbering (P105 to P114 `scenebeat-webmcp`, P115 onward `scenebeat-help-guide`); in `structure.md`, the Guide_Content, the Guide_Image_Definition, the Guide_Checker, the Help_Button and Help_Dialog components, `public/guide/`, and the new tests.
9. THE Project_Repository SHALL update `README.md` with a short Help guide entry in the feature list, the Guide_Image_Set in the screenshots paragraph, and a manual help guide checklist.
10. THE SceneBeat scope of this spec SHALL exclude: search inside the guide; localized or bilingual guides; video or animated tutorials; links to external pages; a guided tour, coach marks, or tooltips on other controls; opening the guide automatically on first visit; a global keyboard shortcut that opens the guide; deep links or URL hashes into the guide; printing or downloading the guide; persisting the guide's open state or scroll position across page loads; feedback or contact forms; and changes to any other feature's behaviour.

## Candidate Correctness Properties

Numbering starts at P115; P105 to P114 are reserved for the `scenebeat-webmcp` spec, which is written in parallel. The design chooses the final list and the pure functions that carry them.

- **P115: Guide checker model.** For any generated Guide_Content (Section_Ids valid or not, duplicate ids, empty titles, empty sections, ragged tables, figures naming known or unknown files) and any Guide_Image_Definition (empty or long alt texts, empty captions, unused entries), the Guide_Checker returns no problem exactly when a reference implementation of criteria 6.6 and 6.7 finds every rule satisfied, and for each broken rule returns at least one problem naming the Section_Id or file. Validates 6.6 to 6.9.
- **P116: Table of contents derivation.** For any Guide_Content, the Table_Of_Contents derivation returns one entry per Guide_Section in order, with its Section_Id and title, and the prefixed heading `id` values are unique and distinct from a fixed set of other page `id` values. Validates 5.1, 5.5, 5.6.
- **P117: Guide image checker model.** For any Guide_Image_Definition and any map from file name to bytes (PNG headers from `scripts/png.ts` of generated sizes, JPEG headers, garbage, missing and extra files, sizes around the 512 KiB and 2 MiB limits), the Guide_Image_Checker returns no problem exactly when a reference implementation of criteria 11.1 and 11.2 finds every rule satisfied, and names the file for each broken rule. Validates 11.1 to 11.3, 11.8.
- **P118: Help gate.** For any sequence of Help_Gate events, at most one of the Help_Dialog, the Replace_Confirmation, and the Presentation_Surface is open after each event, the Help_Button is shown exactly when Presenter_Mode is not active, and a Replace_Confirmation opening while the Help_Dialog is open closes the Help_Dialog. Validates 3.1, 3.5, 3.9.

Criteria 1.1 to 1.8, 2.1 to 2.13, 4.1 to 4.10, 5.2 to 5.4, 7.1 to 7.14, 8.1 to 8.5, 9.1 to 9.7, 11.4 to 11.7, and Requirement 12 are example, component, CSS rule, or smoke tests over fixed data, or manual checks (criterion 12.7). The rendering behaviour of Requirement 10 is checked by the Render_Script at run time.

## Decisions

The following choices were made by the project owner. The requirements above already follow them.

1. **Separate spec from WebMCP.** This spec is separate from `scenebeat-webmcp`, which is written in parallel. The guide has a section on using SceneBeat with an AI_Assistant through WebMCP, worded so that it stays true when the browser lacks WebMCP (Requirement 8).
2. **Language.** English only, like the UI and the manifest (criterion 6.4); localized guides are out of scope (criterion 12.10).
3. **Requirements first.** This spec starts with requirements; the design follows.
4. **Entry point.** A small question-mark Help_Button at the right end of the App_Bar (Requirement 1).
5. **Presentation.** A modal dialog holding one long article with laid-out text and images (Requirements 2, 4, and 9).
6. **Images from the real app.** Guide_Images are rendered from the Production_Build by extending the existing screenshot pipeline as a second output set, committed under `public/guide/`, and loaded lazily in the dialog (Requirements 9 and 10).
7. **Image format.** PNG with a size budget, since the repository has no image encoding dependency and WebP would need one; the Guide_Image_Budget is 512 KiB per file and 2 MiB for the set (criteria 11.1, 11.2).
8. **Content sections.** The twelve Guide_Sections of criterion 7.1, with the FAQ covering unsupported video recording, WebM without duration, and the iPhone overlay (criterion 7.12).
9. **Property numbering.** This spec's properties start at P115, because `scenebeat-webmcp` takes P105 onward in parallel; P105 to P114 are reserved for it (criterion 12.6).
10. **Precache the Guide_Images** (was Open Question 1). The Guide_Images are included in the Service_Worker Precache, within the 2 MiB Guide_Image_Budget, so that the guide shows its images offline after the first visit (criteria 11.4 to 11.6). Excluding them like `screenshots/` was rejected: offline readers would see only alt text and captions.
11. **The `ai-assistant` section ships with the WebMCP tools** (was Open Question 2). This spec is implemented after `scenebeat-webmcp`, and both ship in the same release (v1.7.0), so the `ai-assistant` Guide_Section describes tools that exist when it ships (Requirement 8). If WebMCP were ever taken out of a release, the `ai-assistant` Guide_Section would be left out of the Guide_Content and out of the order of criterion 7.1 until the tools ship.

### Choices made in this document

The request left these open; the criteria follow them, and the owner can change any of them during review.

1. **One render command.** `pnpm render:screenshots` renders both sets by default, with an option for one set, instead of a separate `render:guide-images`, so that the Capture_Server, Chrome launch, App_State steps, and checks are shared and one run refreshes every committed capture (criterion 10.1).
2. **Raw captures, not marketing images.** Guide_Images are crops of the app (or grids of crops) with no Headline or Subline, so that they look like the screen the reader sees (criterion 10.4).
3. **Structured TypeScript data.** The Guide_Content is typed data instead of Markdown in a string, because there is no Markdown runtime dependency, the compiler checks the structure, and the tests can walk sections, tables, and figures (Requirement 6).
4. **Dialog pattern.** The Help_Dialog follows the Replace_Confirmation: native `<dialog>` with `showModal()`, and the accessible fallback where unsupported (criterion 2.2).
5. **Focus on open.** Focus moves to the dialog title rather than the close button, so that a screen reader starts at the top of a long article (criterion 2.4).
6. **In-dialog anchors without URL changes.** Contents_Links scroll the Article_Region and move focus without changing the hash, so that the Back button, Launch_Intent handling, and the root scroll lock are unaffected (criterion 5.3).
7. **Table of contents placement.** A column beside the article from 720 CSS px of dialog width, at the top of the article below that (criteria 4.4, 4.5).
8. **No side effects.** Opening the guide does not pause playback or touch any state, and stays allowed during a Render_Job and an Editing_Session (criteria 1.7, 2.9).
9. **One modal at a time.** A Launch_Intent that needs the Replace_Confirmation closes the Help_Dialog first, instead of stacking two modal dialogs (criterion 3.5).
10. **Scroll position.** The Article_Region keeps its scroll position between openings within one page load, and is not persisted (criterion 2.10).
11. **Images in the sections.** Figures in Getting started, Scene styles, Editing scenes, Video shapes, Preview and playback (two images), Presenting full screen, and Exporting; the other sections are text only, because their features (install prompt, storage, WebMCP) cannot be captured truthfully in headless Chrome (criterion 9.1).
