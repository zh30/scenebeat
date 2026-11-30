// Feature: scenebeat-scene-list, Property 75: Focus target after a control disappears
// For any focused control id (`select`, `chip`, `edit`, `reset`, `editor`) and any
// RowControls value reachable through `listControls` (one row picked from a P73
// input), `focusTarget(focused, after)` returns null exactly when the focused
// control is still present in `after` (`select` and `chip` always; `edit` when
// `editButton`; `reset` when `resetButton`; `editor` when `editorOpen`); otherwise
// it returns a control that is present in `after`, namely `editor` when the
// focused control was `edit` and `after.editorOpen`, else `edit` when
// `after.editButton`, else `select`.
// **Validates: Requirements 6.3, 6.4, 7.9**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { focusTarget, type RowControlId, type RowControls } from '../../src/core/rowControls';
import { reachableRowControlsArb, rowControlIdArb } from './arbitraries';

function isPresent(control: RowControlId, row: RowControls): boolean {
  if (control === 'select' || control === 'chip') return true;
  if (control === 'edit') return row.editButton;
  if (control === 'reset') return row.resetButton;
  return row.editorOpen;
}

describe('Property 75: Focus target after a control disappears', () => {
  it('returns null when the focused control remains, else a present control in the stated order', () => {
    fc.assert(
      fc.property(rowControlIdArb, reachableRowControlsArb, (focused, after) => {
        const target = focusTarget(focused, after);

        if (isPresent(focused, after)) {
          expect(target).toBeNull();
          return;
        }

        const expected: RowControlId =
          focused === 'edit' && after.editorOpen ? 'editor' : after.editButton ? 'edit' : 'select';
        expect(target).toBe(expected);
        expect(isPresent(target as RowControlId, after)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
