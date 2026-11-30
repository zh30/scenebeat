# Implementation Plan: scenebeat-scene-list

## Overview

The plan redesigns the rows of the "All scenes" list in TypeScript, following `design.md`. It starts with the pure core (`src/core/rowControls.ts` and `chooseTemplate` in `src/core/overrides.ts`) and their property tests P73 to P75, then adds the two icons and the new leaf components (`TemplateChip`, `SceneTextEditor`), then `SceneRow`. Next, `StoryboardList` is rewritten on top of `SceneRow`, `App` gets its new template binding, `SceneEditor.tsx` is deleted, and the existing tests are updated exactly as the design's "Existing tests to update" table lists. The CSS comes after the markup, then the documentation and the manual Chrome checklist. No runtime dependency is added, and no storyboard, override, Saved_Work, subtitle, or video behaviour changes. All commands use pnpm.

## Tasks

- [x] 1. Implement the pure row logic in `src/core/`
  - [x] 1.1 Implement `src/core/rowControls.ts`
    - Export `RowControlId` (`'select' | 'chip' | 'edit' | 'reset' | 'editor'`), `RowControls`, `ListControlsInput`, `openEditorIndex`, `listControls`, and `focusTarget` with the signatures of the design's "`src/core/rowControls.ts`" section
    - `openEditorIndex(n, e)`: `e` when `e` is an integer with `0 ≤ e < n`, else `null`
    - `listControls`: follow the design's "`listControls` rule" table (`current`, `editedMarker` from `edited[i] === true`, `editorOpen`, `editButton = current && !editorOpen`, `resetButton = current && editedMarker && !editorOpen`, `disabled = rendering`); return `[]` for a non-positive or non-finite `sceneCount`; treat missing `edited` entries as false; never throw
    - `focusTarget`: follow the design's "`focusTarget` rule" (null when the focused control is still present; `editor` when `edit` was focused and the editor opened; else `edit` when `editButton`; else `select`)
    - No React, no DOM, no I/O
    - _Requirements: 1.5, 2.2, 2.3, 4.2, 4.6, 5.1, 5.2, 5.3, 5.4, 5.10, 6.3, 6.4, 7.2, 7.9, 7.11, 8.1, 8.2, 9.1, 10.3, 13.4_

  - [x] 1.2 Add `chooseTemplate` to `src/core/overrides.ts`
    - `chooseTemplate(overrides, auto, rank, current, chosen)` returns `overrides` itself (same object) when `chosen === current`, otherwise `setManualTemplate(overrides, auto, rank, chosen)`, also when `chosen` equals the Template_Assigner result
    - Leave every existing export of `overrides.ts` unchanged
    - _Requirements: 3.5, 3.6, 13.4_

  - [x] 1.3 Add the row generators to `tests/properties/arbitraries.ts`
    - `listControlsInputArb`: scene count 0 to 40; Current_Scene position −2 to count + 2; edited flags of length max(0, count − 2) to count + 2; editing index `null`, in range, or out of range (negative, ≥ count, non-integer); rendering flag
    - `rowControlIdArb`: the five `RowControlId` values
    - `reachableRowControlsArb`: a `listControlsInputArb` with count ≥ 1 mapped through `listControls`, with one row picked
    - P74 reuses the existing `storyboardWithOverrides`, `liveKeyPairs`, and `sceneTemplate`
    - _Requirements: 4.6, 5.10, 6.3, 13.7_

  - [x]* 1.4 Write unit tests in `tests/rowControls.test.ts`
    - `listControls` examples: the current edited row shows edit and reset; the current unedited row shows edit only; an editor open on the current row hides both; an editor open on another row keeps the current row's actions; rendering disables every row but keeps visibility; an empty list gives `[]`
    - `openEditorIndex` with −1, n, 1.5, and null
    - `focusTarget` for every row of the design's "Focus management" table
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 6.3, 6.4, 7.9, 9.1, 10.3_

  - [x]* 1.5 Extend `tests/overrides.test.ts` for `chooseTemplate`
    - The same template returns the identical object (`toBe`); a different template records `manualTemplate`; choosing the automatic template on an unedited scene whose shown template differs records it
    - _Requirements: 3.5, 3.6_

  - [x]* 1.6 Write property test for row control visibility in `tests/properties/p73-row-controls.property.test.ts`
    - **Property 73: Row control visibility**
    - Use `listControlsInputArb`; check the entry count and every field per row against the rule stated in the property, and that no row other than the Current_Scene's shows a Row_Action
    - **Validates: Requirements 1.5, 2.3, 4.2, 4.6, 5.1, 5.2, 5.3, 5.4, 5.10, 7.2, 7.11, 8.1, 8.2, 9.1, 10.3**

  - [x]* 1.7 Write property test for the template choice in `tests/properties/p74-template-choice.property.test.ts`
    - **Property 74: Choosing the shown template is a no-op**
    - Use `storyboardWithOverrides` (non-empty), a scene position, `liveKeyPairs` for the rank, and `sceneTemplate`; compute `current` from `applyOverrides`; check `toBe` for the same template, otherwise deep equality with `setManualTemplate` and that applying the result gives template `t` with `templateSource: 'manual'`
    - **Validates: Requirements 3.5, 3.6**

  - [x]* 1.8 Write property test for the focus target in `tests/properties/p75-focus-target.property.test.ts`
    - **Property 75: Focus target after a control disappears**
    - Use `rowControlIdArb` and `reachableRowControlsArb`; check that the result is null exactly when the focused control is present, and otherwise a present control chosen in the stated order
    - **Validates: Requirements 6.3, 6.4, 7.9**

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Add the icons and the new row components
  - [x] 3.1 Add `PencilIcon` and `ResetIcon` to `src/components/icons.tsx`
    - Inline SVGs from the design's "`src/components/icons.tsx`" section, using the shared `base` props (20x20, `aria-hidden`, `focusable={false}`), stroked in `currentColor`
    - _Requirements: 5.7, 13.3_

  - [x] 3.2 Implement `src/components/TemplateChip.tsx`
    - Props `template`, `sceneNumber`, `disabled?`, `onChange?(t)`
    - With `onChange`: a native `<select className="sb-chip" data-template={template} data-row-control="chip" aria-label="Template for scene N" value={template}>` with one `<option>` per `TEMPLATES` entry labelled from `TEMPLATE_LABELS` (no "(auto)" marker); `onChange` passes `e.target.value`; `disabled` passed through
    - Without `onChange`: `<span className="sb-chip sb-chip--static" data-template>` with the Template_Name and no chevron
    - No menu or popover library; the platform supplies opening keys, arrow keys, Escape, outside-click dismissal, and the touch picker
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.8, 3.9, 3.10, 3.11, 3.12, 9.1, 9.2, 13.1, 13.3_

  - [x] 3.3 Implement `src/components/SceneTextEditor.tsx`
    - Props `sceneNumber`, `initialText`, `disabled`, `onSave(raw): string | null`, `onClose()`, `onReveal?(el)`; mounted only while open, draft initialised from `initialText`
    - On mount: focus the field, select its text, call `onReveal(field)`
    - Render a visually hidden `<label>` "Text of scene N", `<textarea className="sb-editor__field" rows={1}>` that grows to its `scrollHeight` and wraps, the optional `<p className="sb-editor__error" role="alert">` directly below it (`aria-invalid` and `aria-describedby` on the field), and `.sb-editor__edit-actions` with Save ("Save text of scene N", primary) and Cancel ("Cancel editing scene N", ghost)
    - Keys: Enter outside IME composition saves; Shift+Enter is swallowed (no line break, no save); Escape cancels; Enter and Escape are ignored while `isComposing` or `keyCode === 229`
    - Save: `onSave(draft)`; null closes through `onClose()`; a message keeps the draft, shows the alert (empty string falls back to `EMPTY_TEXT_MESSAGE`), refocuses the field, and calls `onReveal(message)`; typing clears the message
    - Move the text-editing code of `src/components/SceneEditor.tsx` here, unchanged apart from the open state; do not delete `SceneEditor.tsx` yet
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.7, 7.8, 7.10, 9.1_

  - [x]* 3.4 Write component tests in `tests/TemplateChip.test.tsx`
    - A `SELECT` with role `combobox`, name "Template for scene 3", the four options by Template_Name in `TEMPLATES` order with no "(auto)" text, value equal to the template, `data-template` set; `change` calls `onChange` with the value; disabled state; the static variant is a `span` with the label and no combobox
    - _Requirements: 3.1, 3.3, 3.8, 3.12, 9.2, 13.1_

  - [x]* 3.5 Write component tests in `tests/SceneTextEditor.test.tsx`
    - Port the text-editing cases of `tests/SceneEditor.test.tsx`: prefilled, focused field with its text selected; Save button and Enter save; Escape and Cancel cancel; Shift+Enter neither saves nor inserts a line break; Enter during IME composition is ignored; a rejected save keeps the draft with `aria-invalid="true"` and the `role="alert"` message "Scene text can't be empty.", and typing clears it; disabled field and buttons; `onReveal` with the field on mount and with the alert on error; the names "Text of scene N", "Save text of scene N", "Cancel editing scene N"
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.8, 7.10_

  - [x] 3.6 Implement `src/components/SceneRow.tsx`
    - Props `scene`, `controls: RowControls`, `onSelect()`, `handlers?` (`onTemplateChange`, `onEditOpen`, `onEditClose`, `onSaveText`, `onReset`, `onReveal?`)
    - Editable row: the `li.sb-list__item` markup of the design's "Markup" section with `data-current`, `data-editing`, `data-edited`; the Row_Select_Control `button.sb-list__row[data-row-control="select"]` (number, text with `sb-visually-hidden` while editing, Edited_Marker), always enabled, `aria-current="true"` only on the current row; then `TemplateChip`, then `.sb-row__actions` with the Edit_Text_Button and Reset_Button (`title`, `aria-label`, icons, `disabled`), then `.sb-editor[data-row-control="editor"]` holding `SceneTextEditor`; all as siblings, with `{' '}` text nodes between the name parts
    - Read-only row (no `handlers`): the button alone with the static `TemplateChip` inside it, no Edited_Marker, no Row_Actions
    - Focus management as in the design's "Focus management" steps: track `lastFocused` from `focusin` via `closest('[data-row-control]')`; on blur to outside the `li` clear it, on blur with `relatedTarget === null` clear it after `setTimeout(0)`; in a dependency-free `useLayoutEffect`, when the tracked element is gone and `document.activeElement` is `null` or `body`, focus `focusTarget(...)` with `{ preventScroll: true }` (`'editor'` and null do nothing)
    - No Arrow-key handling and no double-click handler
    - _Requirements: 1.2, 1.3, 1.9, 1.10, 2.1, 2.2, 2.3, 2.4, 3.4, 4.1, 4.3, 5.1, 5.2, 5.3, 5.4, 5.7, 5.8, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.5, 7.9, 7.14, 8.4, 9.1, 9.2, 12.7, 13.1_

- [x] 4. Rebuild the list and wire the app
  - [x] 4.1 Rewrite `src/components/StoryboardList.tsx` on top of `SceneRow`
    - Keep the props (`storyboard`, `currentIndex`, `onSelect`, `editor?`, `onEditingChange?`, `onEditorReveal?`), the `section` named "Storyboard", the List_Summary markup with the test ids `storyboard-total` and `storyboard-count-<template>` and `.sb-list__num`, every template entry including zero counts, "scene"/"scenes", and the empty message "Scenes will be listed here, one per sentence."
    - Render `ol.sb-list__rows.sb-scroll[data-scroll-region]` with one `SceneRow` per Scene keyed by `scene.index`, using `listControls({ sceneCount, currentIndex, edited: scenes.map((s) => editor.isEdited(s.index)), editingIndex, rendering: editor.disabled })`
    - Hold `editingIndex`; opening an editor replaces any open one without saving and calls `editor.onEditStart`; when `openEditorIndex` returns null while `editingIndex` is set, reset it during render so the editor does not reopen when scenes return
    - Report `onEditingChange(openIndex !== null)` as today; pass `onEditorReveal` to each row as `onReveal`
    - Without `editor`, render read-only `SceneRow`s; stop importing `SceneEditor`
    - _Requirements: 1.1, 2.3, 2.5, 2.6, 4.5, 7.11, 7.12, 7.13, 8.1, 8.2, 8.3, 9.3, 10.1, 10.2, 10.3, 11.1, 11.4, 11.5, 11.6, 12.1, 12.8, 13.1_

  - [x] 4.2 Change the template binding in `src/components/App.tsx`
    - `onTemplateChange(i, t)`: return when `auto.scenes[i]` or `storyboard.scenes[i]` is missing or `locked`; `next = chooseTemplate(overrides, auto.scenes[i], ranks[i], storyboard.scenes[i].template, t)`; return when `next === overrides`; else `setOverrides(next)` and `stopForEdit()` (pause and retime, keeping the Current_Scene and the Player position)
    - Keep `isEdited`, `onSaveText`, `onReset`, `onEditStart`, `disabled: locked`, `onEditingChange={setEditing}`, `onEditorReveal={revealInScrollRegion}`, the `scene-selected` dispatch on row selection, and the "All scenes" heading and aside; add no list scrolling on `state.index` changes
    - _Requirements: 2.5, 2.6, 3.5, 3.6, 3.7, 4.5, 5.9, 7.7, 7.12, 7.13, 9.1, 13.5_

  - [x] 4.3 Delete `src/components/SceneEditor.tsx` and `tests/SceneEditor.test.tsx`
    - Confirm with a search that no module or test imports `SceneEditor` any more; its cases now live in `tests/SceneTextEditor.test.tsx`, `tests/TemplateChip.test.tsx`, and `tests/StoryboardList.test.tsx`
    - _Requirements: 13.6, 14.1_

  - [x] 4.4 Update the existing cases in `tests/StoryboardList.test.tsx`
    - Keep the read-only cases unchanged; add a `ListHarness` that holds `currentIndex` and passes `onSelect={setCurrent}`
    - Apply the design's table: "hosts a SceneEditor in every row" checks every row's combobox value and text, "Edit text of scene N" only in the current row, "Edited" only in row 3, and no "Auto"; select row 3 before "Edit text of scene 3" in the one-editor case; select row 4 before editing and row 3 before Reset in the scene-index case, and the disabled Reset of scene 1 becomes absent; the disabled-controls case expects actions only in the current row; the `onEditingChange` cases select rows 2, 1, and 3 before their edit buttons with unchanged call sequences
    - _Requirements: 13.6, 14.1_

  - [x] 4.5 Update the existing cases in `tests/App.test.tsx`
    - Replace `rowChip` with `rowEdited(container, n)` (true when row `n` has `.sb-list__edited`; `'Edited'` → `true`, `'Auto'` → `false`); `saveSceneText(n, …)` first clicks row `n`'s `.sb-list__row`; "opening the text editor pauses playback…" uses "Edit text of scene 2"; the final Reset check expects `queryByRole(...)` to be null; the render-lock test checks "Edit text of scene 2"
    - Leave `tests/App.layout.test.tsx` and `tests/App.update.test.tsx` unchanged unless they fail for a reason this spec replaces
    - _Requirements: 13.6, 14.1_

  - [x] 4.6 Update `tests/App.persistence.test.tsx`
    - Replace `rowChip` with `rowEdited` as in task 4.5 (`'Edited'` → `true`, `'Auto'` → `false`)
    - _Requirements: 13.5, 13.6_

  - [x]* 4.7 Extend `tests/StoryboardList.test.tsx` with the new cases
    - Every new case listed for `tests/StoryboardList.test.tsx` in the design's test table: rows with number, text, and chip as siblings and nothing interactive inside the row button; full long text and "Edited" in the row's accessible name; no "Auto"; Row_Actions only in the current row with `title` and an `svg`; focus order select, chip, edit, reset; clicking row 3 keeps focus on its button and the next focusables are chip 3 and "Edit text of scene 3"; focus on "Edit text of scene 1" moves to row 1's button when `currentIndex` becomes 2, with the list's `scrollTop` unchanged; Reset moves focus to the same row's edit button; ArrowDown on a row button does not move focus; double-click on the text opens no editor; Save and Cancel return focus to the edit button on the current row and to the row button on another row; an open editor keeps its draft and alert when `currentIndex` changes, the new current row shows its actions, and its edit button closes the first editor without saving; `data-editing` on the editing row; disabled bindings disable every chip, action, and editor control while the marker stays and row buttons stay enabled, and re-enable on the next render; an emptied storyboard closes the editor, reports `onEditingChange(false)`, and the editor does not reopen; the summary shows 0 for every template when empty; the `section` "Storyboard" contains an `ol`
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.9, 2.1, 2.2, 2.3, 2.4, 2.6, 4.1, 4.2, 4.3, 4.6, 5.1, 5.2, 5.3, 5.4, 5.7, 5.8, 5.9, 6.1, 6.2, 6.3, 6.4, 6.5, 7.9, 7.11, 7.12, 7.14, 8.1, 8.2, 8.3, 8.4, 9.1, 9.2, 9.3, 10.1, 10.2, 10.3, 11.1, 11.6, 12.1, 12.7, 12.8, 13.7_

  - [x]* 4.8 Extend `tests/App.test.tsx` for the template change on another row
    - A template change on scene 3 while scene 1 is current keeps the position "1 / 3", stops playback, and shows the Edited_Marker on row 3 in the same render; choosing the shown template leaves the row unedited
    - _Requirements: 3.6, 3.7, 4.5, 13.7_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`. Ensure all tests pass, ask the user if questions arise.

- [x] 6. Style the compact rows
  - [x] 6.1 Update `src/styles/app.css`
    - Apply the design's "Styling" section: the one-line List_Summary (0.75rem, 6 px dots); `container: sb-scenes / inline-size` and a 2 px gap on `.sb-list__rows`; the `.sb-list__item` grid with areas `select chip` / `actions actions` / `editor editor`, 4 px padding, the current-row accent border and background, the dashed editing highlight (accent border when also current), and the fine-pointer hover background; the `@container sb-scenes` rules at 30rem (unedited rows) and 34rem (all rows) that move `actions` to the first line
    - `.sb-list__row` as a 44 px min-height grid (2rem number, text, marker); `.sb-list__index` in `--sb-muted` (accent and bold on the current row); `.sb-list__text` clamped to two lines (`-webkit-line-clamp: 2`, `line-clamp: 2`, `max-height: calc(2 * 1.4em)`, `overflow: hidden`, `overflow-wrap: anywhere`, no `white-space: nowrap` or `text-overflow`); `.sb-list__edited` pill with `white-space: nowrap`
    - `.sb-chip`: 44 px box with an 8 px transparent top and bottom border and `background-clip: padding-box`, `appearance: none`, the two-gradient chevron in `currentColor`, the four `data-template` colours and tints, `option` colours, `:focus-visible` offset, dimmed `:disabled`, and `.sb-chip--static`; `.sb-row__actions` and 44 px round `.sb-row__action` buttons with hover and disabled states; `.sb-list__item > .sb-editor` on the editor line aligned with the text column
    - Transitions only on `background-color`, `border-color`, and `opacity` at 160 ms; `@media (prefers-reduced-motion: reduce)` sets `transition: none` on `.sb-list__item`, `.sb-list__row`, `.sb-chip`, `.sb-row__action`; `@media (pointer: coarse)` sets `.sb-chip` to `font-size: 16px`
    - Remove the rules the design lists under "Removed rules" and retarget the selector lists that named removed classes to `.sb-chip` and `.sb-list__edited`; keep `.sb-editor__field`, `.sb-editor__error`, `.sb-editor__edit-actions`, `.sb-editor__save`, `.sb-editor__cancel`, and the `.sb-list__text` `user-select: text` rule
    - No new image or font files; `sceneTheme.ts` untouched
    - _Requirements: 1.4, 1.6, 1.7, 1.8, 1.10, 2.2, 3.1, 3.2, 3.11, 3.13, 3.14, 4.4, 5.5, 5.6, 5.7, 6.6, 8.4, 9.2, 11.2, 11.3, 11.4, 12.2, 12.3, 12.4, 12.5, 12.6, 13.3_

  - [x]* 6.2 Extract the CSS parser into `tests/cssRules.ts`
    - Move `parseCss`, `rulesStyling`, `values`, and `has` (and the `Rule` type they need) out of `tests/layoutCss.test.ts` into the new helper module with no tests of its own; change `tests/layoutCss.test.ts` to import them, with its assertions unchanged
    - _Requirements: 13.6, 13.8_

  - [x]* 6.3 Write CSS tests in `tests/sceneListCss.test.ts`
    - Using `tests/cssRules.ts` on the text of `src/styles/app.css`: `.sb-list__text` has `-webkit-line-clamp: 2`, `overflow: hidden`, `overflow-wrap: anywhere`, and no `white-space: nowrap`; `.sb-chip` has `min-height: 44px` and `appearance: none`; `.sb-row__action` is 44 px wide and tall; a `@media (pointer: coarse)` rule sets `.sb-chip` to `font-size: 16px`; every `transition` on `.sb-list__item`, `.sb-list__row`, `.sb-chip`, `.sb-row__action` names only `background-color`, `border-color`, or `opacity` at ≤ 160 ms; a `@media (prefers-reduced-motion: reduce)` rule sets `transition: none` on those four; an `@container sb-scenes` rule places `actions` on the first line; `.sb-list__rows` declares `container: sb-scenes / inline-size`; hover rules on `.sb-list__item` set only `background`
    - _Requirements: 1.4, 1.8, 3.11, 3.13, 5.5, 5.7, 12.3, 12.4, 12.5, 13.8_

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `pnpm test` and `pnpm build`; confirm `dependencies` in `package.json` still holds only `react` and `react-dom` and that test changes are limited to the behaviour this spec replaces. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.2, 13.5, 13.6_

- [x] 8. Update the documentation and the manual checklist
  - [x] 8.1 Update `.kiro/steering/product.md`
    - Items 4 and 6: one compact row per scene with an "Edited" marker on edited scenes only, the template chosen from the coloured chip, and edit text and reset on the selected scene's row, editing in place; add `.kiro/specs/scenebeat-scene-list/` to the specs in scope and the exclusions of Requirement 14.4; keep the front matter and the rest of the scope text
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 8.2 Update `.kiro/steering/tech.md`
    - Add `rowControls` to the list of pure core modules; add P73 to P75 as `scenebeat-scene-list` to the property numbering and change the next free number to P76; keep the front matter
    - _Requirements: 13.4, 13.7_

  - [x] 8.3 Update `.kiro/steering/structure.md`
    - Add the spec folder `scenebeat-scene-list/` (Properties 73 to 75), `src/core/rowControls.ts`, `chooseTemplate` in the `overrides.ts` line, the components `SceneRow`, `TemplateChip`, `SceneTextEditor` (and remove `SceneEditor`), `tests/cssRules.ts`, `sceneListCss`, `rowControls`, `TemplateChip`, `SceneTextEditor` tests, the new generators, and change the next free property number to P76 (also in "Where new code goes"); keep the front matter
    - _Requirements: 13.4, 14.2_

  - [x] 8.4 Update `README.md`
    - Add a short note on the compact scene list (chip picker, Edited marker, actions on the selected row) and the manual Chrome checklist from the design's "Manual Chrome checklist" (widths, long text, chip and native picker, keyboard and focus, editor, render lock, summary, contrast, reduced motion, screen reader); keep the existing content that `tests/repo.test.ts` checks
    - _Requirements: 1.6, 1.8, 3.9, 3.10, 3.11, 5.5, 5.6, 6.6, 11.2, 11.3, 12.1, 12.2, 12.3, 12.4, 12.6_

- [x] 9. Final checkpoint - Build, test, and check the PWA output
  - Run `pnpm build`, `pnpm test`, and `pnpm check:pwa`, and fix every error or failing test they report until all three succeed. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.2, 13.5, 13.6_

- [x] 10. Follow-up fixes from the manual Chrome check
  - [x] 10.1 Recompute the Row_Actions thresholds and style the Scenes_Header in `src/styles/app.css`
    - Replace the two `@container sb-scenes` rules at 30rem (`.sb-list__item:not([data-edited])`) and 34rem (`.sb-list__item`) with the four rules of the design's "Styling" section: inside `@media (pointer: fine), (pointer: none)` at 24rem (unedited rows) and 26.5rem (all rows), inside `@media (pointer: coarse)` at 25rem and 28rem, each setting `grid-template-columns: minmax(0, 1fr) auto auto` and `grid-template-areas: 'select chip actions' 'editor editor editor'`
    - Update the comment above them to state the computed needs (374 px and about 422 px with a fine pointer, 394 px and about 442 px with a coarse pointer) and the text column minimums (160 px unedited, 104 px edited)
    - Add `.sb-step--scenes { flex-wrap: wrap; row-gap: 4px; }` and `.sb-step--scenes .sb-list__total { color: var(--sb-muted); font-size: 0.875rem; white-space: nowrap; }`; keep `.sb-list__total strong` and every other List_Summary rule
    - Change nothing else in the row, chip, or action rules
    - _Requirements: 5.5, 5.6, 5.11, 5.12, 11.2, 11.3, 11.9_

  - [x] 10.2 Add `src/components/SceneTotal.tsx` and the `showTotal` prop of `src/components/StoryboardList.tsx`
    - `SceneTotal({ count })` renders `<span className="sb-list__total"><strong data-testid="storyboard-total">{count}</strong> {count === 1 ? 'scene' : 'scenes'}</span>`, the markup `StoryboardList` renders today
    - `StoryboardList` gets `showTotal?: boolean` (default `true`) and renders `<SceneTotal count={total} />` at the start of `.sb-list__summary` only when it is true; the `ul.sb-list__counts`, the test ids `storyboard-count-<template>`, and `.sb-list__num` stay as they are
    - _Requirements: 11.1, 11.6, 11.7, 11.10_

  - [x] 10.3 Move the total into the Scenes_Header in `src/components/App.tsx`
    - In the Scenes `AppPanel`, give the header `div` the classes `sb-step sb-step--scenes` and render, in this order, the existing `h2.sb-step__title#sb-scenes` with `tabIndex={-1}` and the text "All scenes", `<SceneTotal count={total} />`, and `<span className="sb-step__aside">Click to preview</span>` (replacing "Click a scene to jump to it")
    - Pass `showTotal={false}` to `StoryboardList`; keep every other prop and the `AppPanel` `headingId="sb-scenes"`
    - _Requirements: 11.7, 11.8, 11.9_

  - [x]* 10.4 Extend `tests/sceneListCss.test.ts` for the new thresholds and the Scenes_Header
    - For the `.sb-list__item` rules inside an `@container sb-scenes` block whose first `grid-template-areas` line contains `actions`: parse the `min-width` (in rem) from the container header and the pointer media block from `atRulesOf(r, 'media')`; check that the fine-pointer block (`pointer: fine`) holds a `:not([data-edited])` rule at ≤ 24rem and an all-rows rule at ≤ 26.5rem, that the `pointer: coarse` block holds the same pair at ≤ 25rem and ≤ 28rem, and that no such rule sits outside a pointer media block
    - `.sb-step--scenes` has `flex-wrap: wrap`
    - Keep the existing cases unchanged; the existing "places the actions on the first line" case must still pass
    - _Requirements: 5.5, 5.6, 5.11, 5.12, 11.9, 13.9_

  - [x]* 10.5 Extend `tests/StoryboardList.test.tsx` for `showTotal`
    - With `showTotal={false}`: `queryByTestId('storyboard-total')` is null and every `storyboard-count-<template>` entry still shows its `.sb-list__num`; leave the existing total cases (which use the default) unchanged
    - _Requirements: 11.6, 11.10, 13.10_

  - [x]* 10.6 Extend `tests/App.test.tsx` for the Scenes_Header
    - After loading a transcript: `getAllByTestId('storyboard-total')` has length 1; that element is inside the parent of `#sb-scenes` and not inside `.sb-list__summary`; its `span.sb-list__total` reads "3 scenes" for a three-scene transcript; the text "Click to preview" is shown; `getByRole('region', { name: 'All scenes' })` finds the Scenes_Panel
    - Leave the existing `total()` helper and its cases unchanged
    - _Requirements: 11.7, 11.8, 13.10_

  - [x] 10.7 Update `README.md` and `.kiro/steering/structure.md`
    - README manual Chrome checklist: replace the width and summary items with items 1 and 7 of the design's "Manual Chrome checklist" (Scene_List_Widths 434, 438, 466, and about 336 px; actions on the first line at 434 px and wider with a fine pointer; Scenes_Header and Count_Line on one line at 320 px); keep the content `tests/repo.test.ts` checks
    - `structure.md`: add `SceneTotal` to the `src/components/` list; keep the front matter
    - _Requirements: 5.11, 11.2, 11.9_

  - [x] 10.8 Checkpoint - Ensure all tests pass
    - Run `pnpm test`, `pnpm build`, and `pnpm check:pwa`. Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 13.6_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster pass. Tasks 4.3 to 4.6 change or delete existing tests but are not optional: without them the suite fails after the list is rewritten (Requirement 13.6).
- Property tests use fast-check with `{ numRuns: 100 }`, one property per file, each starting with `// Feature: scenebeat-scene-list, Property N: <title>` and `// **Validates: Requirements X.Y**`.
- Shared generators go into `tests/properties/arbitraries.ts` only in task 1.3, so the property test tasks never edit the same file.
- `tests/StoryboardList.test.tsx` is edited by tasks 4.4 and 4.7, and `tests/App.test.tsx` by tasks 4.5 and 4.8; each pair runs in separate waves. `tests/layoutCss.test.ts` is edited only by task 6.2.
- Real layout, the native picker, focus scrolling, contrast, and touch cannot be verified in jsdom; they are covered by the pure-function properties, the CSS text assertions, component tests, and the manual Chrome checklist in the README (task 8.4).
- Section 10 holds the follow-up fixes from the manual Chrome check (amended criteria 5.5, 5.6, 11.1 to 11.3 and new criteria 5.11, 5.12, 11.7 to 11.10, 13.9, 13.10). It adds no property; P76 stays the next free number. Tasks 10.1 and 10.7 edit `src/styles/app.css` and `README.md`, which section 11 of `.kiro/specs/scenebeat-app-layout/tasks.md` also edits; run the two sections one after the other, not in parallel.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.4", "1.5"] },
    { "id": 2, "tasks": ["1.6", "1.7", "1.8"] },
    { "id": 3, "tasks": ["2"] },
    { "id": 4, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 5, "tasks": ["3.4", "3.5", "3.6"] },
    { "id": 6, "tasks": ["4.1", "4.2"] },
    { "id": 7, "tasks": ["4.3", "4.4", "4.5", "4.6"] },
    { "id": 8, "tasks": ["4.7", "4.8"] },
    { "id": 9, "tasks": ["5"] },
    { "id": 10, "tasks": ["6.1", "6.2"] },
    { "id": 11, "tasks": ["6.3"] },
    { "id": 12, "tasks": ["7"] },
    { "id": 13, "tasks": ["8.1", "8.2", "8.3", "8.4"] },
    { "id": 14, "tasks": ["9"] },
    { "id": 15, "tasks": ["10.1", "10.2"] },
    { "id": 16, "tasks": ["10.3", "10.4", "10.5", "10.7"] },
    { "id": 17, "tasks": ["10.6"] },
    { "id": 18, "tasks": ["10.8"] }
  ]
}
```
