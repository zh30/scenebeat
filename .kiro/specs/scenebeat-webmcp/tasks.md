# Implementation Plan: scenebeat-webmcp

## Overview

The plan registers SceneBeat's 19 Agent_Tools with the page's Model_Context through the WebMCP imperative API, in TypeScript, following the migration plan of `design.md`. It starts with the pure core in `src/core/` (the Tool_Catalog, the Input_Validator, the App_Snapshot, the Tool_Gate, the Result_Shaper, the Transcript_Resolution, the Context_Detector, the shared scene edit rules, and the Origin_Trial_Injector) with their property tests P105 to P112. Then come the shared paths that let the UI and the tools run the same code (the `editor` bindings of `App` on `sceneEdit.ts`, `exportActions.ts` and the `ExportHandle` of `ExportPanel`, and the optional `message` prop of `ConfirmReplaceDialog`), with every existing test kept green. The browser layer in `src/webmcp/` (deps, agent requests, waiters, the ToolHost, the runner and handlers, registration, the hook, and `browserDeps.ts`) follows, then the `App` wiring that turns it on, the origin trial Vite plugin with its `deploy.yml` line, the component tests that mount `App` with a fake Model_Context, and the steering files and README. No UI control is added, the Storyboard JSON, Saved_Work, the exports, the layout, Presenter_Mode, the manifest, the service worker configuration, and `public/_headers` do not change, and no dependency or devDependency is added. All commands use pnpm.

## Tasks

- [x] 1. Add the pure core
  - [x] 1.1 Implement the Tool_Catalog in `src/core/webmcpTools.ts`
    - Export `TOOL_NAMES` (the 19 names in the order of criterion 3.1), `ToolName`, `ErrorCode`, `JsonValue`, `JsonObject`, `FieldSpec` (`integer`, `string`, `enum`), `ToolAnnotations`, `ToolDefinition`, `TOOL_CATALOG`, `toolDefinition(name)`, `inputSchemaOf(def)` (`type: 'object'`, `properties` with types, `minimum`/`maximum`, `maxLength`, `enum`, `default`, the `required` list, `additionalProperties: false`), `ToolRegistration`, `toRegistration(def)`, `ToolInputs`, and `LIMITS`
    - Annotations per the table of criterion 3.1 (three `readOnlyHint`, `untrustedContentHint` on `get_storyboard` only, `consequentialHint` on the three transcript tools and the three tools that start a download, `debugging: false` everywhere); `outputSchema` on the three Read_Tools only, listing the success fields of the design's tool results table
    - Descriptions are the base texts of the design plus `NOTE_BLOCKED` (every Write_Tool except `stop_presentation` and `cancel_video_export`), `NOTE_EDITING` (the ten tools of criterion 5.5), and `NOTE_NO_SCENES` (the nine tools of criterion 5.6); `get_storyboard` says scene text is user content; `start_video_export` says the render takes about as long as the video, needs the tab to stay visible, and ends with a download
    - `index` and `start` are zero-based integers with `minimum: 0`, `limit` 1 to 25 (default 10), `template` and `ratio` enums from `TEMPLATES` and `ASPECT_RATIOS`, `advance` `manual` or `auto` (default `manual`), `format` `srt` or `vtt` (no default), `set_transcript.text` at most 200,000 and scene `text` and `expected_text` at most 2,000 code units
    - Pure data and pure functions; `import type` from other core files only; no React, DOM, or browser API
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.5, 12.6, 16.1_

  - [x] 1.2 Implement the Input_Validator in `src/core/webmcpInput.ts`
    - Export `InputCheck<N>` and `validateInput(name, raw)` with the rules of the design in order: a string is parsed as JSON and must give a plain object (else `field: '$'`), `undefined` becomes `{}`, any other non-object is `'$'`; an unknown key is invalid with the key reduced to `[A-Za-z0-9_]` and cut to 30 characters; fields in catalog order (missing required is invalid, missing optional takes its `default`); `integer` through `Number.isSafeInteger` and the bounds; `string` through `typeof` and `maxLength`; `enum` through `includes`
    - Keys are read with `Object.prototype.hasOwnProperty.call`; the returned `input` is a fresh object; never throws
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 15.5_

  - [x] 1.3 Implement the App_Snapshot in `src/core/webmcpSnapshot.ts`
    - Export `SnapshotScene`, `RenderView`, `PresentationView`, `AppSnapshot`, `SnapshotInput`, and `buildSnapshot(input)`: a plain-data copy of the transcript, the edited Storyboard scenes (Effective_Text, template, Template_Source, duration) with `edited` from the input flags, the Current_Scene index, playing, the Aspect_Ratio, the Download_Choices, video support and container, the Render_Job view (`idle` with the last notice `webm`, `hidden`, `failed`, or `null`, or `rendering` with percent and scene number and total from `renderProgress`), the Presenter_Mode view (`null` or surface and advance), `confirmationOpen`, and `editing`
    - Pure; `import type` from other core files only
    - _Requirements: 1.9, 6.2, 6.5, 6.6, 12.5, 16.1_

  - [x] 1.4 Implement the Tool_Gate in `src/core/webmcpGate.ts`
    - Export `BlockCode`, `GateView`, `ALWAYS_ALLOWED` (three Read_Tools, `stop_presentation`, `cancel_video_export`), `EDITING_BLOCKED` (the ten tools of criterion 5.5), `NO_SCENES_BLOCKED` (the nine tools of criterion 5.6), `gateView(snapshot)`, and `gateTool(name, view)` returning the first of `rendering`, `presenting`, `confirmation_pending`, `editing`, `no_scenes` that applies, else `null`
    - Pure
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.9_

  - [x] 1.5 Implement the Result_Shaper in `src/core/webmcpResults.ts`
    - Export `ToolSuccess`, `ToolError`, `ToolResult`, `ERROR_MESSAGES` (one fixed English sentence of at most 150 characters per Error_Code, with no transcript or Scene text; the gate messages say what to wait for), `toolError(code, extra?)`, `invalidInput(field)` (names the field only), `sceneSummary`, `storyboardPage(scenes, start, limit)`, and the result builders of the design: `getStoryboardResult`, `getSettingsResult`, `getStatusResult`, `transcriptResult`, `sceneEditResult` (no text), `ratioResult`, `playbackResult`, `presentationResult`, `changedResult`, `subtitleResult`, `storyboardFileResult`, `videoStartedResult`, `validationFailedResult` (first 5 problems as `{ path, message }`, each message cut to 150 characters), and `outOfRange(sceneCount)` (extra field `scene_count`)
    - `ok` is the first key; results hold only `null`, booleans, finite numbers, strings, arrays, and plain objects, with exactly the fields of the design's tool results table; `current_index` is `null` without scenes; `get_settings.video` is `{ supported: false, container: null }` without support
    - Pure
    - _Requirements: 4.8, 4.9, 6.1, 6.2, 6.3, 6.5, 6.6, 7.2, 7.7, 8.1, 8.7, 9.1, 9.2, 9.3, 9.4, 10.3, 10.4, 11.2, 11.3, 11.4, 12.2, 12.4, 12.5, 15.1, 15.2_

  - [x] 1.6 Implement the Transcript_Resolution in `src/core/webmcpTranscript.ts`
    - Export `TranscriptKind`, `intentFor(kind, text)` (`share` with the text, `load-sample`, `new-transcript`), `TranscriptDecision`, and `decideTranscript(kind, text, current, sample)`: `resolveLaunch` of the matching intent, except that `noop` or a transcript equal to `current` gives `unchanged`; the sample is a parameter, so the module does not import `src/data/`
    - Pure
    - _Requirements: 7.1, 7.7, 7.10_

  - [x] 1.7 Implement the Context_Detector in `src/core/webmcpContext.ts`
    - Export `ModelContextLike`, `ToolExecute`, `DetectEnv`, `Detected`, and `detectModelContext(env)`: `document.modelContext` when it is a non-null object with a `registerTool` function, otherwise `navigator.modelContext` under the same test, otherwise `unsupported`; every property read inside `try/catch`, so a throwing getter counts as missing; the result names its `source`
    - Pure; `import type` only
    - _Requirements: 1.1, 1.2_

  - [x] 1.8 Implement the shared scene edits in `src/core/sceneEdit.ts`
    - Export `SceneEditContext`, `SceneEdit`, `editTemplate`, `editText`, and `resetEdit` as in the design: `chooseTemplate`, `setEditedText` (its error becomes `empty_text`), and `resetSceneOverride` called with the Automatic_Scene at `index`, its Occurrence_Rank, and the shown template; `no_scene` when the index has no Automatic_Scene; `changed` by identity for template and reset, and by deep equality of the entry at `overrideKey(auto.text, rank)` for text
    - Nothing calls it yet; task 3.1 switches the `editor` bindings of `App` to it
    - _Requirements: 4.10, 4.11, 8.3, 8.4, 8.5, 8.8, 14.1_

  - [x] 1.9 Implement the Origin_Trial_Injector in `src/core/originTrial.ts`
    - Export `ORIGIN_TRIAL_ENV = 'VITE_WEBMCP_ORIGIN_TRIAL'`, `MAX_TOKEN_LENGTH = 4096`, `OriginTrialResult`, `originTrialTag(raw)` (blank gives `none`; after `trim()`, 1 to 4096 characters of `A-Za-z0-9+/=` give `tag` with the trimmed token; anything else gives `invalid` with a message that names `VITE_WEBMCP_ORIGIN_TRIAL` and never contains the token), and `originTrialMetaHtml(token)`
    - Pure, no file I/O, never throws
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 16.4_

  - [x] 1.10 Add the WebMCP generators to `tests/properties/arbitraries.ts`
    - Tool inputs per tool (valid, wrong type, out of bounds, fractions, `NaN`, infinities, numeric strings, booleans, extra and prototype keys, strings of 0 to 200,001 code units, enum values inside and outside their sets, `null`, arrays, scalars, `undefined`, valid and malformed JSON strings); gate views (four booleans and a scene count of 0 to 30); Automatic_Scene lists with repeated texts, overrides reconciled against them, indices inside and outside, templates, and raw edit texts (line breaks, blanks, the source text); Scene_Summary lists of 0 to 80 scenes and limits 1 to 25; App_Snapshots whose scene texts carry a unique marker string, in every render, presenter, confirmation, and editing state; transcript pairs (current, sample, tool text, blank and equal cases); `modelContext` member shapes for `document` and `navigator` (missing, `null`, number, string, object without `registerTool`, non-function `registerTool`, throwing getter, valid); token strings (blank, whitespace-padded valid tokens, each character outside `A-Za-z0-9+/=`, lengths 4,090 to 4,100)
    - Only this task edits `arbitraries.ts`; every property test of this spec imports from it
    - _Requirements: 16.8_

  - [x]* 1.11 Write unit tests in `tests/webmcpCatalog.test.ts`
    - Names and order equal the table of criterion 3.1; annotations per tool; every `inputSchema` has `type: 'object'`, `additionalProperties: false`, the right `required`, bounds, defaults, and enums; `outputSchema` only on the three Read_Tools; tool and field names are `snake_case`, at most 30 characters, and unique; descriptions at most 500 characters including the notes, field descriptions at most 150; the three notes appear exactly in the tools of criteria 5.2 to 5.6; the `get_storyboard` and `start_video_export` statements are present; `src/core/webmcp*.ts`, `sceneEdit.ts`, and `originTrial.ts` import nothing from `react`, `react-dom`, `src/components`, or `src/webmcp`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 12.6, 16.1, 16.7_

  - [x]* 1.12 Write property test for the Input_Validator in `tests/properties/p105-tool-input-validation.property.test.ts`
    - **Property 105: Input validation model**
    - The reference implementation of the field rules lives in the test file
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6**

  - [x]* 1.13 Write property test for the Tool_Gate in `tests/properties/p106-tool-gate.property.test.ts`
    - **Property 106: Gate table**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.9**

  - [x]* 1.14 Write property test for the shared scene edits in `tests/properties/p107-scene-edits-match-ui.property.test.ts`
    - **Property 107: Scene edits match the UI functions**
    - **Validates: Requirements 4.10, 4.11, 8.3, 8.4, 8.5, 8.8, 14.1**

  - [x]* 1.15 Write property test for the Storyboard_Page projection in `tests/properties/p108-storyboard-pages.property.test.ts`
    - **Property 108: Storyboard pages cover the storyboard**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4**

  - [x]* 1.16 Write property test for the Result_Shaper in `tests/properties/p109-tool-results-plain.property.test.ts`
    - **Property 109: Results are plain, closed, and free of transcript text**
    - **Validates: Requirements 4.8, 4.9, 15.1, 15.2**

  - [x]* 1.17 Write property test for the Transcript_Resolution in `tests/properties/p110-transcript-resolution.property.test.ts`
    - **Property 110: Transcript tools resolve like Launch_Intents**
    - **Validates: Requirements 7.1, 7.7, 7.10**

  - [x]* 1.18 Write property test for the Context_Detector in `tests/properties/p111-context-detection.property.test.ts`
    - **Property 111: Context detection**
    - **Validates: Requirements 1.1, 1.2**

  - [x]* 1.19 Write property test for the Origin_Trial_Injector in `tests/properties/p112-origin-trial-injection.property.test.ts`
    - **Property 112: Origin trial injection**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Share the UI paths with the tools
  - [x] 3.1 Switch the `editor` bindings of `src/components/App.tsx` to `sceneEdit.ts`
    - The template, text, and reset bindings build a `SceneEditContext` from `auto.scenes`, `ranks`, the edited Storyboard scenes, and `overrides`, and call `editTemplate`, `editText`, and `resetEdit`; for `ok` they apply `overrides` and call `stopForEdit()` regardless of `changed` (as today); `empty_text` returns `EMPTY_TEXT_MESSAGE`; the early return while `locked` stays
    - Behaviour unchanged: `StoryboardList.test.tsx`, `SceneTextEditor.test.tsx`, `TemplateChip.test.tsx`, `overrides.test.ts`, and every `App.*` test pass without edits
    - _Requirements: 8.3, 8.4, 8.5, 14.1_

  - [x] 3.2 Extract the export steps into `src/components/exportActions.ts`
    - Export `PreparedExport`, `prepareExport(storyboard, validate)` (serialize, parse, validate, as `handleDownload` does today), `downloadStoryboardFile(json, timestamp)` (returns the file name), and `downloadSubtitleFile(storyboard, format, timestamp)` (returns the file name and cue count), with the same blobs, MIME types, encodings, and file names as today
    - `ExportPanel.handleDownload` calls them; `ExportPanel.test.tsx` and every `App.*` test pass without edits
    - _Requirements: 11.1, 11.3, 11.4, 11.6, 14.1_

  - [x] 3.3 Add the `ExportHandle` and the `handleRef` prop to `src/components/ExportPanel.tsx`
    - Export `ExportHandle` (`exportSubtitles(format)`, `exportStoryboardJson()`, `startVideo()`, `cancel()`) and the `ExportOutcome` and `VideoStart` shapes of the design (defined where `src/webmcp/toolHost.ts` can import them as types); an optional prop `handleRef?: { current: ExportHandle | null }` is written in a layout effect on every render, so the handle sees the current `storyboard`, `ratio`, `videoSupport`, and `renderStatus`
    - The handle uses `prepareExport` and the download helpers, takes `now()` as the Export_Timestamp per call, never calls `setErrors`, `onFormatChange`, or `onSubtitleFormatChange`; `startVideo()` returns `unsupported` without video support, `invalid` with the problems, or runs the same `startVideo(timestamp)` function the button uses (`onRenderStart`, `dispatchRender`, `renderVideo`, download on completion, same notices) and returns `started` with the Aspect_Ratio and `videoLengthSeconds(totalDuration(durations))`; `cancel()` aborts `controllerRef.current` and returns whether one existed; a download error propagates to the caller
    - `ExportPanel.test.tsx` passes without edits
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 12.1, 12.2, 12.3, 12.4, 14.1, 14.5_

  - [x] 3.4 Add the optional `message` prop to `src/components/ConfirmReplaceDialog.tsx`
    - `message?: string` defaults to the current `MESSAGE`; export `AGENT_REPLACE_MESSAGE = 'A browser agent wants to replace your current transcript and scene edits.'`; title, buttons, focus handling, and Escape unchanged
    - `ConfirmReplaceDialog.test.tsx` and `App.launch.test.tsx` pass without edits
    - _Requirements: 7.3_

  - [x]* 3.5 Write unit tests in `tests/exportActions.test.ts` and `tests/exportHandle.test.tsx`
    - `prepareExport` returns the JSON for a valid storyboard and the errors for a stubbed `validate`; `downloadStoryboardFile` and `downloadSubtitleFile` produce the file names, MIME types, and blob text of the Export_Panel buttons for a fixed timestamp (spy on `URL.createObjectURL` and the anchor `download`)
    - Mount `ExportPanel` with a `handleRef`: `exportSubtitles('vtt')` downloads a WebVTT file while the panel's subtitle choice stays `srt`; a stubbed failing `validate` gives `{ ok: false, problems }` and no download or error list in the panel; `startVideo()` without support gives `unsupported`, with fake `RenderDeps` gives `started` and calls `onRenderStart`; `cancel()` returns `true` during the render and `false` afterwards
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 12.1, 12.2, 12.4_

- [x] 4. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`; the existing suites `App.*`, `ExportPanel`, `StoryboardList`, `SceneTextEditor`, `TemplateChip`, `ConfirmReplaceDialog`, `App.presenter`, and `overrides` pass without edits. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Build the `src/webmcp/` browser layer and registration
  - [x] 5.1 Implement `src/webmcp/deps.ts`
    - Export `WebMcpDeps` (`modelContext: ModelContextLike | null`, optional `encodeResult(result)`) and `defaultWebMcpDeps()` returning `{ modelContext: null }`
    - _Requirements: 1.7, 4.9, 16.2_

  - [x] 5.2 Implement `src/webmcp/agentRequest.ts`
    - Export `TranscriptOutcome`, `AgentRequest` (`message`, `settle(outcome)`), and `createAgentRequest(signal, onAbort)` returning `{ request, promise }`: settles at most once, an abort (also an already aborted signal) calls `onAbort` and settles `aborted`, settling removes the abort listener
    - _Requirements: 7.3, 7.4, 7.5, 7.6, 13.2, 13.5_

  - [x] 5.3 Implement `src/webmcp/waiters.ts`
    - Export `Waiters` and `createWaiters()`: `until(test, signal)` resolves `met` at once or after a `notify()` that makes the test hold, `aborted` on the signal or `abortAll()`; listeners are removed when a wait ends
    - _Requirements: 10.3, 13.3, 13.5_

  - [x] 5.4 Implement the ToolHost in `src/webmcp/toolHost.ts`
    - Export `SceneEditOutcome`, `PresentationOutcome`, `ToolHost`, `LiveApp`, and `createToolHost(live, waiters)` with the rules of the design: `snapshot()` through `buildSnapshot`; `flushStoryboard()` runs `live.flushRegeneration()` in `flushSync`; every write runs its setters in `flushSync`; `applyTranscript` uses `setText`, `loadSample`, or `clear` and then flushes the regeneration in a second `flushSync`, with no panel event and no focus move; `confirmTranscript` creates an agent request and calls `openAgentConfirmation`; the scene methods build a `SceneEditContext`, call `sceneEdit.ts`, and apply `setOverrides` and `stopForEdit()` only when `changed`; `selectScene`, `play`, `pause`, and `setAspectRatio` use the App setters; `startPresentation` calls `present()`, sends `set-mode` `auto` when asked, and waits through `waiters` until the surface is not `pending` (`opened`), the presentation closes (`closed`), or the signal or unmount aborts (`aborted`); `stopPresentation` sends the `exit` command; exports and video go through `live.exportHandle` and throw when it is `null`
    - _Requirements: 6.7, 7.2, 7.9, 7.11, 8.6, 8.9, 9.1, 9.2, 9.4, 9.5, 10.1, 10.2, 10.3, 10.4, 11.1, 11.5, 12.2, 12.3, 12.4, 13.3, 13.5, 14.1, 14.2, 14.3, 14.4_

  - [x] 5.5 Implement the runner in `src/webmcp/runTool.ts` and the handlers in `src/webmcp/handlers.ts`
    - `HostGetter` and `runTool(name, rawInput, signal, getHost)` in the order of criterion 5.8: an aborted signal or no host gives `aborted`; `validateInput` failure gives `invalidInput(field)`; `host.flushStoryboard()` then `snapshot()`; `gateTool` gives `toolError(code)`; then the handler; any exception gives `toolError('internal_error')` without the exception text; never throws or rejects
    - One handler per tool with the handler rules of the design: Read_Tools from the snapshot; `empty_text` for a blank `set_transcript`; `decideTranscript` with `SAMPLE_TRANSCRIPT` and the outcome mapping (`replaced`, `unchanged`, `user_declined`, `superseded`, `aborted`); scene tools check `out_of_range`, then `scene_changed`, then call the host and return `sceneEditResult` from a fresh snapshot; `changed` computed from the snapshot for ratio, select, play, pause, and stop, with the host called only when changed; `start_presentation` maps `closed` and `aborted` to `aborted` and never closes the presentation; `export_subtitles` defaults to the snapshot's subtitle format; `video_unsupported` before the host call; the signal is not read after `start_video_export` returns
    - _Requirements: 4.1, 4.3, 4.7, 4.10, 4.11, 5.8, 6.1, 6.3, 6.5, 6.6, 6.7, 6.8, 7.1, 7.2, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 8.1, 8.2, 8.4, 8.7, 8.9, 9.1, 9.2, 9.3, 9.4, 10.3, 10.5, 11.1, 11.2, 11.3, 11.4, 12.1, 12.2, 12.4, 13.1, 13.3, 13.4, 15.1, 15.5_

  - [x] 5.6 Implement `src/webmcp/register.ts`
    - `registerAgentTools(deps, getHost, signal)`: for each definition in catalog order, in one synchronous loop, `registerTool({ ...toRegistration(def), execute }, { signal })` inside `try/catch` with the return wrapped in `Promise.resolve` and a rejection swallowed; `execute` runs `runTool` and applies `deps.encodeResult` (identity by default); then `waitForToolsUntil(Promise.allSettled(registrations))` when it is a function, inside `try/catch`; no `exposedTo`; resolves when every registration settled and never rejects
    - _Requirements: 1.3, 1.5, 1.6, 1.8, 1.9, 15.4_

  - [x] 5.7 Implement `src/webmcp/useWebMcp.ts`
    - `useWebMcp(deps, hostRef)`: a `useEffect` on `[deps]` that does nothing without a Model_Context, otherwise creates one `AbortController`, calls `registerAgentTools` with a getter of `hostRef.current`, and aborts the controller in its cleanup; no build-mode check
    - _Requirements: 1.3, 1.4, 1.7, 1.10_

  - [x] 5.8 Implement `src/webmcp/browserDeps.ts`
    - `createBrowserWebMcpDeps(env = { document, navigator })` calls `detectModelContext` once and returns `{ modelContext }` (`null` when unsupported); the only module that reads `document` or `navigator` for WebMCP
    - _Requirements: 1.1, 1.7, 16.3_

  - [x] 5.9 Add the fake Model_Context in `tests/manualModelContext.ts`
    - Not a test file: a `ModelContextLike` that stores tools by name, throws on a duplicate name, removes a tool when its registration signal aborts, can omit `waitForToolsUntil`, can make `registerTool` throw or reject for chosen names, and offers `tools()`, `call(name, input, signal?)` (resolves `execute` and returns the result after a `JSON.parse(JSON.stringify(...))` round trip), and the list of `waitForToolsUntil` promises
    - _Requirements: 16.6_

  - [x]* 5.10 Write unit tests in `tests/webmcpRunTool.test.ts`
    - With a fake ToolHost that records calls: the order abort, input, flush, gate, rules (no host action before the gate); one success per tool with exact fields; every gate code; `out_of_range` with `scene_count`; `scene_changed`; `empty_text` for a blank `set_transcript` and a blank scene text; `changed: false` for the same template, a reset of an unedited scene, pause while paused, stop while closed, the same ratio, and the same scene; `video_unsupported` before the host; `validation_failed` with at most 5 problems; a throwing host gives `internal_error` with the fixed message; the transcript outcomes map to `replaced`, `user_declined`, `superseded`, and `aborted`; an aborted signal at the start; an abort during `start_presentation` returns `aborted` without `stopPresentation`; an abort after `start_video_export` calls nothing
    - _Requirements: 4.3, 4.7, 4.10, 4.11, 5.8, 6.1, 6.5, 6.6, 6.8, 7.2, 7.5, 7.6, 7.7, 7.8, 8.1, 8.2, 8.4, 8.7, 9.1, 9.2, 9.3, 9.4, 10.3, 11.2, 11.3, 11.4, 12.1, 12.2, 12.4, 13.1, 13.3, 13.4_

  - [x]* 5.11 Write unit tests in `tests/webmcpRegister.test.ts`
    - With `tests/manualModelContext.ts`: 19 `registerTool` calls in catalog order, each with the same `signal` and no `exposedTo`; `annotations` and `outputSchema` as defined; `waitForToolsUntil` receives a promise that settles after all registrations, also when one throws and one rejects, and is skipped when absent; aborting the signal unregisters every tool; the default `encodeResult` is identity and a custom one is applied; `execute` returns `aborted` once the host getter returns `null`
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.8, 4.9, 13.5, 15.4_

  - [x]* 5.12 Write unit tests in `tests/webmcpAgentRequest.test.ts`
    - `createAgentRequest` settles once; an abort settles `aborted` and calls `onAbort`; settling removes the listener; an already aborted signal settles `aborted` at once
    - _Requirements: 7.4, 7.5, 7.6, 13.2, 13.5_

  - [x]* 5.13 Write unit tests in `tests/webmcpWaiters.test.ts`
    - `until` resolves at once when the test holds, after a `notify` that makes it hold, `aborted` on the signal or `abortAll`, and leaves no listener behind
    - _Requirements: 10.3, 13.3, 13.5_

- [x] 6. Wire the ToolHost into `App`
  - [x] 6.1 Wire `src/components/App.tsx`
    - Optional prop `webmcp?: WebMcpDeps` held with `useState(() => webmcpProp ?? defaultWebMcpDeps())`
    - `pendingReplace` becomes `pending: { result, agent: AgentRequest | null } | null` set through `openConfirmation(next)`, which settles an open agent request as `superseded` when a launch confirmation arrives; `onReplace` for an agent request applies the transcript inside `flushSync` (no panel event, no focus to the Transcript_Input) and then settles `replace`, for a launch request calls `applyLaunch` as before; `onKeep` settles `keep` or clears; the dialog gets `message={pending?.agent ? AGENT_REPLACE_MESSAGE : undefined}`; the focus-restore layout effect keys on `pending`
    - `ExportPanel` gets `handleRef={exportHandleRef}`; a `liveRef` is written in a `useLayoutEffect` without a dependency array, declared after `usePresenter`, `useLaunchIntent`, and `usePwa`, followed by `waiters.notify()`; `hostRef.current = createToolHost(liveRef, waiters)` once; an unmount cleanup sets `hostRef.current = null`, calls `waiters.abortAll()`, and settles an open agent request `aborted`; `useWebMcp(webmcpDeps, hostRef)` after the layout effect
    - `App.launch.test.tsx`, `App.presenter.test.tsx`, and every other existing test pass without edits
    - _Requirements: 1.3, 1.4, 1.7, 1.9, 5.4, 7.2, 7.3, 7.4, 7.5, 7.6, 7.11, 13.2, 13.5, 14.1, 14.2, 14.3, 14.4, 14.5, 16.2_

  - [x] 6.2 Pass the real deps in `src/main.tsx`
    - `const webmcpDeps = createBrowserWebMcpDeps();` at module load next to the other deps, and `webmcp={webmcpDeps}` on `App`; `main.tsx` is the only importer of `src/webmcp/browserDeps.ts`
    - _Requirements: 1.10, 16.3_

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 8. Add the origin trial build step
  - [x] 8.1 Implement `scripts/originTrialPlugin.ts`
    - `originTrialPlugin(raw)`: `null` for blank input; for a valid token a Vite `Plugin` whose `transformIndexHtml` returns `[{ tag: 'meta', attrs: { 'http-equiv': 'origin-trial', content: token }, injectTo: 'head-prepend' }]` (build and dev server); throws an `Error` with the `invalid` message (without the token) for an invalid one; Node-only, never imported by `src/`
    - _Requirements: 2.1, 2.2, 2.3, 16.4_

  - [x] 8.2 Add the plugin to `vite.config.ts`
    - `plugins: [react(), originTrialPlugin(process.env.VITE_WEBMCP_ORIGIN_TRIAL), VitePWA(...)].filter(Boolean)` (typed so `null` is dropped); nothing else in the config, `index.html`, `manifest.ts`, the Workbox options, or `public/_headers` changes; `src/` never references `VITE_WEBMCP_ORIGIN_TRIAL`
    - Run `pnpm build && pnpm check:pwa` without the variable and once with a dummy valid token; the `origin-trial` meta element is the first child of `<head>` only in the second `dist/index.html`; rebuild without the token afterwards
    - _Requirements: 2.1, 2.2, 2.7, 2.8_

  - [x] 8.3 Set the variable in `.github/workflows/deploy.yml`
    - One line in the job `env` next to `VITE_SITE_URL`: `VITE_WEBMCP_ORIGIN_TRIAL: ${{ vars.WEBMCP_ORIGIN_TRIAL_TOKEN }}`; the Summary step does not print it; `ci.yml` is not changed
    - `tests/deploy.test.ts` passes without edits
    - _Requirements: 2.5, 2.6_

  - [x]* 8.4 Write unit tests in `tests/webmcpOriginTrialPlugin.test.ts`
    - `originTrialPlugin` returns `null` for `undefined`, `''`, and whitespace; for a padded valid token `transformIndexHtml` returns exactly one `meta` tag with `http-equiv="origin-trial"`, the trimmed token, and `injectTo: 'head-prepend'`; an invalid token throws an error that names `VITE_WEBMCP_ORIGIN_TRIAL` and does not contain the token; the head of the real `index.html` after the transform equals the original apart from the added element
    - _Requirements: 2.1, 2.2, 2.3, 2.8_

- [x] 9. Test the wiring with a fake Model_Context
  - [x]* 9.1 Write component tests in `tests/App.webmcp.test.tsx`
    - Mount `App` with `tests/manualModelContext.ts` and the existing fake deps (`manualStage`, `manualPresenter`, fake `PwaDeps` and `LayoutDeps`), as listed in the design's Testing Strategy
    - Registration: 19 tools once; unmount unregisters all; a mount without the prop registers nothing; a StrictMode double mount leaves 19 tools
    - Freshness: `set_transcript` then `get_storyboard` in the same tick shows the new scenes; a typed change followed at once by `get_status` shows the rebuilt scene count
    - Scene edits: `set_scene_template`, `set_scene_text`, and `reset_scene` give the same list row, Edited_Marker, and exported JSON as the UI action; playback pauses and keeps the index; Saved_Work in the fake storage matches the UI edit after 500 ms on fake timers
    - Gate: an open scene editor blocks `set_scene_text` with `editing` and allows `pause` and `export_subtitles`; a render blocks `set_transcript` with `rendering` and allows `cancel_video_export`; Presenter_Mode blocks all but `stop_presentation` and the Read_Tools; a launch Replace_Confirmation blocks writes
    - Agent_Confirmation: agent message, title, and both buttons; "Replace" returns `replaced`; "Keep current" and Escape return `user_declined` and keep the text; a Launch_Intent while open returns `superseded` and shows the launch dialog with the original message; an aborted signal closes the dialog and returns `aborted`; unmount returns `aborted`; no `data-panel` change and no focus on the Transcript_Input after any transcript tool
    - Exports: same blob content, MIME type, and file name as the Export_Panel; Download_Choices unchanged; a failing injected `validate` gives `validation_failed` and no download
    - Video: with fake `RenderDeps`, `start_video_export` returns at once, the Download tab shows the percentage, `get_status.render` shows progress, `cancel_video_export` stops it with the same notice state as the Cancel button, and the last notice is reported; without video support `video_unsupported`
    - Presentation: overlay without a Fullscreen API, fullscreen with the fake env (`pending` until it resolves), the surface kind in the result; `advance: 'auto'` starts auto advance; `stop_presentation` closes it and focus returns to the Present_Button; an abort or a close while `pending` returns `aborted`, and the abort leaves it open
    - _Requirements: 1.3, 1.4, 1.7, 1.9, 5.2, 5.3, 5.4, 5.5, 6.7, 6.8, 7.2, 7.3, 7.4, 7.5, 7.6, 7.9, 7.11, 8.6, 8.9, 9.1, 9.2, 9.4, 9.5, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 12.1, 12.2, 12.3, 12.4, 12.5, 13.2, 13.3, 13.5, 14.1, 14.2, 14.3, 14.4, 14.5, 16.6_

- [x] 10. Update the steering files and the README
  - [x] 10.1 Update `.kiro/steering/tech.md`
    - The WebMCP layer: `src/webmcp/` and `WebMcpDeps` (`App`'s optional `webmcp` prop; `defaultWebMcpDeps()` has no Model_Context; only `src/main.tsx` imports `src/webmcp/browserDeps.ts`); the new pure modules in the list of `src/core/` files (`webmcpTools`, `webmcpInput`, `webmcpGate`, `webmcpSnapshot`, `webmcpResults`, `webmcpTranscript`, `webmcpContext`, `sceneEdit`, `originTrial`); the `VITE_WEBMCP_ORIGIN_TRIAL` build variable, the `WEBMCP_ORIGIN_TRIAL_TOKEN` repository variable, and the meta tag as the only output of the token; the testing rule for fake Model_Contexts (`tests/manualModelContext.ts`); P105 to P112 as `scenebeat-webmcp` (P113 and P114 stay unused), P115 to P118 reserved by `scenebeat-help-guide`, and the next free number P119; keep the front matter
    - _Requirements: 17.1_

  - [x] 10.2 Update `.kiro/steering/structure.md`
    - Add the spec folder `scenebeat-webmcp/` (Properties 105 to 112), the new `src/core/` modules, `src/webmcp/` with its modules, `src/components/exportActions.ts`, the `ExportHandle` and `message` prop notes, `scripts/originTrialPlugin.ts`, `tests/manualModelContext.ts`, the new tests and generators, the property range p01 to p112, and the next free property number P119 (also in "Where new code goes", with a line for WebMCP code); keep the front matter
    - _Requirements: 17.1_

  - [x] 10.3 Update `.kiro/steering/product.md`
    - A new item 10: agent tools through WebMCP (19 tools, the Agent_Confirmation for transcript replacement, the Tool_Gate while the UI is locked, nothing shown without WebMCP); a scope line for `.kiro/specs/scenebeat-webmcp/` with the exclusions of criterion 17.3; add the spec to the list in the last scope bullet; keep the front matter
    - _Requirements: 17.1, 17.3_

  - [x] 10.4 Update `README.md`
    - A section that lists the 19 Agent_Tools, states that they appear only in browsers with WebMCP (the Chrome origin trial from Chrome 149, or a flag), and describes setting the `WEBMCP_ORIGIN_TRIAL_TOKEN` repository variable (and `VITE_WEBMCP_ORIGIN_TRIAL` for a local build); add the manual checklist of the design (items 1 to 8); keep the content `tests/repo.test.ts` checks
    - _Requirements: 16.9, 17.2_

  - [x]* 10.5 Write the smoke test in `tests/webmcpRepo.test.ts`
    - `deploy.yml` has `VITE_WEBMCP_ORIGIN_TRIAL: ${{ vars.WEBMCP_ORIGIN_TRIAL_TOKEN }}` in the job `env` and the Summary step does not mention it; `ci.yml` does not contain `WEBMCP`; `index.html` has no `origin-trial`; `dependencies` is `react` and `react-dom` and `devDependencies` gains nothing; nothing imports `webmcp-types`; no file under `src/webmcp/` or `src/core/webmcp*.ts` mentions `fetch(`, `XMLHttpRequest`, `WebSocket`, or `exposedTo:`; only `src/main.tsx` imports `src/webmcp/browserDeps`, and no test does; `src/` does not reference `VITE_WEBMCP_ORIGIN_TRIAL`; `public/_headers` is unchanged; `tech.md`, `structure.md`, `product.md`, and `README.md` mention the WebMCP layer, the variable, and the tools
    - _Requirements: 1.8, 2.5, 2.6, 2.8, 15.3, 15.4, 16.2, 16.3, 16.5, 17.1, 17.2_

- [x] 11. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed; confirm `dependencies` in `package.json` still holds only `react` and `react-dom`, `devDependencies` gained nothing, and `dist/index.html` has no `origin-trial` element without the variable. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 2.2, 2.8, 15.3, 16.5_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. No task edits an existing test file: tasks 3.1 to 3.4, 6.1, and 8.3 must leave the existing suites (`App.*`, `ExportPanel`, `StoryboardList`, `SceneTextEditor`, `TemplateChip`, `ConfirmReplaceDialog`, `overrides`, `deploy`, `ogImage`, `manifest`, `repo`) passing without edits. If one of them fails, fix the code, not the test.
- Requirement 16 criteria 16.6, 16.7, and 16.8 are met only when the optional test tasks (1.11 to 1.19, 5.10 to 5.13, 9.1, and 10.5) are done. Task 5.9 (`tests/manualModelContext.ts`) is not optional, since every WebMCP wiring test needs it.
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-webmcp, Property N: <title>` and `// **Validates: Requirements X.Y**`. `sceneEdit.ts` is created with the pure core (task 1.8) so P107 can sit with the other properties, as the design's migration plan orders it; task 3.1 then moves the UI onto it. The design's migration plan says the next free number is P113; the steering files say P119 instead, because `scenebeat-help-guide` reserves P115 to P118 and P113 and P114 stay unused.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.10, so the property test tasks never edit the same file.
- Files edited by more than one task, always in different waves: `src/components/App.tsx` (3.1 and 6.1) and `src/components/ExportPanel.tsx` (3.2 and 3.3).
- Steps 1 to 5 add code that the running app does not call; task 6.1 turns the tools on. Until then no Agent_Tool is registered in any build.
- This spec ships together with `scenebeat-help-guide` in v1.7.0. The two task lists run one after the other, WebMCP first, because they edit the same files: `src/components/App.tsx` (this spec's `pending` confirmation state, which the help guide's `confirmOpen` flag reads, the `liveRef`, and `useWebMcp`; the help guide's Help_Gate, inert, and focus return), `tests/properties/arbitraries.ts`, `README.md`, `.kiro/steering/tech.md`, `.kiro/steering/structure.md`, and `.kiro/steering/product.md`. `src/components/AppBar.tsx`, `src/styles/app.css`, and `scripts/check-pwa-build.ts` are edited only by the help guide; `src/components/ConfirmReplaceDialog.tsx` is edited here and read by the help guide's design. Start the help guide's tasks after task 11 passes, and set the package version and the `v1.7.0` tag only after both lists are complete.
- The tests cannot show how a real agent discovers and calls the tools, whether a browser prompts for `consequentialHint` tools, whether Chrome 149 to 158 accepts object results, or whether the origin trial token is valid for the production origin; the README manual checklist (task 10.4) covers them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3", "1.6", "1.8", "1.9"] },
    { "id": 1, "tasks": ["1.2", "1.4", "1.5", "1.7"] },
    { "id": 2, "tasks": ["1.10", "1.11"] },
    { "id": 3, "tasks": ["1.12", "1.13", "1.14", "1.15", "1.16", "1.17", "1.18", "1.19"] },
    { "id": 4, "tasks": ["2"] },
    { "id": 5, "tasks": ["3.1", "3.2", "3.4"] },
    { "id": 6, "tasks": ["3.3"] },
    { "id": 7, "tasks": ["3.5"] },
    { "id": 8, "tasks": ["4"] },
    { "id": 9, "tasks": ["5.1", "5.2", "5.3", "5.9"] },
    { "id": 10, "tasks": ["5.4", "5.8", "5.12", "5.13"] },
    { "id": 11, "tasks": ["5.5"] },
    { "id": 12, "tasks": ["5.6", "5.10"] },
    { "id": 13, "tasks": ["5.7", "5.11"] },
    { "id": 14, "tasks": ["6.1"] },
    { "id": 15, "tasks": ["6.2"] },
    { "id": 16, "tasks": ["7"] },
    { "id": 17, "tasks": ["8.1", "8.3"] },
    { "id": 18, "tasks": ["8.2", "8.4"] },
    { "id": 19, "tasks": ["9.1"] },
    { "id": 20, "tasks": ["10.1", "10.2", "10.3", "10.4"] },
    { "id": 21, "tasks": ["10.5"] },
    { "id": 22, "tasks": ["11"] }
  ]
}
```
