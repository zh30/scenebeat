# Requirements Document

## Introduction

This feature adds a Presenter_Mode to the Player, so that a speaker who pastes a transcript can show the scenes full screen on a projector or a large display and step through them while talking. The target scenario is a contestant pitching a project under time pressure: they paste the transcript, the Preview shows the scenes at once, they press "Present", and they are on stage. It builds on `.kiro/specs/scenebeat-mvp/`, `.kiro/specs/scenebeat-edit-export/`, `.kiro/specs/scenebeat-pwa/`, `.kiro/specs/scenebeat-app-layout/`, `.kiro/specs/scenebeat-scene-list/`, and `.kiro/specs/scenebeat-scene-visuals/`. All requirements of those specs remain in force, except the scope exclusions this spec narrows (Requirement 14).

**Current state (the starting point).** The Player (`src/components/Player.tsx`) shows the Stage_Frame inside the Stage_Region of the Preview_Panel, with the template badge, the progress bar, and the playback controls (Previous, Play/Pause, Next, position label). `StageCanvas` drives `createStageController` (`src/video/stageController.ts`), which paints frames with the Scene_Painter on a Preview_Canvas whose backing store is the CSS size times the device pixel ratio capped at 2. The Preview_Clock (`src/core/previewClock.ts`) plays the entrance of a Scene and then holds its Settled_Frame whenever the current Scene changes while playback is paused (scene-visuals criterion 18.3). Playback state lives in `playbackReducer` and its timer in `usePlayback`. All browser APIs for the stage arrive through `StageDeps`. There is no fullscreen view and no keyboard navigation of scenes.

**What changes.**

1. **Present_Button.** A "Present" button in the Player controls opens the Presentation_Surface.
2. **Presentation_Surface.** A black surface that holds only the stage, fitted to the screen at the selected Aspect_Ratio, shown with the Fullscreen API, or as a full-viewport overlay where the Fullscreen API is unavailable.
3. **Advance modes.** Manual_Advance (the default) holds each Scene's Settled_Frame until the speaker moves on. Auto_Advance plays the Scenes with their Display_Durations, as the Player does today.
4. **Keyboard and clicker input.** Arrow, Page, Space, Enter, Backspace, Home, and End keys move between Scenes; Escape and an exit button end the presentation.
5. **Auto-hiding controls and cursor.** The Presenter_Controls and the pointer hide after 2000 ms without pointer activity.
6. **Screen wake lock.** The display stays on while presenting, where the browser allows it.

**What does not change.** The Scene_Painter, Canvas_Layout, Scene_Motion, Scene_Variants, the Preview_Clock rules, Display_Durations, the storyboard JSON format, Saved_Work and its format, subtitles, video export, the layout breakpoints, the Tab_Bar, the scene list, the Web_App_Manifest, and the Service_Worker. No network request and no runtime dependency is added.

**Testable pure logic.** The Key_Map, the Presenter_State reducer, the Control_Visibility logic, the Presentation_Fit, and the Wake_Lock_Policy are pure functions in `src/core/` and are the targets of correctness properties in the design. Criteria marked "(candidate property)" are proposed for property tests. Property numbering continues from P92.

**Decisions.** Choices that the request left open were confirmed by the project owner and are recorded in the Decisions section at the end.

## Glossary

- **SceneBeat**, **Scene**, **Storyboard**, **Display_Duration**, **Player**, **Transcript_Input**: As defined in the `scenebeat-mvp` glossary.
- **Aspect_Ratio**, **Effective_Text**, **Scene_Override**, **Video_Renderer**, **Canvas_Layout**, **Render_Job**: As defined in the `scenebeat-edit-export` glossary.
- **Editing_Session**, **Update_Prompt**, **Update_Gate**, **Launch_Intent**, **Saved_Work**, **Notice_Area**, **Web_App_Manifest**, **Service_Worker**: As defined in the `scenebeat-pwa` glossary.
- **App_Frame**, **App_Bar**, **Preview_Panel**, **Stage_Region**, **Stage_Frame**, **Visual_Viewport**, **Safe_Area_Insets**, **Layout_Mode**, **Compact_Layout**, **Tab_Bar**: As defined in the `scenebeat-app-layout` glossary.
- **Template_Name**: As defined in the `scenebeat-scene-list` glossary.
- **Frame_Size**, **Scene_Painter**, **Scene_Motion**, **Scene_Variant**, **Preview_Canvas**, **Preview_Clock**, **Settled_Frame**, **Settle_Time**, **Exit_Start**, **Exit_Phase**, **Motion_Mode**, **Fallback_View**, **Scene_Text_Alternative**, **Draw_Call_Recording**, **Frame_Input**: As defined in the `scenebeat-scene-visuals` glossary.
- **StageDeps**: The injected browser dependencies of the Player's canvas stage (`src/video/stageDeps.ts`): 2D context factory, frame clock, device pixel ratio, reduced-motion source, and grain tile factory.
- **Project_Repository**: The SceneBeat source repository, including `src/`, `tests/`, and `.kiro/`.
- **Regeneration_Delay**: The 300 ms debounce between the last change of the transcript text and the rebuild of the Storyboard (MVP criterion 1.5).
- **Presenter_Mode**: The state of SceneBeat while the Presentation_Surface is open.
- **Present_Button**: The Player control labelled "Present" that starts Presenter_Mode.
- **Presentation_Surface**: The SceneBeat element shown during Presenter_Mode. It holds the Presentation_Stage, the Scene_Text_Alternative, and the Presenter_Controls, on a black (`#000000`) background, and nothing else of the App_Frame.
- **Presentation_Stage**: The canvas stage inside the Presentation_Surface, in the selected Aspect_Ratio, painted with the Scene_Painter.
- **Fullscreen_Surface**: The Presentation_Surface shown as the browser's fullscreen element through the Fullscreen API (standard or `webkit`-prefixed).
- **Overlay_Surface**: The Presentation_Surface shown as a fixed element that covers the whole Visual_Viewport, used when the Fullscreen API is unavailable or the fullscreen request is rejected (for example Safari on iPhone).
- **Screen_Size**: The CSS pixel size of the Presentation_Surface: the screen size for the Fullscreen_Surface, the Visual_Viewport size for the Overlay_Surface.
- **Presentation_Fit**: The pure SceneBeat module that maps a Screen_Size and an Aspect_Ratio to the size and position of the Presentation_Stage.
- **Letterbox**: The parts of the Presentation_Surface outside the Presentation_Stage, painted black.
- **Advance_Mode**: `manual` or `auto`. **Manual_Advance**: the Advance_Mode `manual`, in which the current Scene changes only on a Navigation_Command. **Auto_Advance**: the Advance_Mode `auto`, in which the current Scene also changes when its Display_Duration ends.
- **Navigation_Command**: One of `next`, `previous`, `first`, `last`, or `exit`.
- **Key_Map**: The pure SceneBeat module that maps a keyboard event (key, auto-repeat flag, modifier keys, and whether focus is on a Presenter_Controls button) to a Navigation_Command or to no command.
- **Presentation_Clicker**: A handheld presenter remote that acts as a keyboard and sends `PageUp` and `PageDown` (some models also `ArrowLeft`, `ArrowRight`, `F5`, `Escape`, `.`, or `b`).
- **Presenter_State**: The pure SceneBeat state of Presenter_Mode: whether it is open, the surface kind (`fullscreen` or `overlay`), the Advance_Mode, and the current Scene index, with a reducer that applies Navigation_Commands, Advance_Mode changes, and open and close events.
- **Presenter_Controls**: The control bar of the Presentation_Surface: "Previous", the position label `<current> / <total>`, "Next", the "Auto-advance" toggle, and "Exit presentation".
- **Pointer_Activity**: A pointer move, pointer down, or touch start on the Presentation_Surface.
- **Control_Visibility**: The pure SceneBeat logic that decides from Pointer_Activity times, the current time, focus, and hover whether the Presenter_Controls and the pointer are shown.
- **Controls_Hide_Delay**: 2000 ms, the time without Pointer_Activity after which the Presenter_Controls and the pointer hide.
- **Wake_Lock**: A screen wake lock (`navigator.wakeLock.request('screen')`) that keeps the display from dimming or sleeping.
- **Wake_Lock_Policy**: The pure SceneBeat logic that decides, from Presenter_Mode, page visibility, and the held lock, when to request and release a Wake_Lock.
- **Presenter_Deps**: The injected browser dependencies of Presenter_Mode: the Fullscreen API, `fullscreenchange` events, the Wake_Lock API, page visibility, keyboard and pointer event targets, timers, and the Screen_Size source.

## Requirements

### Requirement 1: Present Button

**User Story:** As a speaker under time pressure, I want one button next to the preview that starts the show, so that I can go from pasting text to presenting in one click.

#### Acceptance Criteria

1. THE Player SHALL show the Present_Button in the playback controls, after the position label, with the visible text "Present", a presentation icon, and the accessible name "Present full screen".
2. WHILE the Storyboard has no Scenes, THE Player SHALL disable the Present_Button.
3. WHILE a Render_Job is in progress, THE Player SHALL disable the Present_Button, as it disables the other playback controls.
4. WHEN the user activates the Present_Button, THE SceneBeat SHALL open Presenter_Mode within the same user activation, so that the browser accepts the fullscreen request.
5. WHEN the user activates the Present_Button while a Storyboard rebuild is pending within the Regeneration_Delay, THE SceneBeat SHALL build the Storyboard from the current transcript text before Presenter_Mode opens, so that the presentation shows the text the user just pasted.
6. THE Player SHALL show the Present_Button in every Layout_Mode, including the Compact_Layout.

### Requirement 2: Presentation Surface

**User Story:** As a speaker, I want the projector to show only the scene, large and centred on black, so that the audience sees nothing of the editor.

#### Acceptance Criteria

1. WHEN Presenter_Mode opens and the Fullscreen API is available, THE SceneBeat SHALL request fullscreen for the Presentation_Surface element and show the Fullscreen_Surface.
2. IF the Fullscreen API is unavailable, or the fullscreen request is rejected, THEN THE SceneBeat SHALL show the Overlay_Surface instead, with the same content and behaviour as the Fullscreen_Surface except criterion 6.6 (Escape handling).
3. THE Presentation_Surface SHALL show the Presentation_Stage, the Scene_Text_Alternative, and the Presenter_Controls, on a black background, and no other part of the App_Frame (no App_Bar, panels, Tab_Bar, template badge, progress bar, or Notice_Area).
4. THE Presentation_Fit SHALL size the Presentation_Stage to the largest rectangle with the proportion of the selected Aspect_Ratio that fits inside the Screen_Size, centred horizontally and vertically, with no minimum height (candidate property).
5. THE Presentation_Surface SHALL paint the Letterbox black.
6. WHEN the Screen_Size changes during Presenter_Mode (a window resize, an orientation change, or a move to another display), THE SceneBeat SHALL refit the Presentation_Stage and repaint the current frame before the next browser paint.
7. THE Overlay_Surface SHALL cover the Visual_Viewport, including the areas under the Safe_Area_Insets, and SHALL keep the Presenter_Controls inside the Safe_Area_Insets.
8. WHILE Presenter_Mode is open, THE SceneBeat SHALL make the App_Frame inert, so that keyboard focus and pointer input stay inside the Presentation_Surface.

### Requirement 3: Stage Rendering in Presenter Mode

**User Story:** As a speaker, I want the projected scene to look exactly like the preview and the video, so that rehearsal and stage match.

#### Acceptance Criteria

1. THE Presentation_Stage SHALL paint every frame with the Scene_Painter from the same Canvas_Layout and Scene_Motion that the Player and the Video_Renderer use for that Scene and Aspect_Ratio.
2. FOR ALL Frame_Inputs, THE Presentation_Stage SHALL produce a Draw_Call_Recording in logical frame coordinates identical to the Player's Draw_Call_Recording for the same Frame_Input (parity, example-tested as in scene-visuals criterion 21.5).
3. THE Presentation_Stage SHALL size its canvas backing store to the Presentation_Stage CSS size times the device pixel ratio capped at 2, as the Preview_Canvas does.
4. THE Presentation_Stage SHALL use the Motion_Mode rule of the Player: `reduced` when the operating system reports a reduced-motion preference, `full` otherwise.
5. IF the browser cannot create a 2D context for the Presentation_Stage, THEN THE Presentation_Surface SHALL show the Fallback_View of the current Scene scaled to the Presentation_Stage size.
6. WHILE Presenter_Mode is open, THE Player SHALL request no animation frames for its Preview_Canvas, so that only the Presentation_Stage paints.
7. THE Presentation_Stage SHALL request animation frames only while the painted frame changes, as the Player does (scene-visuals criterion 18.6).

### Requirement 4: Starting Scene and Manual Advance

**User Story:** As a speaker, I want each scene to animate in and then stay on screen until I move on, so that the slides follow my voice and not a timer.

#### Acceptance Criteria

1. WHEN Presenter_Mode opens, THE Presenter_State SHALL start at the Player's current Scene with the Advance_Mode `manual`.
2. WHEN Presenter_Mode opens, THE SceneBeat SHALL pause playback and THE Presentation_Stage SHALL play the current Scene's entrance from 0 ms.
3. WHILE the Advance_Mode is `manual`, THE Presentation_Stage SHALL show each Scene's entrance from 0 ms and then hold the Settled_Frame, painting no Exit_Phase (candidate property).
4. WHILE the Advance_Mode is `manual`, THE Presenter_State SHALL change the current Scene only on a Navigation_Command.
5. WHEN a `next` Navigation_Command arrives on a Scene that is not the last Scene, THE Presenter_State SHALL move to the following Scene; WHEN a `previous` Navigation_Command arrives on a Scene that is not the first Scene, THE Presenter_State SHALL move to the preceding Scene.
6. WHEN a `first` Navigation_Command arrives, THE Presenter_State SHALL move to the first Scene; WHEN a `last` Navigation_Command arrives, THE Presenter_State SHALL move to the last Scene.
7. WHEN a `next` Navigation_Command arrives on the last Scene, or a `previous` Navigation_Command arrives on the first Scene, THE Presenter_State SHALL keep the current Scene and THE Presentation_Stage SHALL keep its current frame without replaying the entrance.
8. THE Presenter_State SHALL keep the current Scene index in the range from 0 to the number of Scenes minus 1 for every sequence of events (candidate property).

### Requirement 5: Auto Advance

**User Story:** As a speaker who rehearsed with the preview timing, I want an option to let the scenes run on their own, so that I can talk without pressing a button.

#### Acceptance Criteria

1. THE Presenter_Controls SHALL show an "Auto-advance" toggle button with `aria-pressed` reflecting the Advance_Mode, off when Presenter_Mode opens.
2. WHEN the user turns Auto-advance on, THE Presenter_State SHALL set the Advance_Mode to `auto` and THE SceneBeat SHALL start playback from the current Scene's current elapsed time.
3. WHILE the Advance_Mode is `auto`, THE SceneBeat SHALL advance the Scenes with their Display_Durations and Scene_Motion as the Player does during playback, including the Exit_Phase of every Scene but the last.
4. WHILE the Advance_Mode is `auto`, THE Presenter_State SHALL apply Navigation_Commands as in criteria 4.5 to 4.7 and keep playing from the start of the new Scene.
5. WHEN Auto_Advance reaches the end of the last Scene, THE SceneBeat SHALL stop playback, keep the last Scene's final frame, and set the Advance_Mode to `manual`.
6. WHEN the user turns Auto-advance off, THE Presenter_State SHALL set the Advance_Mode to `manual` and THE SceneBeat SHALL pause playback, holding the paused frame, or the frame at the Exit_Start when paused during the Exit_Phase (scene-visuals criterion 18.2).
7. WHEN the page becomes hidden while the Advance_Mode is `auto`, THE SceneBeat SHALL turn Auto-advance off as in criterion 6.

### Requirement 6: Keyboard and Clicker Navigation

**User Story:** As a speaker holding a clicker, I want the usual presentation keys to work, so that my remote controls the scenes without setup.

#### Acceptance Criteria

1. WHILE Presenter_Mode is open, THE Key_Map SHALL map `ArrowRight`, `ArrowDown`, `PageDown`, ` ` (Space), and `Enter` to `next`; `ArrowLeft`, `ArrowUp`, `PageUp`, and `Backspace` to `previous`; `Home` to `first`; `End` to `last`; and every other key to no command (candidate property).
2. THE Key_Map SHALL map a keyboard event to no command when the Control, Meta, or Alt key is held, so that browser and operating system shortcuts keep working; Shift alone does not change the mapping (candidate property).
3. THE Key_Map SHALL map an auto-repeated keyboard event (`repeat` true) to no command, so that a held key or a bouncing clicker moves one Scene per press (candidate property).
4. WHILE keyboard focus is on a Presenter_Controls button, THE Key_Map SHALL map `Enter` and Space to no command, so that those keys activate the focused button instead.
5. WHEN a keyboard event maps to a Navigation_Command, THE SceneBeat SHALL apply the command and prevent the browser's default action for that event (scrolling, history navigation).
6. WHEN the user presses `Escape` on the Overlay_Surface, THE Key_Map SHALL map the event to `exit`; on the Fullscreen_Surface, THE SceneBeat SHALL leave `Escape` to the browser, which leaves fullscreen and ends Presenter_Mode by criterion 8.1.
7. WHILE Presenter_Mode is open, THE SceneBeat SHALL consume `F5` and Shift+`F5` without reloading the page, so that a Presentation_Clicker's "start show" button does not end the presentation.
8. WHILE Presenter_Mode is closed, THE SceneBeat SHALL leave every key listed in this requirement to its existing behaviour in the App_Frame.

### Requirement 7: Auto-Hiding Controls and Pointer

**User Story:** As a speaker, I want the buttons and the mouse pointer to disappear while I talk and come back when I move the mouse, so that the audience sees a clean screen.

#### Acceptance Criteria

1. WHEN Presenter_Mode opens, THE Control_Visibility SHALL show the Presenter_Controls and the pointer.
2. WHEN the Controls_Hide_Delay passes without Pointer_Activity, THE Control_Visibility SHALL hide the Presenter_Controls and the pointer (`cursor: none` on the Presentation_Surface) (candidate property).
3. WHEN Pointer_Activity occurs, THE Control_Visibility SHALL show the Presenter_Controls and the pointer and restart the Controls_Hide_Delay (candidate property).
4. WHILE keyboard focus is inside the Presenter_Controls, or the pointer is over the Presenter_Controls, THE Control_Visibility SHALL keep the Presenter_Controls and the pointer shown (candidate property).
5. WHEN the user presses `Tab` or Shift+`Tab` on the Presentation_Surface, THE Control_Visibility SHALL show the Presenter_Controls and restart the Controls_Hide_Delay.
6. THE Control_Visibility SHALL leave the Presenter_Controls hidden on a keyboard Navigation_Command, so that clicker presses do not flash the controls on screen.
7. WHEN the Presenter_Controls hide, THE SceneBeat SHALL hide them from view and pointer input while keeping the position label in the accessibility tree.
8. WHEN a pointer click or tap lands on the Presentation_Stage, THE SceneBeat SHALL show the Presenter_Controls and leave the current Scene unchanged.
9. WHILE the Motion_Mode is `full`, THE Presentation_Surface SHALL fade the Presenter_Controls in and out over 200 ms; WHILE the Motion_Mode is `reduced`, THE Presentation_Surface SHALL show and hide the Presenter_Controls without a transition.

### Requirement 8: Exiting the Presentation

**User Story:** As a speaker, I want to leave the show at any time and find the editor where I left it, so that I can fix a scene and present again.

#### Acceptance Criteria

1. WHEN the browser leaves fullscreen for the Fullscreen_Surface (Escape, a browser control, or a system gesture), THE SceneBeat SHALL close Presenter_Mode.
2. WHEN the user activates "Exit presentation" in the Presenter_Controls, or an `exit` Navigation_Command arrives, THE SceneBeat SHALL leave fullscreen (for the Fullscreen_Surface) and close Presenter_Mode.
3. WHEN Presenter_Mode closes, THE Player SHALL show the Scene that was current in Presenter_Mode, with playback paused, holding that Scene's Settled_Frame.
4. WHEN Presenter_Mode closes, THE SceneBeat SHALL remove the Presentation_Surface, make the App_Frame interactive again, and move keyboard focus to the Present_Button.
5. WHEN Presenter_Mode closes, THE SceneBeat SHALL release the Wake_Lock it holds and remove the keyboard and pointer listeners of Presenter_Mode.
6. THE SceneBeat SHALL close Presenter_Mode at most once per opening, when two exit events arrive together (for example "Exit presentation" followed by the `fullscreenchange` event it causes) (candidate property).

### Requirement 9: Screen Wake Lock

**User Story:** As a speaker, I want the laptop screen to stay on while I present in manual mode, so that the projector does not go dark during a long answer.

#### Acceptance Criteria

1. WHEN Presenter_Mode opens and the Wake_Lock API is available, THE SceneBeat SHALL request a Wake_Lock.
2. IF the Wake_Lock API is unavailable, or the Wake_Lock request is rejected, THEN THE SceneBeat SHALL continue Presenter_Mode without a Wake_Lock and show no message.
3. WHEN the page becomes visible again during Presenter_Mode and no Wake_Lock is held, THE SceneBeat SHALL request a Wake_Lock again.
4. WHEN the browser releases the Wake_Lock while the page is visible during Presenter_Mode, THE SceneBeat SHALL request a Wake_Lock at most once more until the page is hidden and visible again, so that a refusing browser is not asked in a loop.
5. THE Wake_Lock_Policy SHALL hold or request a Wake_Lock only while Presenter_Mode is open and the page is visible, and SHALL release any held Wake_Lock when Presenter_Mode closes (candidate property).

### Requirement 10: Interaction with the Rest of the App

**User Story:** As a speaker, I want nothing in the background to change the show, so that the presentation is never interrupted.

#### Acceptance Criteria

1. WHILE Presenter_Mode is open, THE SceneBeat SHALL defer every Launch_Intent (shortcut, share target, or launch queue) until Presenter_Mode closes, as it defers them during a Render_Job (pwa criterion 16.4).
2. WHILE Presenter_Mode is open, THE Update_Gate SHALL disable the Update_Prompt's "Reload" button, as it does during a Render_Job.
3. WHEN Presenter_Mode opens during an Editing_Session, THE SceneBeat SHALL keep the Editing_Session and its draft text unchanged, and THE Presentation_Stage SHALL show the saved Effective_Text of each Scene.
4. IF the Storyboard changes during Presenter_Mode, THEN THE Presenter_State SHALL keep the current Scene index when it is still in range and move to the last Scene otherwise, and THE Presentation_Stage SHALL replay that Scene's entrance from 0 ms.
5. IF the Storyboard becomes empty during Presenter_Mode, THEN THE SceneBeat SHALL close Presenter_Mode as in Requirement 8.
6. THE SceneBeat SHALL leave the Saved_Work, the Aspect_Ratio, the export settings, and the Scene_Overrides unchanged by opening, using, and closing Presenter_Mode.
7. THE SceneBeat SHALL keep the Advance_Mode and every Presenter_Mode setting in memory only, and SHALL start every Presenter_Mode in Manual_Advance.

### Requirement 11: Accessibility

**User Story:** As a presenter who uses a keyboard or a screen reader, I want to start, follow, and leave the presentation without a mouse.

#### Acceptance Criteria

1. THE Present_Button SHALL be reachable with `Tab` and activatable with `Enter` and Space.
2. THE Presentation_Surface SHALL have `role="dialog"`, `aria-modal="true"`, and the accessible name "Presentation", and SHALL move keyboard focus onto itself when Presenter_Mode opens.
3. WHILE Presenter_Mode is open, THE Presentation_Surface SHALL keep `Tab` focus within the Presenter_Controls and the Presentation_Surface.
4. WHEN the Presenter_Controls hide while keyboard focus is on one of their buttons, THE SceneBeat SHALL move keyboard focus to the Presentation_Surface, so that `Enter` and Space map to `next` again.
5. THE Presentation_Surface SHALL hide the Presentation_Stage canvas from assistive technology and SHALL contain a Scene_Text_Alternative with the Template_Name and the full Effective_Text of the current Scene.
6. THE Presentation_Surface SHALL announce the position `<current> / <total>` through a polite live region when the current Scene changes, and SHALL keep the Scene_Text_Alternative out of live announcements.
7. THE Presenter_Controls buttons SHALL each have an accessible name ("Previous scene", "Next scene", "Auto-advance", "Exit presentation") and a visible focus indicator with a contrast ratio of at least 3:1 against black.

### Requirement 12: Browser Layer, Offline, and Pure Logic

**User Story:** As a developer, I want every browser API of Presenter_Mode injected and the decisions in pure functions, so that jsdom tests cover the feature without a real screen.

#### Acceptance Criteria

1. THE SceneBeat SHALL receive the Fullscreen API, `fullscreenchange` events, the Wake_Lock API, page visibility, the Screen_Size source, and the timers of Presenter_Mode through Presenter_Deps, with a default that has no Fullscreen API and no Wake_Lock API (the Overlay_Surface without a Wake_Lock), as the other deps objects do.
2. THE Project_Repository SHALL build the real Presenter_Deps in one browser module that only `src/main.tsx` imports, never a test, supporting both the standard and the `webkit`-prefixed Fullscreen API.
3. THE Project_Repository SHALL implement the Key_Map, the Presenter_State reducer, the Control_Visibility logic, the Presentation_Fit, and the Wake_Lock_Policy as pure, deterministic modules in `src/core/` with no I/O, DOM, React, or clock access.
4. THE Presentation_Stage SHALL receive its 2D context, frame clock, device pixel ratio, reduced-motion source, and grain tile through the existing StageDeps.
5. THE SceneBeat SHALL run Presenter_Mode with no network request, so that Presenter_Mode works offline after the first visit.
6. THE Project_Repository SHALL add no runtime dependency for Presenter_Mode.
7. IF a Presenter_Deps call throws or its promise rejects, THEN THE SceneBeat SHALL treat the API as unavailable for that call and continue, as in criteria 2.2 and 9.2.

### Requirement 13: Testing

**User Story:** As a developer, I want Presenter_Mode pinned by fast tests, so that a later change cannot break the show on stage.

#### Acceptance Criteria

1. THE Project_Repository SHALL implement each correctness property chosen in the design as one fast-check property test file `tests/properties/pNN-<name>.property.test.ts` with at least 100 runs, numbered from P92, each carrying the `Feature: scenebeat-presenter-mode, Property N: <text>` comment and its `**Validates: Requirements X.Y**` line.
2. THE Project_Repository SHALL contain component tests with fake Presenter_Deps covering: opening with a fake Fullscreen API, falling back to the Overlay_Surface when the API is missing and when the request rejects, the disabled Present_Button with no Scenes and during a Render_Job, Presentation_Clicker keys (`PageDown`, `PageUp`), exit through "Exit presentation", Escape on the Overlay_Surface, and a fake `fullscreenchange`, the Player state and focus after exit, and the Wake_Lock request, rejection, and re-request on visibility.
3. THE Project_Repository SHALL contain a parity test that paints the same Scene and elapsed time on the Player stage and the Presentation_Stage with recording fake contexts and checks equal Draw_Call_Recordings after removing the backing-store scale.
4. THE Project_Repository SHALL contain a component test that, with a fake frame clock in Manual_Advance, advances time past the Display_Duration and checks that the current Scene does not change and no Exit_Phase frame is painted.
5. THE Project_Repository SHALL document, in the design, a manual check covering: Chrome, Edge, and Safari on macOS with a second display or projector; a Presentation_Clicker sending `PageUp` and `PageDown`; Safari on iPhone (Overlay_Surface); an iPad; reduced motion turned on; the Wake_Lock with the laptop idle for longer than its screen timeout; and a 4K display at device pixel ratio 1 and 2.

### Requirement 14: Changes to Earlier Specs and Scope

**User Story:** As the project owner, I want the scope changes stated exactly, so that nobody follows an outdated exclusion.

#### Acceptance Criteria

1. THE SceneBeat specs SHALL treat these earlier scope exclusions as narrowed by this spec: the `scenebeat-scene-visuals` exclusion of changes to the playback controls (scene-visuals criterion 22.4) and the `scenebeat-app-layout` exclusion of new controls other than the Tab_Bar, both narrowed only to allow the Present_Button and the Presentation_Surface of this spec.
2. THE Project_Repository SHALL update the steering files to match this spec: in `product.md`, a Presenter_Mode item and its scope; in `tech.md`, Presenter_Deps and the pure modules; in `structure.md`, the new `src/core/` modules, the browser module, and the components.
3. THE SceneBeat scope of this spec SHALL exclude: speaker notes, a second-screen or presenter view (Presentation API), a timer or countdown overlay, a laser pointer or drawing, remote control from a phone, recording the presentation, editing Scenes during Presenter_Mode, persisting Presenter_Mode settings, a blackout key, tap or swipe navigation on the Presentation_Stage, looping playback, and audio.

## Candidate Correctness Properties

Numbering continues from P91 (`scenebeat-scene-visuals`). The design chooses the final list and the pure functions that carry them.

- **P92: Key map model.** For any keyboard event (any key string, auto-repeat flag, modifier combination, and focus target), the Key_Map returns the command of the table in criterion 6.1 when no Control, Meta, or Alt key is held, the event is not auto-repeated, and `Enter` or Space is not pressed on a focused button, and no command otherwise; `Escape` maps to `exit` on the Overlay_Surface and while the fullscreen request is pending, and to no command on the fullscreen surface. Validates 6.1 to 6.4, 6.6.
- **P93: Presenter state stays in range and only moves on commands in manual mode.** For any number of Scenes (at least 1), any start index, and any sequence of Navigation_Commands, Advance_Mode changes, clock ticks, and Storyboard size changes, the current index stays in [0, total − 1], `next` and `previous` move by exactly one except at the ends, `first` and `last` reach the ends, and in Manual_Advance no tick changes the index. Validates 4.4 to 4.8, 10.4.
- **P94: Manual hold never exits.** For any Scene, Display_Duration, and time after entering in Manual_Advance, the Preview_Clock elapsed time is at most the Settle_Time and no further frames are needed after it. Validates 4.3.
- **P95: Presentation fit.** For any Screen_Size of at least 1x1 CSS px and any Aspect_Ratio, the Presentation_Stage has the Aspect_Ratio's proportion, lies inside the Screen_Size, is centred, and touches both edges of at least one axis. Validates 2.4.
- **P96: Control visibility model.** For any sequence of Pointer_Activity times, focus and hover changes, keyboard Navigation_Commands, and query times, the Presenter_Controls and the pointer are shown exactly when the last Pointer_Activity (or opening, or `Tab`) is less than 2000 ms before the query time, or focus or hover is inside the Presenter_Controls. Validates 7.1 to 7.6.
- **P97: Wake lock policy.** For any sequence of open, close, visibility, grant, rejection, and release events, the Wake_Lock_Policy requests a lock only while Presenter_Mode is open and the page is visible, makes at most two requests per visible period, and holds no lock after close. Validates 9.1 to 9.5.
- **P98: Single close.** For any interleaving of "Exit presentation", `exit` commands, and `fullscreenchange` events, the Presenter_State reducer emits exactly one close per opening, and after close the playback state is paused at the last presented index. Validates 8.1 to 8.3, 8.6.

Frame parity (criterion 3.2) is covered by the parity example test of criterion 13.3, because it reuses the Scene_Painter whose determinism P80 already covers.

## Decisions

The following choices were confirmed by the project owner. The requirements above already follow them.

1. **Device pixel ratio cap.** The Presentation_Stage keeps the cap of 2 used by the Preview_Canvas. A 4K display at ratio 2 already gets a 3840x2160 backing store, and a higher cap would exceed the paint budget of scene-visuals criterion 19.1 (criterion 3.3, checked manually by criterion 13.5).
2. **Starting Scene.** One "Present" button that starts at the Player's current Scene; `Home` jumps to the first Scene (criteria 1.1, 4.1).
3. **Position indicator.** The position `<current> / <total>` appears only in the Presenter_Controls and hides with them. No persistent scene number or progress dots (criteria 2.3, 7.7).
4. **Timer.** No elapsed timer or countdown (criterion 14.3).
5. **Template badge.** Hidden in Presenter_Mode (criterion 2.3).
6. **Click or tap on the stage.** Shows the Presenter_Controls only and never changes the Scene (criteria 7.8, 14.3).
7. **Space and Enter.** Both map to `next` in Manual_Advance and Auto_Advance (criteria 5.4, 6.1).
8. **`F5`.** `F5` and Shift+`F5` are consumed during Presenter_Mode (criterion 6.7).
9. **Blackout key.** None (criteria 6.1, 14.3).
10. **Hidden page.** Auto-advance turns off when the page becomes hidden (criterion 5.7).
11. **End of Auto_Advance.** Playback stops on the last Scene and returns to Manual_Advance; no loop (criteria 5.5, 14.3).
12. **Start shortcut.** No keyboard shortcut starts Presenter_Mode (criterion 1.1).
13. **Auto-repeat.** Auto-repeated key events are ignored (criterion 6.3).
14. **Interaction with the rest of the app.** Launch_Intents are deferred, the Update_Prompt's "Reload" is disabled, and an open Editing_Session is kept unchanged during Presenter_Mode, as written in criteria 10.1 to 10.3.
