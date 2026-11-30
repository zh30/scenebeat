/**
 * Which controls each Scene_Row shows and enables, and where focus goes when a
 * focused control disappears. Pure: no React, no DOM, no I/O.
 */

/** The focusable controls of a Scene_Row, as named by `data-row-control` in the markup. */
export type RowControlId = 'select' | 'chip' | 'edit' | 'reset' | 'editor';

export interface RowControls {
  /** The Current_Scene's row: aria-current and highlight (Req 2.2, 2.3). */
  current: boolean;
  /** "Edited" shown (Req 4.1, 4.2). */
  editedMarker: boolean;
  /** Edit_Text_Button shown (Req 5.1, 5.4). */
  editButton: boolean;
  /** Reset_Button shown (Req 5.2 to 5.4). */
  resetButton: boolean;
  /** Inline_Editor shown (Req 7.11). */
  editorOpen: boolean;
  /** Chip, Row_Actions, and editor disabled (Req 9.1); the Row_Select_Control never is. */
  disabled: boolean;
}

export interface ListControlsInput {
  sceneCount: number;
  /** Player position. */
  currentIndex: number;
  /** edited[i]: Scene i has a Scene_Override; missing entries count as false. */
  edited: readonly boolean[];
  /** StoryboardList state; may be stale after the storyboard shrinks. */
  editingIndex: number | null;
  /** A Render_Job is running. */
  rendering: boolean;
}

/** `editingIndex` when it names an existing row, else null (Req 10.3). */
export function openEditorIndex(sceneCount: number, editingIndex: number | null): number | null {
  if (editingIndex === null || !Number.isInteger(editingIndex)) return null;
  return editingIndex >= 0 && editingIndex < sceneCount ? editingIndex : null;
}

/** One RowControls per Scene, in position order. Total: never throws; sceneCount ≤ 0 gives []. */
export function listControls(input: ListControlsInput): RowControls[] {
  const { sceneCount, currentIndex, edited, editingIndex, rendering } = input;
  if (!Number.isFinite(sceneCount) || sceneCount <= 0) return [];
  const count = Math.floor(sceneCount);
  const open = openEditorIndex(count, editingIndex);
  const rows: RowControls[] = [];
  for (let i = 0; i < count; i++) {
    const current = i === currentIndex;
    const editedMarker = edited?.[i] === true;
    const editorOpen = i === open;
    rows.push({
      current,
      editedMarker,
      editButton: current && !editorOpen,
      resetButton: current && editedMarker && !editorOpen,
      editorOpen,
      disabled: rendering === true,
    });
  }
  return rows;
}

function present(control: RowControlId, after: RowControls): boolean {
  switch (control) {
    case 'select':
    case 'chip':
      return true;
    case 'edit':
      return after.editButton;
    case 'reset':
      return after.resetButton;
    case 'editor':
      return after.editorOpen;
  }
}

/**
 * Where focus goes after a commit removed the control that had it (Req 6.3, 6.4, 7.9).
 * Returns null when `focused` still exists in `after` (nothing to do).
 */
export function focusTarget(focused: RowControlId, after: RowControls): RowControlId | null {
  if (present(focused, after)) return null;
  if (focused === 'edit' && after.editorOpen) return 'editor';
  if (after.editButton) return 'edit';
  return 'select';
}
