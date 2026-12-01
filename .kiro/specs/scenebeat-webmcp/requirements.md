# Requirements Document

## Introduction

This feature lets AI agents that run in the user's browser operate SceneBeat through WebMCP. SceneBeat registers a fixed set of Agent_Tools with the page's Model_Context, so that an agent can read the storyboard, change the transcript and the scenes, preview and present, and start the exports, with the same results the user gets from the UI. It builds on `.kiro/specs/scenebeat-mvp/`, `scenebeat-edit-export/`, `scenebeat-pwa/`, `scenebeat-app-layout/`, `scenebeat-scene-list/`, `scenebeat-scene-visuals/`, `scenebeat-presenter-mode/`, and `scenebeat-install-showcase/`. All their requirements remain in force; this spec adds no UI control and changes no existing behaviour, except the Replace_Confirmation message for agent requests (criterion 7.3) and the optional origin trial tag in the HTML entry page (Requirement 2).

**Current state (the starting point).** `src/components/App.tsx` owns the app state: the transcript text (rebuilt into the Storyboard after the 300 ms Regeneration_Delay), the Scene_Overrides (changed through `chooseTemplate`, `setEditedText`, and `resetSceneOverride` in `src/core/overrides.ts`), the Aspect_Ratio, the Download_Choices, playback (`usePlayback`), the Render_Job status (`renderStatusReducer`), Presenter_Mode (`usePresenter`), and the Replace_Confirmation for Launch_Intents (`useLaunchIntent`, decided by `resolveLaunch` in `src/core/launchParams.ts`). The subtitle, storyboard, and video downloads are started inside `src/components/ExportPanel.tsx` after the storyboard passes `validateStoryboard`. Saved_Work is written 500 ms after any change of that state. Browser APIs reach the app through injected deps (`PwaDeps`, `LayoutDeps`, `StageDeps`, `PresenterDeps`). Nothing in the app talks to an agent today.

**Research basis.**

- Chrome for Developers, "WebMCP imperative API" (https://developer.chrome.com/docs/ai/webmcp/imperative-api, published May 18, 2026, updated November 26, 2026): tools are registered with `document.modelContext.registerTool({ name, description, inputSchema, outputSchema, annotations, execute }, { signal })`, where `inputSchema` and `outputSchema` are JSON Schema (`outputSchema` from Chrome 159); `annotations` are `readOnlyHint`, `untrustedContentHint`, `consequentialHint` (lets agents and browsers require user confirmation), and `debugging` (Chrome 156); `execute(input, { signal })` receives an `AbortSignal` for cancellation; aborting the registration signal unregisters the tool, without breaking in-flight executions from Chrome 153; `waitForToolsUntil(promise)` (Chrome 160) tells agents that registration is still running; `getTools()` lists tools; JSON-string input arguments are deprecated from Chrome 155; tools are same-origin only unless `exposedTo` lists other origins.
- Chrome for Developers, "Secure your WebMCP tools" (https://developer.chrome.com/docs/ai/webmcp/secure-tools): mark tools that return user-generated content with `untrustedContentHint`, mark high-stakes or non-reversible tools with `consequentialHint`, mark state-free tools with `readOnlyHint`, expose tools to other origins only deliberately, and keep within about 500 characters per tool description, 150 per parameter description, 30 per tool or parameter name, and 1,500 per tool output.
- Angular issue 68947 (https://github.com/angular/angular/issues/68947): `navigator.modelContext` is deprecated since Chrome 150 in favour of `document.modelContext`.
- The WebMCP origin trial runs from Chrome 149 (https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241). The W3C Web Machine Learning Community Group draft is at https://webmachinelearning.github.io/webmcp/. WebMCP also has a declarative API based on HTML forms; this spec uses the imperative API only (Decision 4).

**What changes.**

1. **Tool registration.** Where a Model_Context exists, SceneBeat registers the Tool_Catalog once per App mount and unregisters it on unmount. Where none exists, it does nothing.
2. **Tool_Catalog.** Nineteen Agent_Tools: three Read_Tools (`get_storyboard`, `get_settings`, `get_status`) and sixteen Write_Tools for the transcript, the scenes, the Aspect_Ratio, playback, Presenter_Mode, and the exports.
3. **Tool_Gate.** Write_Tools return a Tool_Error instead of acting while the UI would not allow the same action: during a Render_Job, during Presenter_Mode, while a Replace_Confirmation is open, and during an Editing_Session.
4. **Same paths as the UI.** Every Write_Tool changes the app through the same core functions and React state as the matching UI control, so the Storyboard, Saved_Work, playback, and exports end up identical.
5. **Origin trial token.** The build adds `<meta http-equiv="origin-trial">` to the HTML entry page only when a token is configured.

**What does not change.** The Storyboard JSON, Saved_Work and its format, the override rules, the Scene_Painter and the video, the subtitle and storyboard files and their names, the layout, the scene list, Presenter_Mode behaviour, the Web_App_Manifest, the Service_Worker configuration, and `public/_headers`. No network request and no runtime dependency are added.

**Testable pure logic.** The Tool_Catalog, the Input_Validator, the Tool_Gate, the Result_Shaper, the Storyboard_Page projection, the Transcript_Resolution, the Context_Detector, and the Origin_Trial_Injector are pure functions. Criteria marked "(candidate property)" are proposed for property tests. Property numbering continues from P105.

**Decisions.** Choices made by the project owner are recorded in the Decisions section (Decisions 1 to 8); choices this document makes where the request was silent or asked for a decision follow them. No item is open.

## Glossary

- **SceneBeat**, **Scene**, **Storyboard**, **Display_Duration**, **Player**, **Transcript_Input**, **Storyboard_List**, **Storyboard_Validator**: As defined in the `scenebeat-mvp` glossary.
- **Automatic_Scene**, **Source_Text**, **Scene_Override**, **Edited_Text**, **Manual_Template**, **Effective_Text**, **Template_Source**, **Occurrence_Rank**, **Aspect_Ratio**, **Export_Panel**, **Render_Job**, **Video_Renderer**, **Video_Container**, **Export_Timestamp**: As defined in the `scenebeat-edit-export` glossary.
- **Editing_Session**, **Saved_Work**, **Launch_Intent**, **Replace_Confirmation**, **Notice_Area**, **Web_App_Manifest**, **Service_Worker**, **Production_Build**, **Dev_Server**: As defined in the `scenebeat-pwa` glossary.
- **Active_Panel**, **Layout_Mode**: As defined in the `scenebeat-app-layout` glossary.
- **Edited_Scene**, **Current_Scene**, **Scene_Row**, **Template_Chip**, **Edited_Marker**: As defined in the `scenebeat-scene-list` glossary.
- **Regeneration_Delay**, **Presenter_Mode**, **Present_Button**, **Presentation_Surface**, **Fullscreen_Surface**, **Overlay_Surface**, **Advance_Mode**, **Wake_Lock**, **Presenter_Deps**: As defined in the `scenebeat-presenter-mode` glossary.
- **Project_Repository**: The SceneBeat source repository, including `src/`, `tests/`, `scripts/`, `public/`, `.github/`, and `.kiro/`.
- **WebMCP**: The Web Model Context Protocol browser API through which a web page offers tools to AI agents running in the browser.
- **Agent**: Software acting for the user inside the browser (a browser assistant or an extension) that discovers and executes the page's tools through WebMCP.
- **Model_Context**: The WebMCP object of the page, `document.modelContext`, or, only when that is absent, the deprecated `navigator.modelContext`, with at least a `registerTool` function.
- **Context_Detector**: The pure SceneBeat function that picks the Model_Context from a description of the `document` and `navigator` members, or reports that WebMCP is unsupported.
- **WebMcp_Deps**: The injected browser dependencies of this feature: the Model_Context (or none) and the `waitForToolsUntil` function when present. The default has no Model_Context.
- **Agent_Tool**: One tool SceneBeat registers: a name, a description, an `inputSchema`, an optional `outputSchema`, `annotations`, and an `execute` function.
- **Tool_Catalog**: The fixed, ordered list of all Agent_Tool definitions of Requirement 3, held as pure data with one `run` function per tool.
- **Read_Tool**: An Agent_Tool with `readOnlyHint: true`; it changes no app state.
- **Write_Tool**: An Agent_Tool with `readOnlyHint: false`.
- **Tool_Input**: The value an Agent passes to `execute`.
- **Input_Validator**: The pure SceneBeat function that checks a Tool_Input against the input rules of one Agent_Tool and returns the typed input or a Tool_Error.
- **Tool_Result**: The value `execute` resolves to: a Tool_Success or a Tool_Error, a plain JSON-serializable object.
- **Tool_Success**: A Tool_Result of the form `{ "ok": true, ... }` with the fields listed for its tool.
- **Tool_Error**: A Tool_Result of the form `{ "ok": false, "error": { "code": <Error_Code>, "message": <text> } }`, plus the extra fields this document names for some codes.
- **Error_Code**: One of `invalid_input`, `out_of_range`, `empty_text`, `scene_changed`, `no_scenes`, `rendering`, `presenting`, `confirmation_pending`, `editing`, `video_unsupported`, `validation_failed`, `user_declined`, `superseded`, `aborted`, `internal_error`.
- **App_Snapshot**: The plain-data view of the app state that tools read: the transcript text, the Storyboard, which Scenes are Edited_Scenes, the Current_Scene index, whether playback runs, the Aspect_Ratio, the Download_Choices, video support, the Render_Job status, the Presenter_Mode state, whether a Replace_Confirmation is open, and whether an Editing_Session is open.
- **Tool_Gate**: The pure SceneBeat function that takes an Agent_Tool name and an App_Snapshot and returns either "allowed" or the blocking Error_Code of Requirement 5.
- **Result_Shaper**: The pure SceneBeat functions that build each Tool_Result from an App_Snapshot and an outcome.
- **Scene_Summary**: The agent view of one Scene: `index`, `text` (the Effective_Text), `template`, `template_source`, `duration_ms`, and `edited`.
- **Storyboard_Page**: The part of the Scene_Summaries that `get_storyboard` returns for a `start` index and a `limit`.
- **Transcript_Resolution**: The decision, made by `resolveLaunch`, whether a transcript tool applies its new transcript directly, needs the Replace_Confirmation, or changes nothing.
- **Agent_Confirmation**: A Replace_Confirmation opened for a transcript tool call instead of a Launch_Intent.
- **Download_Choices**: The export format (`video`, `subtitles`, or `storyboard-json`) and the subtitle format (`srt` or `vtt`) chosen in the Export_Panel and kept in Saved_Work.
- **Origin_Trial_Token**: The WebMCP origin trial token for the SceneBeat production origin, read at build time from the environment variable `VITE_WEBMCP_ORIGIN_TRIAL`.
- **Origin_Trial_Injector**: The pure build-time function that turns an optional Origin_Trial_Token into the `<meta http-equiv="origin-trial">` tag, nothing, or a build error.

## Requirements

### Requirement 1: Feature Detection and Registration

**User Story:** As a user with a browser agent, I want SceneBeat to offer its tools to my agent when my browser supports WebMCP, so that I can ask the agent to work in SceneBeat for me.

#### Acceptance Criteria

1. THE Context_Detector SHALL pick `document.modelContext` when it is an object with a `registerTool` function, otherwise `navigator.modelContext` when it is an object with a `registerTool` function, and otherwise report WebMCP as unsupported.
2. FOR ALL combinations of present, missing, non-object, and throwing `document.modelContext` and `navigator.modelContext` members, THE Context_Detector SHALL return the result of criterion 1.1 without throwing (candidate property).
3. WHEN the App mounts with a Model_Context in its WebMcp_Deps, THE SceneBeat SHALL register every Agent_Tool of the Tool_Catalog once, in catalog order, each with the `signal` of one AbortController owned by that mount.
4. WHEN the App unmounts, THE SceneBeat SHALL abort that AbortController, so that every Agent_Tool it registered is unregistered.
5. WHERE the Model_Context provides `waitForToolsUntil`, THE SceneBeat SHALL pass it a promise that settles when every `registerTool` call of the mount has returned, resolved, or failed.
6. IF a `registerTool` call throws or rejects, THEN THE SceneBeat SHALL continue registering the remaining Agent_Tools and SHALL show no message and change no app state.
7. WHILE WebMCP is unsupported, THE SceneBeat SHALL register nothing, show nothing, and behave exactly as without this feature.
8. THE SceneBeat SHALL register the Agent_Tools without `exposedTo`, so that only same-origin documents and the browser's Agents can see them.
9. THE Agent_Tools SHALL read the current App_Snapshot at the time of each `execute` call, so that the registered tools stay valid without re-registration while the app state changes.
10. WHILE the Dev_Server runs, THE SceneBeat SHALL register the Agent_Tools under the same rules as the Production_Build.

### Requirement 2: Origin Trial Token

**User Story:** As the project owner, I want the build to include the WebMCP origin trial token only when I configure one, so that the trial works on the production site and every other build stays unchanged.

#### Acceptance Criteria

1. WHEN `pnpm build` or the Dev_Server runs with `VITE_WEBMCP_ORIGIN_TRIAL` set to a non-blank value, THE Origin_Trial_Injector SHALL add exactly one `<meta http-equiv="origin-trial" content="<token>">` element to the `<head>` of the HTML entry page, with the token trimmed.
2. WHILE `VITE_WEBMCP_ORIGIN_TRIAL` is unset, empty, or only whitespace, THE Origin_Trial_Injector SHALL leave the HTML entry page without any `origin-trial` element.
3. IF the trimmed token contains a character other than `A` to `Z`, `a` to `z`, `0` to `9`, `+`, `/`, or `=`, or is longer than 4096 characters, THEN THE Origin_Trial_Injector SHALL fail the build with a message naming `VITE_WEBMCP_ORIGIN_TRIAL` and SHALL NOT print the token.
4. FOR ALL token strings, THE Origin_Trial_Injector SHALL return no tag for blank input, exactly one tag whose `content` equals the trimmed token for valid input, and an error for invalid input, without throwing (candidate property).
5. THE deploy workflow SHALL set `VITE_WEBMCP_ORIGIN_TRIAL` from the repository variable `WEBMCP_ORIGIN_TRIAL_TOKEN`, and SHALL build without the tag when that variable is not set.
6. THE CI workflow SHALL build without an Origin_Trial_Token.
7. WHILE the page has no valid Origin_Trial_Token and the browser exposes a Model_Context (for example through a Chrome flag or a later default), THE SceneBeat SHALL register the Agent_Tools as in Requirement 1.
8. THE Production_Build SHALL keep every other element of the HTML entry page, the Web_App_Manifest, the Service_Worker precache rules, and `public/_headers` unchanged.

### Requirement 3: Tool Catalog

**User Story:** As an Agent, I want a small set of clearly named and described tools with exact schemas and honest safety hints, so that I can pick the right tool and the browser can ask the user before consequential actions.

#### Acceptance Criteria

1. THE Tool_Catalog SHALL contain exactly these Agent_Tools, in this order, with these annotations (R = `readOnlyHint`, U = `untrustedContentHint`, C = `consequentialHint`; `debugging` is `false` for all):

   | # | Name | R | U | C | Input (all fields optional unless marked required) | Purpose |
   |---|---|---|---|---|---|---|
   | 1 | `get_storyboard` | true | true | false | `start` integer ≥ 0 (default 0), `limit` integer 1 to 25 (default 10) | Scene_Summaries of one Storyboard_Page |
   | 2 | `get_settings` | true | false | false | none | Aspect_Ratio, Download_Choices, video support |
   | 3 | `get_status` | true | false | false | none | Current_Scene, playback, Presenter_Mode, Render_Job, open dialogs and editors |
   | 4 | `set_transcript` | false | false | true | `text` string (required) | Replace the transcript |
   | 5 | `load_sample` | false | false | true | none | Replace the transcript with the sample |
   | 6 | `clear_transcript` | false | false | true | none | Clear the transcript and scene edits |
   | 7 | `set_scene_template` | false | false | false | `index` (required), `template` (required), `expected_text` | Force a Scene_Template |
   | 8 | `set_scene_text` | false | false | false | `index` (required), `text` (required), `expected_text` | Edit a Scene's text |
   | 9 | `reset_scene` | false | false | false | `index` (required), `expected_text` | Remove a Scene's edits |
   | 10 | `set_aspect_ratio` | false | false | false | `ratio` (required) | Choose the Aspect_Ratio |
   | 11 | `select_scene` | false | false | false | `index` (required) | Make a Scene the Current_Scene |
   | 12 | `play` | false | false | false | none | Start playback |
   | 13 | `pause` | false | false | false | none | Pause playback |
   | 14 | `start_presentation` | false | false | false | `advance` (`manual` or `auto`, default `manual`) | Open Presenter_Mode |
   | 15 | `stop_presentation` | false | false | false | none | Close Presenter_Mode |
   | 16 | `export_subtitles` | false | false | true | `format` (`srt` or `vtt`, default the subtitle format of the Download_Choices) | Download a subtitle file |
   | 17 | `export_storyboard_json` | false | false | true | none | Download the storyboard JSON |
   | 18 | `start_video_export` | false | false | true | none | Start a Render_Job |
   | 19 | `cancel_video_export` | false | false | false | none | Cancel the running Render_Job |

2. THE Tool_Catalog SHALL define `index` and `start` as zero-based Scene positions (the Storyboard JSON `index`), `template` as one of `big-number`, `keyword-highlight`, `quote`, `timeline`, and `ratio` as one of `16:9`, `9:16`, `1:1`, `4:5`.
3. THE Tool_Catalog SHALL give every Agent_Tool an `inputSchema` of JSON Schema type `object` that lists every input field with its type, bounds, and `enum` values, marks the required fields in `required`, and sets `additionalProperties` to `false`.
4. THE Tool_Catalog SHALL give `get_storyboard`, `get_settings`, and `get_status` an `outputSchema` that describes their Tool_Success fields, and SHALL give no `outputSchema` to the Write_Tools.
5. THE Tool_Catalog SHALL use tool names and input field names in `snake_case` of at most 30 characters, unique tool names, tool descriptions of at most 500 characters, and input field descriptions of at most 150 characters, all in English.
6. THE Tool_Catalog SHALL describe in each Write_Tool's description the app states in which the tool returns a Tool_Error (Requirement 5), and in `get_storyboard`'s description that scene text is user content.
7. THE Tool_Catalog SHALL hold only pure data and pure functions over an App_Snapshot, with no React, DOM, or browser API, so that tests can check every definition without a browser.

### Requirement 4: Input Validation and Results

**User Story:** As the maintainer, I want every tool call checked and answered with a structured result, so that no Agent input can break the app or leave it half changed.

#### Acceptance Criteria

1. WHEN `execute` is called, THE Input_Validator SHALL check the Tool_Input against the rules of criteria 3.1 to 3.3 before the tool reads or changes any app state.
2. WHERE a Tool_Input arrives as a JSON string (the form deprecated from Chrome 155), THE Input_Validator SHALL parse the string as JSON and validate the parsed value; a string that does not parse as a JSON object counts as invalid.
3. IF a Tool_Input is not an object, has a field not listed for the tool, lacks a required field, or has a field of the wrong type, out of its bounds, or outside its `enum`, THEN THE Agent_Tool SHALL return the Tool_Error `invalid_input` naming the first offending field, and SHALL change nothing.
4. THE Input_Validator SHALL accept `undefined` and `{}` as the Tool_Input of tools without required fields, and SHALL accept only integers (no fractions, `NaN`, infinities, or numeric strings) for `index`, `start`, and `limit`.
5. IF the `text` of `set_transcript` is longer than 200,000 UTF-16 code units, or the `text` or `expected_text` of a scene tool is longer than 2,000 UTF-16 code units, THEN THE Agent_Tool SHALL return the Tool_Error `invalid_input`.
6. FOR ALL values and all Agent_Tools, THE Input_Validator SHALL return the typed input exactly when a reference check of criteria 3.1 to 3.3, 4.4, and 4.5 accepts the value, and the Tool_Error `invalid_input` otherwise, without throwing (candidate property).
7. THE Agent_Tool SHALL resolve every `execute` call to a Tool_Result and SHALL never throw or reject; IF an unexpected exception occurs inside a tool, THEN THE Agent_Tool SHALL return the Tool_Error `internal_error` with a generic message and no exception text.
8. THE Result_Shaper SHALL give every Tool_Error an English `message` of at most 150 characters that contains no transcript or Scene text.
9. FOR ALL App_Snapshots and outcomes, THE Result_Shaper SHALL return a Tool_Result made only of `null`, booleans, finite numbers, strings, arrays, and plain objects, equal to itself after `JSON.parse(JSON.stringify(result))`, with exactly the fields this document lists for that tool and outcome (candidate property).
10. WHEN a Write_Tool request would leave the app state unchanged (for example choosing the template a Scene already shows, resetting a Scene that is not an Edited_Scene, pausing while paused, or stopping a presentation that is not open), THE Agent_Tool SHALL return a Tool_Success with `changed: false` and change nothing.
11. WHEN a Write_Tool changes the app state, THE Agent_Tool SHALL return a Tool_Success with `changed: true`.

### Requirement 5: Tool Gate

**User Story:** As a user, I want agents blocked from changing SceneBeat while the UI itself is locked, so that an agent cannot break a running render, a presentation, an open dialog, or the text I am typing.

#### Acceptance Criteria

1. THE Tool_Gate SHALL allow the Read_Tools, `stop_presentation`, and `cancel_video_export` in every App_Snapshot.
2. WHILE a Render_Job is in progress, THE Tool_Gate SHALL block every other Write_Tool with the Error_Code `rendering`, as the UI disables its controls during a render.
3. WHILE Presenter_Mode is open, THE Tool_Gate SHALL block every other Write_Tool with the Error_Code `presenting`, as the App_Frame is inert behind the Presentation_Surface.
4. WHILE a Replace_Confirmation (from a Launch_Intent or an Agent_Confirmation) is open, THE Tool_Gate SHALL block every other Write_Tool with the Error_Code `confirmation_pending`.
5. WHILE an Editing_Session is open, THE Tool_Gate SHALL block `set_transcript`, `load_sample`, `clear_transcript`, `set_scene_template`, `set_scene_text`, `reset_scene`, `set_aspect_ratio`, `select_scene`, `play`, and `start_presentation` with the Error_Code `editing`, so that the user's unsaved draft is kept; `pause` and the export tools stay allowed, as in the UI.
6. WHILE the Storyboard has no Scenes, THE Tool_Gate SHALL block `set_scene_template`, `set_scene_text`, `reset_scene`, `select_scene`, `play`, `start_presentation`, `export_subtitles`, `export_storyboard_json`, and `start_video_export` with the Error_Code `no_scenes`.
7. WHEN more than one blocking condition holds, THE Tool_Gate SHALL return the first in this order: `rendering`, `presenting`, `confirmation_pending`, `editing`, `no_scenes`.
8. THE Agent_Tool SHALL check, in order: the AbortSignal (Requirement 13), the Tool_Input (Requirement 4), the Tool_Gate, and then the tool-specific rules (for example `out_of_range`).
9. FOR ALL App_Snapshots and Agent_Tool names, THE Tool_Gate SHALL return the result of a reference table of criteria 5.1 to 5.7, and a blocked Write_Tool SHALL leave the App_Snapshot unchanged (candidate property).

### Requirement 6: Read Tools

**User Story:** As an Agent, I want to read the scenes, the settings, and the current status, so that I can plan changes and report back to the user accurately.

#### Acceptance Criteria

1. WHEN `get_storyboard` runs, THE Agent_Tool SHALL return `{ ok: true, scene_count, start, scenes, next_start }`, where `scenes` holds the Scene_Summaries with indices from `start` to `min(start + limit, scene_count) - 1` and `next_start` is the index after the last returned Scene, or `null` when no Scene follows.
2. THE Scene_Summary SHALL contain exactly `index`, `text` (the Effective_Text), `template`, `template_source` (`auto` or `manual`), `duration_ms`, and `edited` (true exactly for an Edited_Scene), with the values the Storyboard_List and the exported Storyboard JSON show for that Scene.
3. WHEN `get_storyboard` runs with `start` at or beyond `scene_count`, THE Agent_Tool SHALL return a Tool_Success with an empty `scenes` list and `next_start: null`.
4. FOR ALL Storyboards and Edited_Scene sets, THE Result_Shaper SHALL produce Storyboard_Pages whose concatenation, following `next_start` from `start: 0` with any valid `limit`, equals the Scene_Summaries of all Scenes in order, each Scene exactly once (candidate property).
5. WHEN `get_settings` runs, THE Agent_Tool SHALL return `{ ok: true, aspect_ratio, export_format, subtitle_format, video }`, where `video` is `{ supported: true, container: "mp4" | "webm" }` or `{ supported: false, container: null }`.
6. WHEN `get_status` runs, THE Agent_Tool SHALL return `{ ok: true, scene_count, current_index, playing, presentation, render, confirmation_open, editing }`, where `current_index` is `null` without Scenes, `presentation` is `null` or `{ surface: "fullscreen" | "overlay" | "pending", advance: "manual" | "auto" }`, and `render` is `{ phase: "idle", last_notice: "webm" | "hidden" | "failed" | null }` or `{ phase: "rendering", percent, scene_number, scene_total }`.
7. WHEN a Read_Tool runs while a Storyboard rebuild is pending within the Regeneration_Delay, THE SceneBeat SHALL build the Storyboard from the current transcript text before the tool reads it.
8. THE Read_Tools SHALL change no app state other than the Regeneration_Delay flush of criterion 6.7: no Saved_Work write beyond the one that flush causes, no playback change, no focus or Active_Panel change.

### Requirement 7: Transcript Tools

**User Story:** As a user, I want an agent to be able to replace or clear my transcript, but never to throw away my work without my confirmation, so that a wrong agent request cannot destroy what I wrote.

#### Acceptance Criteria

1. WHEN `set_transcript`, `load_sample`, or `clear_transcript` runs, THE SceneBeat SHALL decide the Transcript_Resolution with `resolveLaunch` for the intent `share` with the given `text`, `load-sample`, or `new-transcript` respectively, and the current transcript text.
2. WHEN the Transcript_Resolution is `apply`, THE SceneBeat SHALL apply the new transcript through the same state path as the matching Launch_Intent (for `clear_transcript`, the "Clear" path, which also removes the Scene_Overrides and the saved transcript), and SHALL return `{ ok: true, changed: true, status: "replaced", scene_count }`.
3. WHEN the Transcript_Resolution is `confirm`, THE SceneBeat SHALL open an Agent_Confirmation with the Replace_Confirmation title and buttons and the message "A browser agent wants to replace your current transcript and scene edits.", and SHALL wait for the user's answer before resolving the call.
4. WHEN the user chooses "Replace" in an Agent_Confirmation, THE SceneBeat SHALL apply the new transcript as in criterion 7.2 and return the same Tool_Success.
5. WHEN the user chooses "Keep current" or presses Escape in an Agent_Confirmation, THE SceneBeat SHALL keep the transcript and return the Tool_Error `user_declined`.
6. IF a Launch_Intent replaces an open Agent_Confirmation with its own Replace_Confirmation, THEN THE SceneBeat SHALL resolve the Agent's call with the Tool_Error `superseded` and change nothing for that call.
7. WHEN the Transcript_Resolution is `noop` or the new transcript equals the current text, THE SceneBeat SHALL return `{ ok: true, changed: false, status: "unchanged", scene_count }`.
8. IF the `text` of `set_transcript` is empty or only whitespace, THEN THE Agent_Tool SHALL return the Tool_Error `empty_text`, so that clearing goes through `clear_transcript`.
9. WHEN a transcript tool returns a Tool_Success, THE SceneBeat SHALL have built the Storyboard from the new transcript (flushing the Regeneration_Delay), so that `scene_count` and the next Read_Tool call match the new text.
10. FOR ALL current transcripts and transcript tool inputs, THE SceneBeat SHALL choose the same Transcript_Resolution as the matching Launch_Intent would (candidate property).
11. THE transcript tools SHALL move no keyboard focus and change no Active_Panel.

### Requirement 8: Scene Edit Tools

**User Story:** As an Agent, I want to change one Scene's template or text, or reset it, exactly as the user can in the scene list, so that the user sees the same result as if they had made the change.

#### Acceptance Criteria

1. IF `index` is outside 0 to `scene_count - 1`, THEN THE scene tool SHALL return the Tool_Error `out_of_range` with the extra field `scene_count`.
2. IF `expected_text` is given and differs from the Effective_Text of the Scene at `index`, THEN THE scene tool SHALL return the Tool_Error `scene_changed` and change nothing, so that an Agent does not edit a Scene that moved after it read the Storyboard.
3. WHEN `set_scene_template` runs, THE SceneBeat SHALL compute the new Scene_Overrides with `chooseTemplate` for the Automatic_Scene at `index`, its Occurrence_Rank, the shown template, and the chosen `template`, as the Template_Chip does.
4. WHEN `set_scene_text` runs, THE SceneBeat SHALL compute the new Scene_Overrides with `setEditedText` for the Automatic_Scene at `index` and its Occurrence_Rank, as the inline editor's save does; IF `setEditedText` reports empty text, THEN THE Agent_Tool SHALL return the Tool_Error `empty_text`.
5. WHEN `reset_scene` runs on an Edited_Scene, THE SceneBeat SHALL remove its Scene_Override with `resetSceneOverride`, as the Reset button does.
6. WHEN a scene tool changes the Scene_Overrides, THE SceneBeat SHALL pause playback and keep the Current_Scene, as every UI edit does.
7. WHEN a scene tool returns a Tool_Success, THE Agent_Tool SHALL return `{ ok: true, changed, index, template, template_source, duration_ms, edited }` for the Scene after the change, without its text.
8. FOR ALL Automatic_Scene lists, Scene_Overrides, indices, and scene tool inputs, THE SceneBeat SHALL produce the same Scene_Overrides and Storyboard as the matching UI action on the same state (candidate property).
9. WHEN a scene tool runs while a Storyboard rebuild is pending within the Regeneration_Delay, THE SceneBeat SHALL build the Storyboard from the current transcript text first, so that `index` refers to the Scenes the user sees.

### Requirement 9: Aspect Ratio and Playback Tools

**User Story:** As an Agent, I want to choose the format and control the preview, so that I can show the user the result in the shape they asked for.

#### Acceptance Criteria

1. WHEN `set_aspect_ratio` runs, THE SceneBeat SHALL set the Aspect_Ratio through the same state as the Aspect_Ratio selector, and return `{ ok: true, changed, aspect_ratio }`.
2. WHEN `select_scene` runs with a valid `index`, THE SceneBeat SHALL make that Scene the Current_Scene as activating its Scene_Row does, and return `{ ok: true, changed, current_index, playing }`.
3. IF `select_scene` receives an `index` outside 0 to `scene_count - 1`, THEN THE Agent_Tool SHALL return the Tool_Error `out_of_range` with the extra field `scene_count`.
4. WHEN `play` or `pause` runs, THE SceneBeat SHALL act as the Player's Play or Pause control, and return `{ ok: true, changed, current_index, playing }`.
5. THE aspect ratio and playback tools SHALL move no keyboard focus and change no Active_Panel.

### Requirement 10: Presentation Tools

**User Story:** As a speaker, I want to tell my agent to start or end the presentation, so that I can go on stage without reaching for the mouse.

#### Acceptance Criteria

1. WHEN `start_presentation` runs, THE SceneBeat SHALL open Presenter_Mode through the same path as the Present_Button (Regeneration_Delay flush, pause, open at the Current_Scene) and then set the requested Advance_Mode.
2. WHEN `start_presentation` runs without transient user activation and the fullscreen request is rejected, THE SceneBeat SHALL show the Overlay_Surface, as presenter-mode criterion 2.2 requires.
3. WHEN the surface kind of the opened Presenter_Mode is no longer `pending` (fullscreen entered, request failed, or the presenter-mode fullscreen timeout passed), THE Agent_Tool SHALL return `{ ok: true, changed: true, surface: "fullscreen" | "overlay", advance, current_index }`.
4. WHEN `stop_presentation` runs while Presenter_Mode is open, THE SceneBeat SHALL close Presenter_Mode as the "Exit presentation" control does, including leaving fullscreen, releasing the Wake_Lock, and returning focus to the Present_Button, and return `{ ok: true, changed: true }`.
5. WHILE Presenter_Mode is open, THE SceneBeat SHALL leave scene navigation to the presenter keys and Presenter_Controls; no Agent_Tool navigates the Presentation_Surface.

### Requirement 11: Subtitle and Storyboard Export Tools

**User Story:** As a user, I want my agent to download the subtitles or the storyboard for me, so that I get the same files I would get from the Download panel.

#### Acceptance Criteria

1. WHEN `export_subtitles` or `export_storyboard_json` runs, THE SceneBeat SHALL build the Storyboard from the current transcript text first (Regeneration_Delay flush), then serialize, parse, and validate it as the Export_Panel's download does.
2. IF validation finds problems, THEN THE Agent_Tool SHALL return the Tool_Error `validation_failed` with the extra field `problems` holding the first 5 problems as `{ path, message }`, and SHALL download nothing.
3. WHEN `export_subtitles` passes validation, THE SceneBeat SHALL download the same file as the Export_Panel for that subtitle format (same cues, encoding, MIME type, and file name rule) and return `{ ok: true, changed: true, file_name, format, cue_count }`.
4. WHEN `export_storyboard_json` passes validation, THE SceneBeat SHALL download the same file as the Export_Panel's storyboard download and return `{ ok: true, changed: true, file_name, scene_count }`.
5. THE export tools SHALL leave the Download_Choices unchanged, so that an Agent's export does not change what the Export_Panel shows.
6. THE export tools SHALL use the Export_Timestamp of the moment the tool runs.

### Requirement 12: Video Export Tools

**User Story:** As a user, I want my agent to start and cancel a video export and to follow its progress, so that a long render can run while I keep talking to the agent.

#### Acceptance Criteria

1. IF video export is not supported in the browser, THEN THE Agent_Tool `start_video_export` SHALL return the Tool_Error `video_unsupported` and change nothing.
2. WHEN `start_video_export` runs and validation passes (criteria 11.1 and 11.2), THE SceneBeat SHALL start a Render_Job through the same path as the Export_Panel's "Download video" (pause playback, same Aspect_Ratio, same render deps and progress, same file name and download on completion, same notices), and return `{ ok: true, changed: true, status: "started", aspect_ratio, expected_seconds }` without waiting for the Render_Job to end.
3. WHILE the Render_Job started by an Agent runs, THE SceneBeat SHALL show the same progress, Cancel button, Download tab progress, and "New result" marker as for a Render_Job started by the user.
4. WHEN `cancel_video_export` runs during a Render_Job, THE SceneBeat SHALL cancel it as the Cancel button does and return `{ ok: true, changed: true }`; WHEN no Render_Job runs, THE Agent_Tool SHALL return `{ ok: true, changed: false }`.
5. THE `get_status` tool SHALL report the Render_Job progress and, after it ends, its last notice (criterion 6.6), so that an Agent can poll for the outcome.
6. THE `start_video_export` description SHALL state that the render takes about as long as the video, needs the tab to stay visible, and ends with a download.

### Requirement 13: Cancellation

**User Story:** As an Agent, I want a cancelled call to stop cleanly, so that the app never applies a change I no longer asked for.

#### Acceptance Criteria

1. IF the `signal` passed to `execute` is already aborted when the call starts, THEN THE Agent_Tool SHALL return the Tool_Error `aborted` and change nothing.
2. IF the `signal` aborts while an Agent_Confirmation for that call is open, THEN THE SceneBeat SHALL close the Agent_Confirmation as "Keep current", keep the transcript, and return the Tool_Error `aborted`.
3. IF the `signal` aborts while `start_presentation` waits for the surface kind, THEN THE Agent_Tool SHALL return the Tool_Error `aborted` and leave Presenter_Mode open, since the user can see and close it.
4. WHEN the `signal` aborts after `start_video_export` returned, THE SceneBeat SHALL keep the Render_Job running; only `cancel_video_export` or the Cancel button stops it.
5. WHEN the App unmounts while a call waits for an Agent_Confirmation or a surface kind, THE Agent_Tool SHALL resolve the call with the Tool_Error `aborted`.

### Requirement 14: Parity With the UI and Saved Work

**User Story:** As a user, I want changes made by my agent to behave exactly like my own, so that I can undo, save, and export them in the usual way.

#### Acceptance Criteria

1. THE SceneBeat SHALL apply every Write_Tool change through the same core functions and React state setters as the matching UI control, with no second copy of the app state.
2. WHEN a Write_Tool changes the transcript, the Scene_Overrides, the Aspect_Ratio, or the Download_Choices, THE SceneBeat SHALL write Saved_Work under the same rules as a UI change (500 ms after the last change, flushed on hide).
3. WHEN a Write_Tool changes the app state, THE SceneBeat SHALL update the Player, the Storyboard_List, the Edited_Marker, and the Export_Panel as for the matching UI action.
4. THE Write_Tools other than `start_presentation` and `stop_presentation` SHALL move no keyboard focus and change no Active_Panel or Layout_Mode.
5. THE SceneBeat SHALL show no extra notice, badge, or panel for Agent activity other than the Agent_Confirmation message of criterion 7.3.

### Requirement 15: Privacy and Security

**User Story:** As a user, I want agents to see only what SceneBeat shows me and to be warned that my text is untrusted content, so that using an agent does not leak data or let my transcript instruct the agent.

#### Acceptance Criteria

1. THE Agent_Tools SHALL return transcript or Scene text only from `get_storyboard`, which carries `untrustedContentHint: true`; no other Tool_Result, Error message, or description SHALL contain transcript or Scene text.
2. THE Tool_Results SHALL contain only the App_Snapshot fields listed in Requirements 6 to 12, and SHALL NOT contain storage keys, raw Saved_Work, URLs, the Origin_Trial_Token, device or browser details other than video support, or exception text.
3. THE Agent_Tools SHALL make no network request and SHALL add no `fetch`, XHR, WebSocket, or runtime caching to app code.
4. THE SceneBeat SHALL register the Agent_Tools only in the top-level document of its own origin, with no `exposedTo` option and no change to the Permissions-Policy of `public/_headers`.
5. THE SceneBeat SHALL treat every Tool_Input as untrusted data: transcript and scene text from an Agent SHALL go through the same splitting, normalization, and validation as typed text, and SHALL never be evaluated or inserted as HTML.

### Requirement 16: Architecture and Tests

**User Story:** As the maintainer, I want the WebMCP layer injected and its logic pure, so that the whole feature is testable in jsdom without a WebMCP browser.

#### Acceptance Criteria

1. THE Project_Repository SHALL keep the Tool_Catalog, the Input_Validator, the Tool_Gate, the Result_Shaper, the Storyboard_Page projection, the Transcript_Resolution mapping, and the Context_Detector as pure, deterministic TypeScript in `src/core/`, with no React, DOM, or browser API.
2. THE SceneBeat SHALL receive the Model_Context through WebMcp_Deps, passed as an optional `webmcp` prop of `App`; the default (`defaultWebMcpDeps()`) SHALL have no Model_Context, so that tests and builds without the prop register nothing.
3. THE Project_Repository SHALL build the real WebMcp_Deps in one browser module that only `src/main.tsx` imports and no test imports.
4. THE Project_Repository SHALL keep the Origin_Trial_Injector as a pure function used by `vite.config.ts`, with no file I/O.
5. THE Project_Repository SHALL add no runtime dependency and no devDependency (no `webmcp-types`; local types only).
6. THE Project_Repository SHALL contain component tests that mount `App` with a fake Model_Context and check, for each Agent_Tool, one success and its gate errors, the Agent_Confirmation flows (Replace, Keep current, abort, superseded), Saved_Work after an agent edit, the downloads of the export tools, a Render_Job started and cancelled by tools, a presentation started and stopped by tools, and unregistration on unmount.
7. THE Project_Repository SHALL contain unit tests that check the Tool_Catalog against criteria 3.1 to 3.6 (names, order, annotations, schemas, budgets).
8. THE Project_Repository SHALL implement each correctness property chosen in the design as one fast-check property test file `tests/properties/pNN-<name>.property.test.ts` with at least 100 runs, numbered from P105, each carrying the `Feature: scenebeat-webmcp, Property N: <text>` comment and its `**Validates: Requirements X.Y**` line.
9. THE Project_Repository SHALL document, in the design, a manual check in Chrome with WebMCP enabled (origin trial token or flag) and a WebMCP inspector or agent extension, covering tool discovery, one call of every tool, the Agent_Confirmation, and a consequential tool prompt.

### Requirement 17: Documentation and Scope

**User Story:** As the project owner, I want the steering files to describe the new layer and the scope to be exact, so that later work keeps the same boundaries.

#### Acceptance Criteria

1. THE Project_Repository SHALL update `tech.md` (the WebMCP layer and its deps, the `VITE_WEBMCP_ORIGIN_TRIAL` variable, the testing rule for fake Model_Contexts), `structure.md` (the new modules and tests), and `product.md` (an item for agent tools and the scope lines of this spec).
2. THE Project_Repository SHALL add a README section that lists the Agent_Tools, states that they appear only in browsers with WebMCP, and describes how to set the `WEBMCP_ORIGIN_TRIAL_TOKEN` repository variable.
3. THE SceneBeat scope of this spec SHALL exclude: a remote or local MCP server, network access, the WebMCP declarative API, cross-origin exposure (`exposedTo`, iframe `allow="tools"`), an agent or chat UI inside SceneBeat, the help guide (a separate spec), new app features reachable only through tools, tools that return file contents instead of downloading them, and navigation of the Presentation_Surface by tools.

## Candidate Correctness Properties

Numbering continues from P104 (`scenebeat-install-showcase`). The design chooses the final list and the pure functions that carry them.

- **P105: Input validation model.** For any value (objects with generated fields, wrong types, extra keys, fractions, `NaN`, huge strings, JSON strings, `null`, arrays) and any Agent_Tool, the Input_Validator accepts exactly the values a reference implementation of criteria 3.1 to 3.3, 4.2, 4.4, and 4.5 accepts, returns `invalid_input` otherwise, and never throws. Validates 4.1 to 4.6.
- **P106: Gate table.** For any App_Snapshot (generated render, presenter, confirmation, editing, and scene-count states) and any tool name, the Tool_Gate returns the reference result of criteria 5.1 to 5.7, Read_Tools are never blocked, and the precedence order holds. Validates 5.1 to 5.7, 5.9.
- **P107: Scene edits match the UI.** For any Automatic_Scene list, Scene_Overrides, index, and scene tool input, the overrides and edited Storyboard produced for the tool equal those of `chooseTemplate`, `setEditedText`, or `resetSceneOverride` called as the UI calls them, and `changed` is true exactly when the overrides differ. Validates 8.3 to 8.5, 8.8, 4.10, 4.11.
- **P108: Storyboard pages cover the storyboard.** For any Storyboard, Edited_Scene set, and valid `limit`, following `next_start` from 0 yields every Scene_Summary once, in order, each matching the edited Storyboard. Validates 6.1 to 6.4.
- **P109: Results are plain and closed.** For any App_Snapshot and outcome, every Tool_Result survives a JSON round trip unchanged, has exactly the listed fields, has messages of at most 150 characters, and carries transcript or Scene text only in `get_storyboard`. Validates 4.8, 4.9, 15.1, 15.2.
- **P110: Transcript tools resolve like launch intents.** For any current transcript and transcript tool input, the Transcript_Resolution equals `resolveLaunch` of the matching Launch_Intent. Validates 7.1, 7.7, 7.10.
- **P111: Context detection.** For any combination of `document.modelContext` and `navigator.modelContext` shapes (missing, non-object, without `registerTool`, getter that throws, valid), the Context_Detector picks the document context first, the navigator context only as fallback, and reports unsupported otherwise, without throwing. Validates 1.1, 1.2.
- **P112: Origin trial injection.** For any string, the Origin_Trial_Injector returns no tag for blank input, exactly one tag with the trimmed token for valid tokens, and an error for invalid ones whose message is a fixed text independent of the input, so it never contains the token. Validates 2.1 to 2.4.

Criteria 1.3 to 1.10, 3.1 to 3.7, 6.5 to 6.8, 7.2 to 7.9, 7.11, 9.1 to 9.5, 10.1 to 10.5, 11.1 to 11.6, 12.1 to 12.6, 13.1 to 13.5, 14.1 to 14.5, and 15.3 to 15.5 are example, component, or smoke tests. Criteria 2.5 and 2.6 are checked by a repository test of the workflow files.

## Decisions

The following choices were made by the project owner. The requirements above follow them.

1. **Separate spec.** WebMCP is its own spec; the help guide is a separate spec (criterion 17.3).
2. **Requirements first.** This spec starts with requirements; design and tasks follow.
3. **Language.** English tool names, descriptions, messages, and UI text (criteria 3.5, 4.8, 7.3).
4. **Imperative API only.** Tools are registered with `registerTool`; the declarative (form) API is out of scope (criterion 17.3).
5. **Origin trial token.** No token exists yet. The build reads an optional token from `VITE_WEBMCP_ORIGIN_TRIAL`, set in `deploy.yml` from a repository variable, and adds the `origin-trial` meta tag only when set; without it, tools still register wherever the API exists (Requirement 2).
6. **No network, no dependencies.** No network access and no new runtime dependency; WebMCP is feature-detected and SceneBeat does nothing when it is unsupported (criteria 1.7, 15.3, 16.5).
7. **Injected browser layer.** The Model_Context arrives through WebMcp_Deps as an `App` prop with a default that has none, and the pure logic lives in `src/core/` (Requirement 16).
8. **Same paths as the UI.** Every write goes through the same core functions and React state as the UI, inputs are validated, errors are structured results, `execute` never throws, the AbortSignal is respected, scene text returned to Agents is marked untrusted, and tools are blocked while the UI is locked during a render (Requirements 4, 5, 13, 14, 15).

### Choices made in this document

The request asked for these decisions or left them open; the owner can change any of them during review.

1. **Transcript replacement.** `set_transcript`, `load_sample`, and `clear_transcript` carry `consequentialHint: true` and also go through the in-app Replace_Confirmation whenever they would discard a non-empty, different transcript, using `resolveLaunch` exactly as Launch_Intents do. The hint is advisory and agents may ignore it, while the in-app dialog works in every browser and is the only guard against losing the transcript; a browser that enforces the hint may ask twice, which is acceptable for a rare, non-reversible action (Requirement 7).
2. **Agent_Confirmation wording.** The dialog keeps its title and buttons and changes only its message, so that the user knows an agent asked (criterion 7.3).
3. **Which tools are consequential.** The three transcript tools and the three tools that start a download (`export_subtitles`, `export_storyboard_json`, `start_video_export`). Scene edits, the Aspect_Ratio, playback, and presentation are reversible from the UI and are not marked (criterion 3.1).
4. **Presentation without user activation.** `start_presentation` takes the Present_Button path; when the browser rejects fullscreen because the call has no user activation, the existing fallback shows the Overlay_Surface, and the result reports which surface opened (Requirement 10). During Presenter_Mode only the Read_Tools and `stop_presentation` work, since scene navigation by remote control is excluded by the presenter-mode spec (criterion 10.5).
5. **Editing_Session.** Tools that could change the Scene being edited, its position, or the transcript under the draft are blocked; `pause` and the exports stay allowed because the UI allows them (criterion 5.5).
6. **Live state, one registration.** Tools are registered once per mount and read the App_Snapshot at call time, instead of re-registering on every state change, which would fire `toolchange` events and risk races with in-flight calls (criterion 1.9).
7. **Scene addressing.** Zero-based `index`, matching the Storyboard JSON, plus an optional `expected_text` guard that rejects an edit when the Scene at that index changed since the Agent read it (criterion 8.2).
8. **Output budget.** `get_storyboard` is paged (default 10, at most 25 Scenes) to stay near the recommended 1,500-character output budget; write results carry no text (criteria 3.1, 6.1, 8.7).
9. **Status tool.** One `get_status` tool reports playback, Presenter_Mode, the Render_Job, and open dialogs and editors, instead of a separate `get_render_status` (criterion 6.6).
10. **Input limits.** Agent input is capped at 200,000 code units for a transcript and 2,000 for a Scene text; the UI keeps no limit (criterion 4.5).
11. **Export choices untouched.** Export tools take their format as input and do not change the Download_Choices (criterion 11.5).
12. **Token variable.** The repository variable is `WEBMCP_ORIGIN_TRIAL_TOKEN` (tokens are public, so a variable rather than a secret), and an invalid token fails the build instead of silently shipping a broken tag (criteria 2.3, 2.5).
13. **Result type in early trial versions** (formerly Open Question 1, closed by the approved design, Decision 1). Chrome's documentation shows `execute` returning strings in its first examples and JSON-serializable values matching `outputSchema` from Chrome 159; the W3C draft serializes any resolved value to JSON. `execute` returns the plain object (criterion 4.9). If an origin trial version before 159 does not pass object results to the Agent as JSON, only the browser adapter stringifies the result (the `encodeResult` switch in WebMcp_Deps), and the pure Result_Shaper stays unchanged; the design's manual check 4 verifies this.
