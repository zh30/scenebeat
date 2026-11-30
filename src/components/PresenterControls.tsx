/**
 * Presenter_Controls: the control bar of the Presentation_Surface. "Previous
 * scene", the position label, "Next scene", the "Auto-advance" toggle, and
 * "Exit presentation".
 *
 * Previous and Next use `aria-disabled` at the ends (never `disabled`), so a
 * focused button keeps focus and a click there does nothing. While hidden, the
 * bar is only hidden from view and pointer input by CSS
 * (`.sb-present[data-controls="hidden"]`); it stays in the accessibility tree
 * so the position label is still announced.
 *
 * Requirements 4.7, 5.1, 7.7, 8.2, 11.6, 11.7.
 */

import type { AdvanceMode } from '../core/presenterState';
import { formatPosition } from '../playback/positionLabel';
import type { ControlsHandlers } from '../presenter/useControlVisibility';
import { AutoAdvanceIcon, ExitPresentIcon, NextIcon, PrevIcon } from './icons';

export interface PresenterControlsProps extends ControlsHandlers {
  /** Index of the current Scene (0-based). */
  current: number;
  total: number;
  mode: AdvanceMode;
  shown: boolean;
  onPrevious(): void;
  onNext(): void;
  onAutoAdvance(on: boolean): void;
  onExit(): void;
}

export function PresenterControls({
  current,
  total,
  mode,
  shown,
  onPrevious,
  onNext,
  onAutoAdvance,
  onExit,
  onPointerEnter,
  onPointerLeave,
}: PresenterControlsProps) {
  const atFirst = current <= 0;
  const atLast = current >= total - 1;
  const auto = mode === 'auto';

  return (
    <div
      className="sb-present__controls"
      data-shown={shown ? 'true' : 'false'}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <button
        type="button"
        aria-label="Previous scene"
        aria-disabled={atFirst ? 'true' : undefined}
        onClick={() => {
          if (!atFirst) onPrevious();
        }}
      >
        <PrevIcon />
      </button>
      <span className="sb-present__position" aria-live="polite" aria-atomic="true">
        {formatPosition(current, total)}
      </span>
      <button
        type="button"
        aria-label="Next scene"
        aria-disabled={atLast ? 'true' : undefined}
        onClick={() => {
          if (!atLast) onNext();
        }}
      >
        <NextIcon />
      </button>
      <button type="button" aria-pressed={auto} onClick={() => onAutoAdvance(!auto)}>
        <AutoAdvanceIcon />
        <span>Auto-advance</span>
      </button>
      <button type="button" aria-label="Exit presentation" onClick={onExit}>
        <ExitPresentIcon />
      </button>
    </div>
  );
}
