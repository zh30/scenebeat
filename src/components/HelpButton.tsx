import { forwardRef } from 'react';
import { QuestionIcon } from './icons';

export interface HelpButtonProps {
  onOpen(): void;
}

/**
 * The Help_Button in the app bar: `<button class="sb-help-button" aria-label="Help" title="Help">`
 * with `QuestionIcon`. A native button, so pointer, Enter, and Space all call `onOpen`; never
 * disabled. The forwarded ref lets `App` return focus to it when the Help_Dialog closes
 * (Requirements 1.2, 1.6, 1.7).
 */
export const HelpButton = forwardRef<HTMLButtonElement, HelpButtonProps>(function HelpButton(
  { onOpen },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className="sb-help-button"
      aria-label="Help"
      title="Help"
      onClick={() => onOpen()}
    >
      <QuestionIcon />
    </button>
  );
});
