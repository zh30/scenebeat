// Feature: scenebeat-scene-list, Property 73: Row control visibility.
// For any scene count (0 to 40), Current_Scene position (including positions
// outside the list), array of edited flags (of any length), open-editor index
// (null, in range, or out of range), and Render_Job flag, `listControls` returns
// exactly `sceneCount` entries (0 for a non-positive count) and for every row
// `i`: `current` is true exactly when `i` equals the Current_Scene position;
// `editedMarker` equals `edited[i] === true`; `editorOpen` is true for at most
// one row, and for exactly the row `editingIndex` when it is an integer in
// `[0, sceneCount)`, and for no row otherwise; `editButton` is true exactly when
// `current` and not `editorOpen`; `resetButton` is true exactly when `current`,
// `editedMarker`, and not `editorOpen`; `disabled` equals the Render_Job flag.
// Consequently no row other than the Current_Scene's shows any Row_Action.
// **Validates: Requirements 1.5, 2.3, 4.2, 4.6, 5.1, 5.2, 5.3, 5.4, 5.10, 7.2, 7.11, 8.1, 8.2, 9.1, 10.3**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { listControls } from '../../src/core/rowControls';
import { listControlsInputArb } from './arbitraries';

describe('Property 73: Row control visibility', () => {
  it('derives every row field from the rule and shows Row_Actions only on the Current_Scene', () => {
    fc.assert(
      fc.property(listControlsInputArb, (input) => {
        const { sceneCount, currentIndex, edited, editingIndex, rendering } = input;
        const rows = listControls(input);

        expect(rows).toHaveLength(Math.max(0, sceneCount));

        const editingValid =
          editingIndex !== null &&
          Number.isInteger(editingIndex) &&
          editingIndex >= 0 &&
          editingIndex < sceneCount;

        rows.forEach((row, i) => {
          const current = i === currentIndex;
          const editedMarker = edited[i] === true;
          const editorOpen = editingValid && i === editingIndex;
          expect(row).toEqual({
            current,
            editedMarker,
            editorOpen,
            editButton: current && !editorOpen,
            resetButton: current && editedMarker && !editorOpen,
            disabled: rendering,
          });
          if (!current) {
            expect(row.editButton).toBe(false);
            expect(row.resetButton).toBe(false);
          }
        });

        const openCount = rows.filter((r) => r.editorOpen).length;
        expect(openCount).toBeLessThanOrEqual(1);
        expect(openCount).toBe(editingValid ? 1 : 0);
      }),
      { numRuns: 100 },
    );
  });
});
