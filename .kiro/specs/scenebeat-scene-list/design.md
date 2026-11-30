# Design Document: scenebeat-scene-list

## Overview

This design turns each entry of the "All scenes" list into one compact Scene_Row: position number, Effective_Text clamped to two lines, an Edited_Marker on Edited_Scenes only, and a coloured Template_Chip that is itself the template picker. The edit-text and reset buttons (Row_Actions) appear only on the row of the Current_Scene, and text editing opens inside that row. The List_Summary shrinks to one short line.

It builds on `scenebeat-mvp`, `scenebeat-edit-export`, `scenebeat-pwa`, and `scenebeat-app-layout`. No storyboard, override, Saved_Work, subtitle, or video behaviour changes. The change is limited to:

- **Pure logic in `src/core/`**: a new `rowControls.ts` (which controls each row shows and enables, and where focus goes when a focused control disappears) and one new helper `chooseTemplate` in `overrides.ts` (choosing the shown template is a no-op). These carry P73 to P75.
- **UI in `src/components/`**: `StoryboardList` keeps the summary, the `ol`, the open-editor index, and the Editing_Session report. `SceneEditor.tsx` is removed and split into `SceneRow.tsx` (one row), `TemplateChip.tsx` (the chip-styled `<select>`), and `SceneTextEditor.tsx` (the Inline_Editor). `icons.tsx` gains a pencil and a reset icon. `App` changes one binding.
- **Styles**: plain CSS in `src/styles/app.css`, reusing the existing colour variables and badge tints. No new dependencies, images, or fonts.

**Amendment (manual Chrome check).** Two follow-up fixes change this design: the container query thresholds that put the Row_Actions on the first line are recomputed from the CSS (24rem and 26.5rem for fine pointers, 25rem and 28rem for coarse pointers, see "Widths behind the container query thresholds"), and the scene total moves from the List_Summary into the Scenes_Header through a new `SceneTotal` component and a `showTotal` prop on `StoryboardList` (see "Scenes_Header markup"). Neither adds a property; P73 to P75 are unchanged.

### Decisions

| Decision | Choice | Reason |
|---|---|---|
| Picker | Native `<select class="sb-chip">` styled as a pill (Decision 1, Req 3.12) | Keeps the `combobox` role and the name "Template for scene N" that existing tests and screen readers use. The platform provides Enter/Space/Alt+Down opening, arrow keys, Escape, outside-click dismissal, and the native picker on phones (Req 3.9 to 3.11). A custom listbox would need its own keyboard, dismissal, and positioning code inside a Scroll_Region. |
| 44 px target with a small pill | The `<select>` box is 44 px tall; an 8 px transparent top and bottom border with `background-clip: padding-box` draws a 28 px pill inside it | The border belongs to the element, so a tap anywhere in the 44 px box opens the picker (Req 3.11), while the row stays within 56 px (Req 1.6). `::before` hit-area tricks do not work on `<select>`, and a wrapper larger than the select would not open it. |
| Chevron | Two CSS `linear-gradient` triangles in `currentColor`, as `.sb-editor__select` already draws | No image file and no SVG data URI; the chevron takes the template colour automatically (Req 3.2, 13.3). |
| Component split | `SceneRow`, `TemplateChip`, `SceneTextEditor`, one per file; `SceneEditor.tsx` deleted | The old `SceneEditor` mixed controls that now live in different grid cells of one row. Each new component has one job and is tested on its own. The glossary term Scene_Editor keeps naming the three together. |
| Markup | Row_Select_Control, Template_Chip, Row_Actions, and Inline_Editor are siblings inside the `li` | No interactive control nests inside another (Req 12.7). The number, text, and Edited_Marker stay inside the Row_Select_Control so a click anywhere on them selects the scene and its accessible name carries the full text and "Edited" (Req 1.9, 4.3). |
| Inline_Editor placement | A second grid row inside the same `li`, directly under the first; the Effective_Text in the button becomes visually hidden while the editor is open | A `<textarea>` cannot go inside the button. Putting the field on its own full-width line keeps it usable at a 280 px panel width, and the number, Edited_Marker, and Template_Chip stay visible on the first line (Req 7.1, 7.5). |
| Row_Actions line break | A CSS container query on the scene list: actions share the first line from a Scene_List_Width of 24rem (rows without the Edited_Marker) or 26.5rem (all rows) with a fine pointer, and 25rem or 28rem with a coarse pointer; below that they wrap to a right-aligned second line | Keeps the text column at 160 px (unedited) or 104 px (edited) or more (Req 5.5, 5.6, 5.12) without measuring in JavaScript, and puts the actions on the first line at every measured layout width from 434 px (Req 5.11). The first thresholds (30rem and 34rem) were about 70 px above the computed need and above every real list width; the amendment computes them from the CSS (see "Widths behind the container query thresholds"). Without container query support the actions always use the second line, which also satisfies the rule. |
| Actions in the chip column (considered for the amendment) | Rejected | Stacking the Row_Actions under the Template_Chip makes the row 44 + 44 px tall, the same height as the second line. Replacing the chip with the actions on the current row would hide the Scene_Template (Req 1.3, 3.4). Letting the text column shrink below the minimum keeps the height (two clamped lines are 42 px, under the 44 px controls) but makes the text unreadable, so the minimum stays and the thresholds move instead. |
| Scene total placement (amendment) | The total moves from the List_Summary into the Scenes_Header next to "All scenes"; the hint shortens to "Click to preview". A new `SceneTotal` component renders the total markup; `StoryboardList` gets `showTotal` (default `true`) and `App` passes `false` | The Count_Line alone fits one line in the Wide_Layout side column (Req 11.2), and the total stays one element with the `storyboard-total` test id (Req 11.6). The default keeps the read-only list and every existing `StoryboardList` test unchanged (Req 11.10). `SceneTotal` is its own file because the project keeps one component per file. |
| Visible-control logic | Pure `listControls` in `src/core/rowControls.ts`; components only render its result | Follows the steering rule that logic lives in `src/core/`; the visibility rules become one property (P73) instead of many component cases. |
| Focus when a control disappears | `SceneRow` remembers which of its controls last had focus; after a commit that removed it while focus fell to `body`, it focuses `focusTarget(...)` with `preventScroll: true` | Covers playback moving the Current_Scene away (Req 6.3), Reset (Req 6.4), and closing the editor (Req 7.9) with one rule (P75). `preventScroll` keeps the list still while playback advances (Req 2.6); the target sits in the same row, which is already on screen. |
| Same-template choice | `chooseTemplate` returns the same `overrides` object when the chosen template equals the shown one; `App` then does nothing | A native `<select>` fires no `change` for the selected option, so this is a guard for programmatic or assistive-technology changes; it guarantees that the shown template never turns a Scene into an Edited_Scene (Req 3.6). |
| Read-only list | Without `editor` bindings, the row is the button alone with a static chip inside it | The MVP mode has no other controls, so the button can hold the chip as before (Req 13.1), and the existing read-only tests keep passing unchanged. |
| Class names | Keep `.sb-list__item` (row `li`), `.sb-list__row` (Row_Select_Control), `.sb-list__index`, `.sb-list__text`, `.sb-editor__field` | Existing App tests query these; keeping them limits test changes to the behaviour this spec replaces (Req 13.6). |

## Architecture

```mermaid
flowchart TB
  APP["App<br/>SceneEditorBindings (isEdited, disabled,<br/>onTemplateChange via chooseTemplate, onSaveText, onReset, onEditStart)"]
  APP --> SL["StoryboardList<br/>summary · ol · editingIndex · Editing_Session report"]
  SL --> RC["core/rowControls.ts<br/>listControls()"]
  SL --> ROW["SceneRow ×N (li.sb-list__item)"]
  ROW --> BTN["button.sb-list__row<br/>number · text · Edited_Marker"]
  ROW --> CHIP["TemplateChip<br/>select.sb-chip"]
  ROW --> ACT["Row_Actions<br/>Edit_Text_Button · Reset_Button (icons.tsx)"]
  ROW --> ED["SceneTextEditor<br/>textarea · alert · Save · Cancel"]
  ROW --> FT["core/rowControls.ts<br/>focusTarget()"]
  APP --> CT["core/overrides.ts<br/>chooseTemplate()"]
```

### Row anatomy

```mermaid
flowchart LR
  subgraph LI["li.sb-list__item (grid)"]
    direction LR
    subgraph SEL["button.sb-list__row (area: select)"]
      N["span.sb-list__index"] --> T["span.sb-list__text"] --> E["span.sb-list__edited"]
    end
    C["select.sb-chip (area: chip)"]
    A["div.sb-row__actions (area: actions)<br/>current row only"]
    X["div.sb-editor (area: editor)<br/>open editor only"]
  end
```

| Row state | Grid areas (list narrower than the threshold) | Grid areas (list at or above the threshold) |
|---|---|---|
| Other row | `"select chip"` | `"select chip"` |
| Current row, editor closed | `"select chip" "actions actions"` | `"select chip actions"` |
| Row with open editor (current or not) | `"select chip" "editor editor"` | `"select chip" "editor editor"` |

The first line always holds the number, the text (or nothing while editing), the Edited_Marker, and the chip, so the chip never moves between states.

### Focus flow

```mermaid
sequenceDiagram
  participant U as User / playback
  participant SL as StoryboardList
  participant R as SceneRow k
  participant C as core focusTarget
  R->>R: onFocus: lastFocused = data-row-control of target
  U->>SL: currentIndex changes / Reset / Save or Cancel
  SL->>R: new RowControls (Edit or Reset button gone, or editor closed)
  Note over R: React removes the focused button; focus falls to body
  R->>R: useLayoutEffect: lastFocused element gone and activeElement is body
  R->>C: focusTarget(lastFocused, controls)
  C-->>R: 'edit' | 'select' | 'editor' | null
  R->>R: focus target with preventScroll (skip for 'editor': SceneTextEditor focuses its field)
```

## Components and Interfaces

All signatures are TypeScript. `Scene`, `SceneTemplate`, `SceneOverrides`, and `TEMPLATES` come from `src/core/types.ts`.

### `src/core/rowControls.ts` (new)

```ts
/** The focusable controls of a Scene_Row, as named by `data-row-control` in the markup. */
export type RowControlId = 'select' | 'chip' | 'edit' | 'reset' | 'editor';

export interface RowControls {
  current: boolean;       // the Current_Scene's row: aria-current and highlight (Req 2.2, 2.3)
  editedMarker: boolean;  // "Edited" shown (Req 4.1, 4.2)
  editButton: boolean;    // Edit_Text_Button shown (Req 5.1, 5.4)
  resetButton: boolean;   // Reset_Button shown (Req 5.2 to 5.4)
  editorOpen: boolean;    // Inline_Editor shown (Req 7.11)
  disabled: boolean;      // chip, Row_Actions, and editor disabled (Req 9.1); the Row_Select_Control never is
}

export interface ListControlsInput {
  sceneCount: number;
  currentIndex: number;           // Player position
  edited: readonly boolean[];     // edited[i]: Scene i has a Scene_Override; missing entries count as false
  editingIndex: number | null;    // StoryboardList state; may be stale after the storyboard shrinks
  rendering: boolean;             // a Render_Job is running
}

/** `editingIndex` when it names an existing row, else null (Req 10.3). */
export function openEditorIndex(sceneCount: number, editingIndex: number | null): number | null;

/** One RowControls per Scene, in position order. Total: never throws; sceneCount ≤ 0 gives []. */
export function listControls(input: ListControlsInput): RowControls[];

/**
 * Where focus goes after a commit removed the control that had it (Req 6.3, 6.4, 7.9).
 * Returns null when `focused` still exists in `after` (nothing to do).
 */
export function focusTarget(focused: RowControlId, after: RowControls): RowControlId | null;
```

### `src/core/overrides.ts` (one new export)

```ts
/**
 * Template choice rule (Req 3.5, 3.6). Returns `overrides` itself when `chosen` equals the
 * Scene's current template; otherwise `setManualTemplate(overrides, auto, rank, chosen)`.
 */
export function chooseTemplate(
  overrides: SceneOverrides,
  auto: Scene,
  rank: number,
  current: SceneTemplate,
  chosen: SceneTemplate,
): SceneOverrides;
```

No other `src/core/` module changes (Req 13.4).

### `src/components/icons.tsx` (two new icons)

```tsx
export const PencilIcon = () => (
  <svg {...base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />
  </svg>
);
export const ResetIcon = () => (   // counter-clockwise arrow: "back to automatic"
  <svg {...base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 5v5h5" /><path d="M5.6 15a7 7 0 1 0 1.4-7.3L4 10" />
  </svg>
);
```

Both use the shared `base` (20x20, `aria-hidden`, `focusable={false}`), so the buttons get their names from `aria-label`.

### UI components

| Component | Props | Behaviour |
|---|---|---|
| `StoryboardList` (changed) | unchanged: `storyboard`, `currentIndex`, `onSelect`, `editor?: SceneEditorBindings`, `onEditingChange?`, `onEditorReveal?`; new (amendment) `showTotal?: boolean`, default `true` | Renders the List_Summary (unchanged markup and test ids, compact CSS; with `showTotal={false}` the `SceneTotal` at its start is left out and only the Count_Line `ul` remains, Req 11.7, 11.10) and an `ol.sb-list__rows.sb-scroll[data-scroll-region]`. Holds `editingIndex`; when `openEditorIndex` returns null while `editingIndex` is set, it resets the state during render, so the editor does not reopen when scenes return (Req 10.3). Computes `listControls({ sceneCount, currentIndex, edited: scenes.map((s) => editor.isEdited(s.index)), editingIndex, rendering: editor.disabled })` and renders one `SceneRow` per Scene with key `scene.index`. Reports `onEditingChange(openIndex !== null)` as today (Req 7.12). Without `editor` it renders read-only `SceneRow`s. |
| `SceneTotal` (new, amendment) | `count: number` | `<span className="sb-list__total"><strong data-testid="storyboard-total">{count}</strong> {count === 1 ? 'scene' : 'scenes'}</span>`, the markup `StoryboardList` renders today, moved to its own file so `StoryboardList` and `App` share it (Req 11.1, 11.6, 11.7). |
| `SceneRow` (new) | `scene`, `controls: RowControls`, `onSelect()`, `handlers?: { onTemplateChange(t), onEditOpen(), onEditClose(), onSaveText(raw): string \| null, onReset(), onReveal?(el) }` | Renders the `li` described under "Markup". Tracks `lastFocused: RowControlId \| null` and restores focus with `focusTarget` (see "Focus management"). Without `handlers` it renders the read-only row (Req 13.1). |
| `TemplateChip` (new) | `template`, `sceneNumber`, `disabled?`, `onChange?(t)` | With `onChange`: `<select class="sb-chip" data-template aria-label="Template for scene N" data-row-control="chip">` with one `<option>` per `TEMPLATES` entry labelled from `TEMPLATE_LABELS`, `value={template}`; `onChange` passes `e.target.value` (Req 3.1 to 3.3, 3.8). Without `onChange`: `<span class="sb-chip sb-chip--static" data-template>` with the Template_Name and no chevron. |
| `SceneTextEditor` (new) | `sceneNumber`, `initialText`, `disabled`, `onSave(raw): string \| null`, `onClose()`, `onReveal?(el)` | Exists only while open; the draft starts as `initialText` on mount. On mount: focus the field, select its text, call `onReveal(field)` (Req 7.1, 7.10). Keys: Enter outside IME composition saves, Shift+Enter is swallowed, Escape cancels, IME composition (`isComposing` or `keyCode 229`) ignored (Req 7.6). Save: `onSave(draft)`; null → `onClose()`; a message → keep the draft, set `aria-invalid`, show `<p role="alert">` under the field, refocus the field, and `onReveal(message)` (Req 7.8, 7.10). Typing clears the message. The textarea grows to its `scrollHeight` (Req 7.4). Moves the existing `SceneEditor` text-editing code here unchanged apart from the open state. |
| `App` (changed) | unchanged | `onTemplateChange` calls `chooseTemplate(overrides, auto.scenes[i], ranks[i], storyboard.scenes[i].template, t)` and returns early, without `stopForEdit`, when the result is the same object. All other bindings, `onEditingChange={setEditing}`, and `onEditorReveal={revealInScrollRegion}` stay. Amendment: the Scenes_Header renders `<SceneTotal count={total} />` between the `h2#sb-scenes` and the hint "Click to preview", and `App` passes `showTotal={false}` to `StoryboardList` (see "Scenes_Header markup"). |
| `SceneEditor` (removed) | | Replaced by `TemplateChip`, the Row_Actions in `SceneRow`, and `SceneTextEditor`. |

### Markup

Editable row (`n` is `scene.index + 1`; `{' '}` text nodes give the accessible name its spaces and are not rendered inside the grid):

```tsx
<li className="sb-list__item" data-current={c.current || undefined} data-editing={c.editorOpen || undefined}
    data-edited={c.editedMarker || undefined} onFocus={trackFocus} onBlur={trackBlur} ref={liRef}>
  <button type="button" className="sb-list__row" data-row-control="select"
          aria-current={c.current ? 'true' : undefined} onClick={onSelect}>
    <span className="sb-list__index">{n}</span>{' '}
    <span className={c.editorOpen ? 'sb-list__text sb-visually-hidden' : 'sb-list__text'}>{scene.text}</span>
    {c.editedMarker && <>{' '}<span className="sb-list__edited">Edited</span></>}
  </button>
  <TemplateChip template={scene.template} sceneNumber={n} disabled={c.disabled} onChange={h.onTemplateChange} />
  {(c.editButton || c.resetButton) && (
    <div className="sb-row__actions">
      {c.editButton && (
        <button type="button" className="sb-row__action" data-row-control="edit" title="Edit text"
                aria-label={`Edit text of scene ${n}`} disabled={c.disabled} onClick={h.onEditOpen}>
          <PencilIcon />
        </button>
      )}
      {c.resetButton && (
        <button type="button" className="sb-row__action" data-row-control="reset" title="Reset to automatic"
                aria-label={`Reset scene ${n} to automatic`} disabled={c.disabled} onClick={h.onReset}>
          <ResetIcon />
        </button>
      )}
    </div>
  )}
  {c.editorOpen && (
    <div className="sb-editor" data-row-control="editor">
      <SceneTextEditor sceneNumber={n} initialText={scene.text} disabled={c.disabled}
                       onSave={h.onSaveText} onClose={h.onEditClose} onReveal={h.onReveal} />
    </div>
  )}
</li>
```

`SceneTextEditor` renders, inside `.sb-editor`: `<label class="sb-visually-hidden" for=…>Text of scene N</label>`, `<textarea class="sb-editor__field" rows={1} aria-invalid aria-describedby>`, the optional `<p class="sb-editor__error" role="alert">`, and `.sb-editor__edit-actions` with Save (`sb-button--primary`, name "Save text of scene N") and Cancel (`sb-button--ghost`, name "Cancel editing scene N") (Req 7.2, 7.3).

Resulting accessible names: Row_Select_Control "3 Then we launched the beta. Edited" (full text even when clamped, Req 1.9, 4.3); Template_Chip combobox "Template for scene 3" with value "Timeline" (Req 3.8). Document and Tab order inside a row is select, chip, edit, reset, then the editor (Req 6.1, 6.2).

Read-only row (`handlers` undefined):

```tsx
<li className="sb-list__item" data-current={…}>
  <button type="button" className="sb-list__row" aria-current={…} onClick={onSelect}>
    <span className="sb-list__index">{n}</span>{' '}
    <span className="sb-list__text">{scene.text}</span>{' '}
    <TemplateChip template={scene.template} sceneNumber={n} />   {/* static span */}
  </button>
</li>
```

### Scenes_Header markup (amendment)

`App` renders the header line of the Scenes_Panel; only the total and the hint text change (Req 11.7 to 11.9):

```tsx
<div className="sb-step sb-step--scenes">
  <h2 className="sb-step__title" id="sb-scenes" tabIndex={-1}>All scenes</h2>
  <SceneTotal count={total} />                       {/* span.sb-list__total > strong[data-testid=storyboard-total] */}
  <span className="sb-step__aside">Click to preview</span>
</div>
<StoryboardList storyboard={storyboard} currentIndex={state.index} onSelect={select} editor={editor}
                showTotal={false} onEditingChange={setEditing} onEditorReveal={revealInScrollRegion} />
```

The Scenes_Panel region keeps its name "All scenes" (`aria-labelledby="sb-scenes"`), the heading keeps `tabIndex={-1}` for the Replace_Confirmation focus rule, and the total is not inside the heading, so neither the heading's text nor the region name changes. `total` is the `storyboard.scenes.length` value `App` already computes for the Preview step aside. The total is a plain `span`, not `.sb-step__aside`, so the `@media (max-width: 520px)` rule that hides step hints on phones hides only the hint.

### Focus management

`SceneRow` keeps `lastFocused` in a ref:

1. `onFocus` (bubbling `focusin`) sets `lastFocused` from `e.target.closest('[data-row-control]')`.
2. `onBlur` with a `relatedTarget` outside the `li` clears it. With `relatedTarget === null` (focus to nothing, or the element is being removed) it schedules a clear with `setTimeout(0)`; a removal inside a React commit is handled by step 3 before that timer runs. This stops a later playback tick from pulling focus back after the user clicked empty space.
3. A `useLayoutEffect` without dependencies runs after every commit of the row: if `lastFocused` is set, its element is no longer in the `li`, and `document.activeElement` is `null` or `document.body`, it calls `focusTarget(lastFocused, controls)`. For `'select'`, `'chip'`, or `'edit'` it focuses `[data-row-control=…]` with `{ preventScroll: true }` and sets `lastFocused` to it. For `'editor'` it does nothing: `SceneTextEditor`'s mount effect focuses and selects the field. For `null` it does nothing.

| Situation | Focused before | Controls after | Target |
|---|---|---|---|
| Playback or Player buttons move the Current_Scene away (Req 6.3) | `edit` or `reset` | not current | `select` |
| Reset (Req 6.4) | `reset` | current, not edited | `edit` |
| Save or Cancel on the current row (Req 7.9) | `editor` | current, editor closed | `edit` |
| Save or Cancel on another row (Req 7.9) | `editor` | not current, editor closed | `select` |
| Edit opens the editor | `edit` | editor open | `editor` (field focused by `SceneTextEditor`) |
| Template change, selecting a row | `chip`, `select` | always present | null |

Focus moved by the user (Tab, click) scrolls the control into view through the browser's own focus scrolling and the Scroll_Region's `scroll-padding-block` (Req 6.6, `scenebeat-app-layout` 10.1). The editor's field and validation message use `onReveal` as today (Req 7.10).

## Data Models

### `listControls` rule

For each row `i` in `0 … sceneCount − 1`, with `open = openEditorIndex(sceneCount, editingIndex)`:

| Field | Value |
|---|---|
| `current` | `i === currentIndex` |
| `editedMarker` | `edited[i] === true` |
| `editorOpen` | `i === open` |
| `editButton` | `current && !editorOpen` |
| `resetButton` | `current && editedMarker && !editorOpen` |
| `disabled` | `rendering` |

`openEditorIndex(n, e)` is `e` when `e` is an integer with `0 ≤ e < n`, else `null`. During a Render_Job the Row_Actions stay visible but disabled, and an open Inline_Editor stays open with its field and buttons disabled (Req 9.1, 9.2); the Row_Select_Control stays enabled (Req 2.4).

### `focusTarget` rule

```
present(c, after) = c ∈ {select, chip}
                    or (c = edit   and after.editButton)
                    or (c = reset  and after.resetButton)
                    or (c = editor and after.editorOpen)
if present(focused, after)                  → null
if focused = edit and after.editorOpen      → editor
if after.editButton                         → edit
                                            → select
```

### `chooseTemplate` rule

```
chosen = current → overrides                       (same object; Req 3.6)
otherwise        → setManualTemplate(overrides, auto, rank, chosen)   (Req 3.5, kept even when equal to the automatic template)
```

### Unchanged data

The Scene_Override map, `SavedWork`, the storyboard JSON (version `"1.1"`), subtitle cues, and video frames are untouched (Req 13.5). `StoryboardList`'s `editingIndex` and `SceneRow`'s `lastFocused` are in-memory UI state, as `editingIndex` is today.

## Styling

All changes are in `src/styles/app.css`. Colours come from the existing variables (`--sb-c-*`, `--sb-accent*`, `--sb-surface*`, `--sb-muted`, `--sb-ink`) and the badge tints already used by `.sb-badge--*`; `sceneTheme.ts` is not touched.

```css
/* List_Summary: one short line (Req 11.1 to 11.3). Amendment: in the app it holds only the Count_Line. */
.sb-list__summary { gap: 4px 10px; margin-bottom: 8px; font-size: 0.75rem; line-height: 1.25; }
.sb-list__count { gap: 4px; }
.sb-list__summary .sb-dot { width: 6px; height: 6px; }

/* Scenes_Header (amendment, Req 11.7 to 11.9): heading, total, hint; wraps instead of squeezing. */
.sb-step--scenes { flex-wrap: wrap; row-gap: 4px; }
.sb-step--scenes .sb-list__total { color: var(--sb-muted); font-size: 0.875rem; white-space: nowrap; }

/* The Scroll_Region is the size container for the row layout. */
.sb-list__rows { container: sb-scenes / inline-size; gap: 2px; }

/* Scene_Row (li). */
.sb-list__item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'select chip' 'actions actions' 'editor editor';
  align-items: center;
  column-gap: 4px;
  padding: 4px 4px 4px 0;                               /* 44 + 8 = 52 px for a one-line row (Req 1.6) */
  border: 1px solid transparent;
  border-radius: var(--sb-radius-sm);
  transition: background-color 160ms var(--sb-ease), border-color 160ms var(--sb-ease);
}
.sb-list__item[data-current] { background: var(--sb-accent-soft); border-color: var(--sb-accent); }   /* Req 2.2 */
.sb-list__item[data-editing] { background: var(--sb-surface-2); border-style: dashed; border-color: var(--sb-muted); }
.sb-list__item[data-editing][data-current] { border-color: var(--sb-accent); }                         /* Req 8.4 */
@media (hover: hover) and (pointer: fine) {
  .sb-list__item:not([data-current]):not([data-editing]):hover { background: var(--sb-surface-2); }  /* Req 12.3 */
}
/* Row_Actions on the first line (Req 5.5, 5.6, 5.11, 5.12; amended thresholds, see the width table below). */
@media (pointer: fine), (pointer: none) {               /* Template_Chip text at 0.75rem */
  @container sb-scenes (min-width: 24rem) {
    .sb-list__item:not([data-edited]) { grid-template-columns: minmax(0, 1fr) auto auto;
                                        grid-template-areas: 'select chip actions' 'editor editor editor'; }
  }
  @container sb-scenes (min-width: 26.5rem) {
    .sb-list__item { grid-template-columns: minmax(0, 1fr) auto auto;
                     grid-template-areas: 'select chip actions' 'editor editor editor'; }
  }
}
@media (pointer: coarse) {                               /* Template_Chip text at 16px (Req 3.13) */
  @container sb-scenes (min-width: 25rem) { .sb-list__item:not([data-edited]) { /* same two declarations */ } }
  @container sb-scenes (min-width: 28rem) { .sb-list__item { /* same two declarations */ } }
}

/* Row_Select_Control. */
.sb-list__row {
  grid-area: select;
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) auto;      /* number · text · Edited_Marker (Req 1.7, 4.4) */
  align-items: center;
  column-gap: 8px;
  min-height: 44px;
  padding: 0 4px 0 0;
  border: 0;
  background: transparent;
  text-align: left;
  transition: background-color 160ms var(--sb-ease);
}
.sb-list__index { color: var(--sb-muted); }              /* was --sb-faint (3.2:1); --sb-muted is 6.8:1 (Req 12.6) */
.sb-list__item[data-current] .sb-list__index { color: var(--sb-accent); font-weight: 700; }
.sb-list__text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  max-height: calc(2 * 1.4em);                          /* fallback where line-clamp is unsupported */
  overflow: hidden;
  overflow-wrap: anywhere;                              /* long words and URLs (Req 1.8); CJK breaks per character by default */
  line-height: 1.4;
  font-size: 0.9375rem;
}
.sb-list__edited {
  padding: 2px 8px; border: 1px solid rgba(255, 138, 61, 0.45); border-radius: 999px;
  background: var(--sb-accent-soft); color: var(--sb-accent);
  font-size: 0.75rem; font-weight: 600; white-space: nowrap;   /* keeps its width (Req 4.4) */
}

/* Template_Chip: a native select drawn as a 28 px pill inside a 44 px box (Req 3.1, 3.2, 3.11). */
.sb-chip {
  grid-area: chip;
  box-sizing: border-box;
  min-width: 44px;
  min-height: 44px;
  padding: 0 22px 0 10px;
  border: 8px solid transparent;
  border-width: 8px 2px;
  border-radius: 999px;
  background-clip: padding-box;
  background-image:
    linear-gradient(45deg, transparent 50%, currentColor 50%),
    linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position: right 12px center, right 8px center;
  background-size: 4px 4px;
  background-repeat: no-repeat;
  font: inherit; font-size: 0.75rem; font-weight: 600; white-space: nowrap;
  cursor: pointer;
  appearance: none;
  transition: background-color 160ms var(--sb-ease), opacity 160ms var(--sb-ease);
}
.sb-chip[data-template='big-number']        { color: var(--sb-c-big-number);        background-color: rgba(255, 181, 71, 0.14); }
.sb-chip[data-template='keyword-highlight'] { color: var(--sb-c-keyword-highlight); background-color: rgba(79, 209, 181, 0.14); }
.sb-chip[data-template='quote']             { color: var(--sb-c-quote);             background-color: rgba(255, 122, 144, 0.14); }
.sb-chip[data-template='timeline']          { color: var(--sb-c-timeline);          background-color: rgba(108, 180, 255, 0.14); }
.sb-chip option { background: var(--sb-surface); color: var(--sb-ink); }
.sb-chip:focus-visible { outline-offset: -6px; }        /* ring hugs the pill; uses the global :focus-visible outline (Req 3.14) */
.sb-chip:disabled { opacity: 0.45; cursor: not-allowed; }  /* dimmed, label kept (Req 9.2) */
.sb-chip--static { min-height: 0; padding: 3px 10px; border: 0; background-image: none; cursor: inherit; }

/* Row_Actions: 44 px icon buttons (Req 5.7). */
.sb-row__actions { grid-area: actions; display: flex; justify-content: flex-end; gap: 4px; }
.sb-row__action {
  display: grid; place-items: center; width: 44px; height: 44px;
  border: 0; border-radius: 50%; background: transparent; color: var(--sb-muted);
  transition: background-color 160ms var(--sb-ease), opacity 160ms var(--sb-ease);
}
@media (hover: hover) and (pointer: fine) { .sb-row__action:hover:not(:disabled) { background: var(--sb-line); color: var(--sb-ink); } }
.sb-row__action:disabled { opacity: 0.35; cursor: not-allowed; }

/* Inline_Editor: the second grid line of the row, aligned with the text column. */
.sb-list__item > .sb-editor { grid-area: editor; display: grid; gap: 8px; padding: 4px 4px 8px calc(2rem + 8px); }

@media (prefers-reduced-motion: reduce) {
  .sb-list__item, .sb-list__row, .sb-chip, .sb-row__action { transition: none; }    /* Req 12.4 */
}
@media (pointer: coarse) {
  .sb-chip { font-size: 16px; }                         /* no iOS zoom on focus (Req 3.13) */
}
```

Removed rules: `.sb-list__rows--editable`, `.sb-list__item--current`, `.sb-list__item--editing`, `.sb-list__item .sb-list__row--current`, `.sb-list__item--editing .sb-list__text`, `.sb-list__editor`, `.sb-editor__controls`, `.sb-editor__template`, `.sb-editor__template-label`, `.sb-editor__select*`, `.sb-editor__chip*`, `.sb-editor__edit-button`, `.sb-editor__reset`, `.sb-list__row--current`, the `white-space: nowrap` and `text-overflow` on `.sb-list__text`, and the `@media (max-width: 520px)` rules for `.sb-list__row`, `.sb-list__row .sb-badge`, `.sb-list__text`, `.sb-list__editor`, `.sb-editor__controls > .sb-button`, `.sb-editor__template`, `.sb-editor__select`. Selector lists that name removed classes (`.sb-editor__chip` in the `user-select: none` rule, `.sb-list__select` and `.sb-editor__select` in the reduced-motion and coarse-pointer rules) are updated to `.sb-chip` and `.sb-list__edited`. `.sb-editor__field`, `.sb-editor__error`, `.sb-editor__edit-actions`, `.sb-editor__save`, `.sb-editor__cancel`, and the `.sb-list__text` `user-select: text` rule stay.

Transitions on row elements animate only `background-color`, `border-color`, and `opacity`, all at 160 ms, and none of them change row height or position (Req 12.5). Row_Actions and the Inline_Editor mount and unmount without animation in every case, so reduced motion needs only the `transition: none` override above.

**Widths behind the container query thresholds** (amended after the manual Chrome check). A container query measures the content box of `.sb-list__rows`, the Scene_List_Width, which is the element's border-box width minus its 4 px inline padding on each side. The Chrome measurements of the border box (442 px in the Compact_Layout at a 500 px window, 474 px in the Medium_Layout at 1080 px) therefore give Scene_List_Widths of 434 and 466 px. Grid arithmetic from the panel rules gives 438 px for the Medium_Layout at 1024 px and about 336 px for the Wide_Layout side column at 1440 px ((1440 − 48 − 40) / 3.5 − 2 − 40 − 8).

Widths of the parts of a first line that also holds the Row_Actions, from the rules in `src/styles/app.css` (default 16 px root font). A native `<select>` is as wide as its widest option, so every Template_Chip has the width of "Big number":

| Part | CSS source | Unedited current row | Edited current row |
|---|---|---|---|
| Row border and padding | `.sb-list__item`: 1 px border each side, `padding-right: 4px` | 6 px | 6 px |
| Number column and gap | `.sb-list__row`: `grid-template-columns: 2rem …`, `column-gap: 8px` | 32 + 8 = 40 px | 40 px |
| Gap before the marker column | the third `auto` track always exists, so its 8 px gap counts even when it is empty | 8 px | 8 px |
| Edited_Marker | `.sb-list__edited`: "Edited" at 0.75rem / 600 (≈ 38 px) + 2 × 8 px padding + 2 × 1 px border | 0 | ≈ 56 px |
| Row_Select_Control right padding | `.sb-list__row`: `padding-right: 4px` | 4 px | 4 px |
| Gap, chip | `.sb-list__item` `column-gap: 4px`; `.sb-chip`: 2 + 2 px side borders, 10 + 22 px padding, "Big number" at 0.75rem / 600 (≈ 66 px), measured ≈ 104 px | 4 + 104 = 108 px | 108 px |
| Gap, Row_Actions | `column-gap: 4px`; `.sb-row__action` 44 px each, `.sb-row__actions` `gap: 4px`; Reset only on edited rows | 4 + 44 = 48 px | 4 + 92 = 96 px |
| **Fixed parts** | | **214 px** | **≈ 318 px** |
| Text column minimum (Req 5.5) | | 160 px | 104 px |
| **Needed Scene_List_Width** | | **374 px = 23.4rem** | **≈ 422 px = 26.4rem** |
| **Threshold (fine pointer)** | | **24rem = 384 px** (10 px slack) | **26.5rem = 424 px** (2 px slack) |

With a coarse pointer the chip text is 16 px (Req 3.13), so the chip is about 16/12 × 66 + 36 ≈ 124 px, 20 px wider: the needs become 394 px and ≈ 442 px, and the thresholds **25rem = 400 px** and **28rem = 448 px** (Req 5.12).

Reasoning:

- The old table counted two Row_Actions on unedited rows, but an unedited row has no Reset_Button (Req 5.3), so its need was 48 px too high. With the Edited_Marker included, an edited row needs 480 px for a 160 px text column, more than any measured layout, which is why the edited minimum is 104 px (Req 5.5). On the Current_Scene's row the full text is in the Player and in the row's accessible name, so two clamped lines of about 104 px identify the scene.
- At the 2 px slack of the edited fine-pointer threshold, a chip or marker that renders a few pixels wider only narrows the text column to about 100 px; nothing overflows because the text column is `minmax(0, 1fr)`. The 26.5rem threshold is 10 px below the smallest measured Scene_List_Width (434 px), so Req 5.11 holds with margin.
- Result per measured layout (fine pointer): Compact_Layout at 500 px (434 px) and Medium_Layout at 1024 px (438 px) and 1080 px (466 px): actions on the first line on every row, row height 54 px. Wide_Layout side column at 1440 px (≈ 336 px): below both thresholds, so the current row still uses the second line there. Fitting it would need a text column of about 120 px on unedited rows and is impossible on edited rows (318 px of fixed parts). The manual checklist re-measures this width; changing the Wide_Layout column widths is outside this spec.
- The thresholds are in `rem`, so they grow with the browser text size. Most parts (44 px targets, 160 px text) do not, so at large text sizes the actions wrap earlier than strictly needed, which is the safe direction.
- The fine and coarse pairs sit in `@media (pointer: fine), (pointer: none)` and `@media (pointer: coarse)` blocks, each holding two `@container sb-scenes` rules; container queries nested in media queries are supported wherever container queries are.

**Count_Line width** (amended). At 0.75rem the Count_Line "● Big number 3 ● Keywords 4 ● Quote 2 ● Timeline 3" is about 306 px wide with system fonts (entries ≈ 72, 62, 44, 58 px, each with a 6 px dot and 4 px gap, and three 10 px gaps). With the total moved into the Scenes_Header it fits the 320 px of Req 11.2 and the Wide_Layout side column at 1440 px (about 344 px of Panel content); at 1280 px (about 298 px) it may still wrap, which Req 11.2 allows. The Scenes_Header "All scenes" (1.0625rem, ≈ 88 px), "12 scenes" (0.875rem, ≈ 62 px), and "Click to preview" (0.875rem, ≈ 105 px) with two 12 px gaps is about 280 px, so it also fits 320 px (Req 11.9); `flex-wrap: wrap` on `.sb-step--scenes` moves the hint to a second line instead of squeezing it when it does not.

## App wiring

1. `App.onTemplateChange(i, t)`: return when `auto.scenes[i]` or `storyboard.scenes[i]` is missing or `locked`; `next = chooseTemplate(overrides, auto.scenes[i], ranks[i], storyboard.scenes[i].template, t)`; return when `next === overrides`; else `setOverrides(next)` and `stopForEdit()` (pause and retime, keeping the Current_Scene and position, Req 3.7).
2. `isEdited`, `onSaveText`, `onReset`, `onEditStart` (stops playback, Req 7.13), `disabled: locked`, `onEditingChange={setEditing}` (Editing_Session for the Update_Prompt, Req 7.12), and `onEditorReveal={revealInScrollRegion}` are unchanged.
3. Selecting a row still calls `select`, which dispatches `scene-selected` and keeps the Active_Panel (Req 2.5). Nothing scrolls the list when `state.index` changes (Req 2.6).
4. The "All scenes" heading stays. Amendment: the Scenes_Header shows `SceneTotal` after the heading and the hint "Click to preview" (shortened from "Click a scene to jump to it"), and `StoryboardList` gets `showTotal={false}` (Req 11.7 to 11.9).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Numbering continues the global sequence: `scenebeat-app-layout` ends at P72, so this spec uses P73 to P75. The prework found many visibility criteria (1.5, 2.3, 4.2, 4.6, 5.1 to 5.4, 5.10, 7.2, 7.11, 8.1, 8.2, 9.1, 10.3) that are all consequences of the one `listControls` table, so they are folded into one property instead of one per criterion. The focus criteria 6.3, 6.4, and 7.9 share one rule and one property. Layout, contrast, and native picker behaviour are not properties; they are covered by CSS text tests and the manual checklist.

### Property 73: Row control visibility

*For any* scene count (0 to 40), Current_Scene position (including positions outside the list), array of edited flags (of any length), open-editor index (null, in range, or out of range), and Render_Job flag, `listControls` returns exactly `sceneCount` entries (0 for a non-positive count) and for every row `i`: `current` is true exactly when `i` equals the Current_Scene position; `editedMarker` equals `edited[i] === true`; `editorOpen` is true for at most one row, and for exactly the row `editingIndex` when it is an integer in `[0, sceneCount)`, and for no row otherwise; `editButton` is true exactly when `current` and not `editorOpen`; `resetButton` is true exactly when `current`, `editedMarker`, and not `editorOpen`; `disabled` equals the Render_Job flag. Consequently no row other than the Current_Scene's shows any Row_Action.

**Validates: Requirements 1.5, 2.3, 4.2, 4.6, 5.1, 5.2, 5.3, 5.4, 5.10, 7.2, 7.11, 8.1, 8.2, 9.1, 10.3**

File: `tests/properties/p73-row-controls.property.test.ts`

### Property 74: Choosing the shown template is a no-op

*For any* transcript with Scene_Overrides (`storyboardWithOverrides`), any Scene position in it, and any Scene_Template `t`, with `current` the template of that Scene in `applyOverrides(autos, overrides)`: when `t === current`, `chooseTemplate(overrides, auto, rank, current, t)` returns the same `overrides` object (`toBe`); otherwise it deep-equals `setManualTemplate(overrides, auto, rank, t)`, and applying the result gives that Scene the template `t` with `templateSource: 'manual'`, including when `t` equals the Template_Assigner result for its Effective_Text.

**Validates: Requirements 3.5, 3.6**

File: `tests/properties/p74-template-choice.property.test.ts`

### Property 75: Focus target after a control disappears

*For any* focused control id (`select`, `chip`, `edit`, `reset`, `editor`) and any RowControls value reachable through `listControls` (one row picked from a P73 input), `focusTarget(focused, after)` returns null exactly when the focused control is still present in `after` (`select` and `chip` always; `edit` when `editButton`; `reset` when `resetButton`; `editor` when `editorOpen`); otherwise it returns a control that is present in `after`, namely `editor` when the focused control was `edit` and `after.editorOpen`, else `edit` when `after.editButton`, else `select`.

**Validates: Requirements 6.3, 6.4, 7.9**

File: `tests/properties/p75-focus-target.property.test.ts`

## Error Handling

| Situation | Behaviour | Requirement |
|---|---|---|
| Storyboard shrinks or empties while an editor is open | `openEditorIndex` returns null, `StoryboardList` resets `editingIndex` during render, reports `onEditingChange(false)`, and the editor does not reopen when scenes return | 10.3, 7.12 |
| The focused Row_Action is removed while the user had clicked outside the list | The blur with `relatedTarget === null` clears `lastFocused` after a 0 ms timer, so a later playback tick does not pull focus back into the list | 6.3 |
| The focused control is removed and focus is already elsewhere (not `body`) | No focus move; `activeElement` is respected | 6.3, 6.4, 7.9 |
| Template choice equal to the shown template (assistive technology or a programmatic `change`) | `chooseTemplate` returns the same object; `App` does not set state or stop playback | 3.6 |
| Template change, save, or reset while a Render_Job runs | Controls are disabled; the `App` bindings also return early when `locked`, as today | 9.1 |
| `onSaveText` returns an error message | The editor stays open with the draft, `aria-invalid="true"`, and the `role="alert"` message; an empty string falls back to `EMPTY_TEXT_MESSAGE`, as `SceneEditor` did | 7.8 |
| IME composition in progress | Enter and Escape are ignored (`isComposing` or `keyCode === 229`) | 7.6 |
| Container queries unsupported | The default grid areas apply: Row_Actions always on the second line, which keeps the text column minimum | 5.6 |
| Pointer type unknown (`pointer: none`, for example some TV or kiosk browsers) | The fine-pointer thresholds apply, matching the 0.75rem chip text those browsers get | 5.5, 5.12 |
| `line-clamp` unsupported | `max-height: calc(2 * 1.4em)` with `overflow: hidden` cuts the text after two lines without an ellipsis | 1.4 |
| `appearance: none` ignored on an old browser | The select keeps its native look with the template colour; it stays operable and named | 3.12 |

## Testing Strategy

PBT applies to the pure helpers (`listControls`, `openEditorIndex`, `focusTarget`, `chooseTemplate`). It does not apply to CSS layout, native `<select>` behaviour, focus scrolling, or contrast; those use component tests with React Testing Library, CSS text assertions, and the manual Chrome checklist.

### What jsdom cannot verify, and how it is covered

jsdom computes no layout (every size is 0), does not apply `app.css`, does not evaluate container queries or `line-clamp`, has no native picker for `<select>` (no Alt+Down, no Escape dismissal, no touch picker), differs from browsers in whether `blur` fires when a focused element is removed (the restore effect does not depend on it; it checks that `activeElement` fell back to `body`), and does not scroll on focus. So:

- **Visibility, template choice, and focus target rules** live in pure functions (P73 to P75), tested directly.
- **Wiring** (which control exists, names, values, focus after a commit, disabled state) is tested with React Testing Library on `StoryboardList`, `TemplateChip`, and `SceneTextEditor`, using a small stateful harness that feeds `onSelect` back into `currentIndex`.
- **CSS rules** that carry requirements are asserted from the text of `src/styles/app.css` (two-line clamp, wrapping, 44 px sizes, 16 px coarse font, transitions, reduced motion, container query).
- **Real layout, the native picker, contrast, and touch** are checked by hand.

### Property tests

- fast-check, `{ numRuns: 100 }`, one property per file: `tests/properties/p73-row-controls.property.test.ts`, `p74-template-choice.property.test.ts`, `p75-focus-target.property.test.ts`.
- Each file starts with `// Feature: scenebeat-scene-list, Property N: <title>.`, the property text, and `// **Validates: Requirements X.Y**`.
- New generators in `tests/properties/arbitraries.ts`: `listControlsInputArb` (scene count 0 to 40; Current_Scene position −2 to count + 2; edited flags of length count − 2 to count + 2; editing index null, in range, or out of range; rendering flag), `rowControlIdArb` (the five ids), and `reachableRowControlsArb` (a `listControlsInputArb` with count ≥ 1 mapped through `listControls` and one row picked). P74 reuses `storyboardWithOverrides`, `liveKeyPairs`, and `sceneTemplate`.

### Unit and component tests

| File | Covers |
|---|---|
| `tests/rowControls.test.ts` (new) | `listControls` examples: current edited row shows edit and reset; current unedited row shows edit only; editor open on the current row hides both; editor open on another row keeps the current row's actions; rendering disables but keeps visibility; empty list. `openEditorIndex` with −1, n, 1.5, null. `focusTarget` for each row of the "Focus management" table (5.1 to 5.4, 6.3, 6.4, 7.9, 9.1, 10.3) |
| `tests/overrides.test.ts` (extended) | `chooseTemplate`: same template returns the identical object; a different template records `manualTemplate`; choosing the automatic template on an unedited scene records it (3.5, 3.6) |
| `tests/TemplateChip.test.tsx` (new) | A `SELECT` element with role `combobox`, name "Template for scene 3", the four options by Template_Name in `TEMPLATES` order and no "(auto)" text, value equals the template, `data-template` set, `change` calls `onChange` with the value, disabled state; the static variant is a `span` with the label and no combobox (3.1, 3.3, 3.8, 3.12, 13.1) |
| `tests/SceneTextEditor.test.tsx` (new, replaces `tests/SceneEditor.test.tsx`) | Ports the existing editor tests unchanged in substance: prefilled and focused field with its text selected; Save button, Enter save, Escape cancel, Cancel button, Shift+Enter neither saves nor inserts a line break, Enter during IME composition ignored; rejected save keeps the draft with `aria-invalid` and `role="alert"`, typing clears it; disabled field and buttons; `onReveal` with the field on mount and with the alert on error; names "Text of scene N", "Save text of scene N", "Cancel editing scene N" (7.1 to 7.4, 7.6, 7.8, 7.10) |
| `tests/StoryboardList.test.tsx` (updated and extended) | See "Existing tests to update". New cases: one row per scene with number, text, and a chip (combobox) as siblings of the row button, and no button or select inside the row button (1.1 to 1.3, 12.7); accessible name of a row includes the full long text and "Edited" for an edited scene (1.9, 4.3); no "Auto" text anywhere (4.2); Row_Actions only in the current row, with `title` and an `svg` (5.1 to 5.4, 5.7, 5.8); focusable elements of the current row in the order select, chip, edit, reset (6.1); with the harness, clicking row 3 keeps focus on its button and the next focusable elements are chip 3 and "Edit text of scene 3" (6.2); with focus on "Edit text of scene 1", rerendering with `currentIndex` 2 moves focus to row 1's button and leaves the list's `scrollTop` unchanged (6.3, 2.6); Reset moves focus to the same row's edit button (6.4); ArrowDown on a row button does not move focus (6.5); double-click on the text opens no editor (7.14); Save and Cancel return focus to the edit button on the current row and to the row button on another row (7.9); while an editor is open, rerendering with another `currentIndex` keeps the draft and the alert and shows the new current row's actions (8.1, 8.2), and clicking that row's edit button closes the first editor without saving (8.3); `data-editing` on the editing row (8.4); bindings disabled: every chip, action, and editor control disabled, the marker still shown, row buttons enabled; re-enabled on the next render (2.4, 9.1 to 9.3); an open editor is closed and `onEditingChange(false)` reported when the storyboard becomes empty, and it does not reopen when scenes return (10.3); `section` named "Storyboard" containing an `ol` (12.8) |
| `tests/sceneListCss.test.ts` (new) | From `app.css` text: `.sb-list__text` has `-webkit-line-clamp: 2`, `overflow: hidden`, `overflow-wrap: anywhere`, and no `white-space: nowrap`; `.sb-chip` has `min-height: 44px` and `appearance: none`; `.sb-row__action` is 44 px wide and tall; a `@media (pointer: coarse)` rule sets `.sb-chip` to `font-size: 16px`; every `transition` on `.sb-list__item`, `.sb-list__row`, `.sb-chip`, `.sb-row__action` names only `background-color`, `border-color`, or `opacity` with durations ≤ 160 ms; a `@media (prefers-reduced-motion: reduce)` rule sets `transition: none` on those four; an `@container sb-scenes` rule places `actions` on the first line; `.sb-list__rows` declares `container: sb-scenes / inline-size`; hover rules on `.sb-list__item` set only `background` (1.4, 1.8, 3.11, 3.13, 5.5, 5.7, 12.3 to 12.5, 13.8) |
| `tests/cssRules.ts` (new helper, no tests) | `parseCss`, `rulesStyling`, `values`, `has` moved out of `tests/layoutCss.test.ts` so both CSS test files share one parser; `layoutCss.test.ts` imports them and its assertions are unchanged |
| `tests/App.test.tsx` (updated and extended) | See "Existing tests to update". New: a template change on scene 3 while scene 1 is current keeps the position "1 / 3" and the Edited marker appears on row 3 in the same render (3.7, 4.5) |
| `tests/StoryboardList.test.tsx` (amendment) | With `showTotal={false}`: no `storyboard-total` element, every `storyboard-count-<template>` entry with its `.sb-list__num` still present; without the prop the existing total cases pass unchanged (11.6, 11.10, 13.10) |
| `tests/App.test.tsx` (amendment) | After loading a transcript, exactly one `storyboard-total` element exists, inside the element that contains the heading `#sb-scenes` (the Scenes_Header) and not inside `.sb-list__summary`; it reads the scene count and the word "scenes"; the hint "Click to preview" is shown; `getByRole('region', { name: 'All scenes' })` still finds the Scenes_Panel (11.7, 11.8, 13.10) |
| `tests/sceneListCss.test.ts` (amendment) | The `@container sb-scenes` rules that put `actions` on the first line: inside a fine-pointer media block, the `:not([data-edited])` rule has a `min-width` of at most 24rem and the all-rows rule at most 26.5rem; inside `@media (pointer: coarse)`, at most 25rem and 28rem; no such rule outside a pointer media block uses a larger threshold. `.sb-step--scenes` has `flex-wrap: wrap` (5.5, 5.6, 5.11, 5.12, 11.9, 13.9) |

### Existing tests to update

Only expectations that this spec replaces change (Req 13.6):

| File | Change |
|---|---|
| `tests/SceneEditor.test.tsx` | Deleted with `SceneEditor.tsx`. Its text-editing cases move to `tests/SceneTextEditor.test.tsx` and its template case to `tests/TemplateChip.test.tsx`. The cases "shows the Auto chip and disables Reset when not edited" and "shows the Edited chip and enables Reset when edited" are replaced by the marker and Row_Actions cases in `tests/StoryboardList.test.tsx` (superseded edit-export 1.2, 3.1, 3.2). |
| `tests/StoryboardList.test.tsx` | Read-only cases unchanged. Editable cases use a `ListHarness` that holds `currentIndex` and passes `onSelect={setCurrent}`. "hosts a SceneEditor in every row": every row still has its combobox with the right value and its text; "Edit text of scene N" only in the current row; "Edited" only in row 3; no "Auto". "keeps only one text editor open at a time": select row 3 before clicking "Edit text of scene 3". "passes the scene index…": select row 4 before editing it and row 3 before Reset; the assertion that Reset of scene 1 is disabled becomes "absent". "disables every editor control…": unchanged apart from only the current row having actions. `onEditingChange` cases: select row 2 (and 1, 3) before clicking their edit buttons; the expected call sequences are unchanged. |
| `tests/App.test.tsx` | `rowChip` (reads `.sb-editor__chip`) becomes `rowEdited(container, n)`, true when row `n` has `.sb-list__edited`; `'Edited'` → `true`, `'Auto'` → `false`. `saveSceneText(n, …)` first clicks row `n`'s `.sb-list__row`. "opening the text editor pauses playback…" clicks "Edit text of scene 2" (the scene at position 2 / 3) instead of scene 3. "Reset to automatic…": the final `disabled` check on "Reset scene 3 to automatic" becomes `queryByRole(...) === null`. The render-lock test checks "Edit text of scene 2" (current at 2 / 3) instead of scene 1. |
| `tests/App.persistence.test.tsx` | `rowChip` becomes `rowEdited` as above; `'Edited'` → `true`, `'Auto'` → `false`. |
| `tests/App.layout.test.tsx`, `tests/App.update.test.tsx` | No change expected: they open the editor of scene 1, which is the Current_Scene at start, use `.sb-editor__field` (kept), and focus "Template for scene 2" (kept). |
| `tests/layoutCss.test.ts` | Imports the parser from `tests/cssRules.ts`; assertions unchanged. |

### Manual Chrome checklist

Run `pnpm dev` (or `pnpm build && pnpm preview`), load the sample, and use DevTools device toolbar.

1. Widths: Scenes_Panel at 280 px (compact 320x640), the Compact_Layout at a 500 px window (Scene_List_Width 434 px), the Medium_Layout at 1024x768 (438 px) and 1080x802 (466 px), the Wide_Layout side column at 1440x900 (about 336 px), and 600 px or more (wide 1920x1080). Measure the Scene_List_Width as the `.sb-list__rows` content box (`clientWidth` minus 8). Per width: no horizontal scroll in the list; a one-line row measures ≤ 56 px in the Elements panel; the current row's Row_Actions sit on the first line, for an unedited and for an edited current row, at 434, 438, and 466 px (Req 5.11), and only where the text column stays at or above 160 px (unedited) or 104 px (edited), otherwise on a right-aligned second line; the Edited_Marker never truncates. Repeat 434 px with touch emulation (coarse pointer): actions on the first line for an unedited current row (25rem = 400 px), on the second line for an edited one (28rem = 448 px).
2. Text: paste a transcript with a 300-character Chinese sentence, a 60-character URL, and a long English sentence; each row shows at most two lines ending in "…", including the current row; the Player shows the full text; text can be selected by drag and double-click selects a word without opening the editor.
3. Chip: click opens the picker with four names and the current one checked; Tab to a chip, open with Space, Enter, and Alt+Down; arrows move; Enter chooses; Escape and clicking outside close without a change; choosing the shown template leaves the row unedited; a change on a non-current row keeps the Player position. With touch emulation and on a real phone: tapping the chip's edge (outside the pill but inside 44 px) opens the native picker, and iOS Safari does not zoom.
4. Keyboard: Tab order in the current row is row, chip, edit, reset; play the storyboard with focus on "Edit text" and confirm focus lands on that row's button when the scene advances and the list does not scroll; Reset moves focus to "Edit text"; Save and Cancel return focus to "Edit text"; focus outlines are not clipped by the Scroll_Region.
5. Editor: Enter saves, Shift+Enter does nothing, Escape cancels, Chinese IME candidate selection with Enter does not save; empty text shows "Scene text can't be empty." under the field; the editing row's dashed highlight differs from the current row's; switching the Current_Scene with Next keeps the editor and its draft.
6. Render: start a video export; chips are dimmed with their names visible, actions and editor controls are disabled, rows still select; after Cancel everything is enabled again.
7. Summary: the Scenes_Header shows "All scenes", the total, and "Click to preview" on one line at a 320 px Panel content width; the Count_Line is one line no taller than 28 px at 320 px and in the Wide_Layout side column at 1440x900; at 200% browser text size both wrap without truncation.
8. Contrast (DevTools colour picker): number, chip text, and "Edited" ≥ 4.5:1 against their backgrounds; action icons and the current-row border ≥ 3:1.
9. Reduced motion (DevTools Rendering → `prefers-reduced-motion: reduce`): selecting rows, opening the editor, and showing actions change instantly.
10. Screen reader (VoiceOver): a row reads as "3 Then we launched the beta. Edited, button, current"; the chip reads "Template for scene 3, Timeline, pop-up button" (or "combo box").

## Repository and Documentation Changes

| Path | Change |
|---|---|
| `src/core/rowControls.ts` | New: `RowControlId`, `RowControls`, `ListControlsInput`, `openEditorIndex`, `listControls`, `focusTarget` |
| `src/core/overrides.ts` | New export `chooseTemplate`; existing functions unchanged |
| `src/components/` | New: `SceneRow.tsx`, `TemplateChip.tsx`, `SceneTextEditor.tsx`, and (amendment) `SceneTotal.tsx`. Changed: `StoryboardList.tsx` (amendment: `showTotal`), `App.tsx` (`onTemplateChange`; amendment: Scenes_Header total and hint), `icons.tsx` (`PencilIcon`, `ResetIcon`). Removed: `SceneEditor.tsx` |
| `src/styles/app.css` | "Styling" section above |
| `tests/` | New and updated tests listed above; new generators in `tests/properties/arbitraries.ts`; new helper `tests/cssRules.ts` |
| `package.json` | Unchanged; no new dependencies (Req 13.2) |
| `.kiro/steering/tech.md` | Add `rowControls` to the list of core modules; property numbering: P73 to P75 are `scenebeat-scene-list`, next free P76 |
| `.kiro/steering/structure.md` | Add `src/core/rowControls.ts`, the three new components (and remove `SceneEditor`), `tests/cssRules.ts`, `sceneListCss`, the spec folder `scenebeat-scene-list/` (Properties 73 to 75), and the next free number P76. Amendment: add `SceneTotal` to the components list |
| `.kiro/steering/product.md` | Item 4 and item 6: one compact row per scene with an Edited marker on edited scenes, the template chosen from the coloured chip, and edit and reset on the selected scene's row; add `.kiro/specs/scenebeat-scene-list/` to the list of specs in scope |
