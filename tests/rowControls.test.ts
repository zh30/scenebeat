import { describe, expect, it } from 'vitest';
import {
  focusTarget,
  listControls,
  openEditorIndex,
  type ListControlsInput,
  type RowControls,
} from '../src/core/rowControls';

function input(overrides: Partial<ListControlsInput> = {}): ListControlsInput {
  return {
    sceneCount: 3,
    currentIndex: 1,
    edited: [false, false, false],
    editingIndex: null,
    rendering: false,
    ...overrides,
  };
}

function row(overrides: Partial<RowControls> = {}): RowControls {
  return {
    current: false,
    editedMarker: false,
    editButton: false,
    resetButton: false,
    editorOpen: false,
    disabled: false,
    ...overrides,
  };
}

describe('listControls', () => {
  it('shows edit and reset on the current edited row', () => {
    const rows = listControls(input({ edited: [false, true, false] }));
    expect(rows[1]).toEqual(
      row({ current: true, editedMarker: true, editButton: true, resetButton: true }),
    );
    expect(rows[0]).toEqual(row());
    expect(rows[2]).toEqual(row());
  });

  it('shows edit only on the current unedited row', () => {
    const rows = listControls(input());
    expect(rows[1]).toEqual(row({ current: true, editButton: true }));
  });

  it('keeps the Edited marker but no actions on edited rows that are not current', () => {
    const rows = listControls(input({ edited: [true, false, false] }));
    expect(rows[0]).toEqual(row({ editedMarker: true }));
  });

  it('hides both actions when the editor is open on the current row', () => {
    const rows = listControls(input({ edited: [false, true, false], editingIndex: 1 }));
    expect(rows[1]).toEqual(row({ current: true, editedMarker: true, editorOpen: true }));
  });

  it('keeps the current row actions when the editor is open on another row', () => {
    const rows = listControls(input({ edited: [false, true, false], editingIndex: 2 }));
    expect(rows[1]).toEqual(
      row({ current: true, editedMarker: true, editButton: true, resetButton: true }),
    );
    expect(rows[2]).toEqual(row({ editorOpen: true }));
    expect(rows.filter((r) => r.editorOpen)).toHaveLength(1);
  });

  it('disables every row during a render but keeps visibility', () => {
    const base = input({ edited: [false, true, false], editingIndex: 2 });
    const idle = listControls(base);
    const busy = listControls({ ...base, rendering: true });
    expect(busy.every((r) => r.disabled)).toBe(true);
    expect(busy.map(({ disabled: _d, ...rest }) => rest)).toEqual(
      idle.map(({ disabled: _d, ...rest }) => rest),
    );
  });

  it('treats missing edited entries as not edited', () => {
    const rows = listControls(input({ edited: [] }));
    expect(rows[1]).toEqual(row({ current: true, editButton: true }));
  });

  it('gives [] for an empty list', () => {
    expect(listControls(input({ sceneCount: 0, currentIndex: 0, edited: [], editingIndex: 0 }))).toEqual([]);
  });
});

describe('openEditorIndex', () => {
  it('returns a valid index unchanged', () => {
    expect(openEditorIndex(3, 0)).toBe(0);
    expect(openEditorIndex(3, 2)).toBe(2);
  });

  it('returns null for -1, n, 1.5, and null', () => {
    expect(openEditorIndex(3, -1)).toBeNull();
    expect(openEditorIndex(3, 3)).toBeNull();
    expect(openEditorIndex(3, 1.5)).toBeNull();
    expect(openEditorIndex(3, null)).toBeNull();
  });

  it('closes a stale editor after the list shrinks', () => {
    const rows = listControls(input({ sceneCount: 2, currentIndex: 0, editingIndex: 2 }));
    expect(rows.some((r) => r.editorOpen)).toBe(false);
    expect(rows[0]).toEqual(row({ current: true, editButton: true }));
  });
});

describe('focusTarget (design "Focus management" table)', () => {
  it('moves focus from edit or reset to select when the Current_Scene moves away (Req 6.3)', () => {
    const after = row({ editedMarker: true });
    expect(focusTarget('edit', after)).toBe('select');
    expect(focusTarget('reset', after)).toBe('select');
  });

  it('moves focus from reset to edit after Reset (Req 6.4)', () => {
    expect(focusTarget('reset', row({ current: true, editButton: true }))).toBe('edit');
  });

  it('moves focus from the editor to edit after Save or Cancel on the current row (Req 7.9)', () => {
    expect(focusTarget('editor', row({ current: true, editButton: true }))).toBe('edit');
    expect(
      focusTarget(
        'editor',
        row({ current: true, editedMarker: true, editButton: true, resetButton: true }),
      ),
    ).toBe('edit');
  });

  it('moves focus from the editor to select after Save or Cancel on another row (Req 7.9)', () => {
    expect(focusTarget('editor', row())).toBe('select');
  });

  it('moves focus from edit to the editor when Edit opens it', () => {
    expect(focusTarget('edit', row({ current: true, editorOpen: true }))).toBe('editor');
  });

  it('returns null for chip and select, which are always present', () => {
    for (const after of [row(), row({ current: true, editButton: true }), row({ editorOpen: true })]) {
      expect(focusTarget('chip', after)).toBeNull();
      expect(focusTarget('select', after)).toBeNull();
    }
  });

  it('returns null when the focused control is still present', () => {
    const after = row({ current: true, editedMarker: true, editButton: true, resetButton: true });
    expect(focusTarget('edit', after)).toBeNull();
    expect(focusTarget('reset', after)).toBeNull();
    expect(focusTarget('editor', row({ editorOpen: true }))).toBeNull();
  });
});
