import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EMPTY_TEXT_MESSAGE } from '../core/overrides';

export interface SceneTextEditorProps {
  /** 1-based position number shown in the accessible names. */
  sceneNumber: number;
  /** The Effective_Text the draft starts from (read on mount only). */
  initialText: string;
  /** Disables the field, Save, and Cancel while a video renders (Req 9.1). */
  disabled: boolean;
  /** Returns null on success, or the error message to show (empty string: the default message). */
  onSave: (raw: string) => string | null;
  /** Called after a successful save and on cancel. */
  onClose: () => void;
  /**
   * Called with the text field on mount and with the validation message when it
   * appears, so the parent can scroll it into view (Req 7.10).
   */
  onReveal?: (el: HTMLElement) => void;
}

/**
 * The Inline_Editor of one Scene_Row (Req 7). Mounted only while open; the parent
 * renders it inside `.sb-editor`.
 */
export function SceneTextEditor({
  sceneNumber,
  initialText,
  disabled,
  onSave,
  onClose,
  onReveal,
}: SceneTextEditorProps) {
  const ids = useId();
  const fieldId = `${ids}-text`;
  const errorId = `${ids}-error`;

  const [draft, setDraft] = useState(initialText);
  const [error, setError] = useState<string | null>(null);
  // Bumped on every failed save so the message is revealed again even if it was already shown.
  const [errorShown, setErrorShown] = useState(0);

  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  // Kept in a ref so a new callback identity does not re-run the effects below.
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;
  // StrictMode runs mount effects twice on the same instance; refs survive, so this
  // keeps the focus, selection, and reveal to one run.
  const opened = useRef(false);

  // On open: focus the field, select its text, and reveal it (Req 7.1, 7.10).
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const field = fieldRef.current;
    if (!field) return;
    field.focus();
    field.select();
    onRevealRef.current?.(field);
  }, []);

  // Auto-size the textarea to its content (Req 7.4).
  useLayoutEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  // Reveal the validation message when a save fails (Req 7.10).
  useLayoutEffect(() => {
    if (errorShown > 0 && errorRef.current) onRevealRef.current?.(errorRef.current);
  }, [errorShown]);

  const save = () => {
    const result = onSave(draft);
    if (result !== null) {
      setError(result || EMPTY_TEXT_MESSAGE);
      setErrorShown((n) => n + 1);
      fieldRef.current?.focus();
      return;
    }
    onClose();
  };

  const onFieldKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Ignore keys that confirm an IME composition (Chinese, Japanese input).
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      // Line breaks become spaces on save, so Enter (with or without Shift) never inserts one.
      e.preventDefault();
      if (!e.shiftKey) save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <>
      <label className="sb-visually-hidden" htmlFor={fieldId}>
        Text of scene {sceneNumber}
      </label>
      <textarea
        ref={fieldRef}
        id={fieldId}
        className={error ? 'sb-editor__field sb-editor__field--invalid' : 'sb-editor__field'}
        rows={1}
        value={draft}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={onFieldKeyDown}
      />
      {error && (
        <p ref={errorRef} id={errorId} className="sb-editor__error" role="alert">
          {error}
        </p>
      )}
      <div className="sb-editor__edit-actions">
        <button
          type="button"
          className="sb-button sb-button--primary sb-editor__save"
          disabled={disabled}
          aria-label={`Save text of scene ${sceneNumber}`}
          onClick={save}
        >
          Save
        </button>
        <button
          type="button"
          className="sb-button sb-button--ghost sb-editor__cancel"
          disabled={disabled}
          aria-label={`Cancel editing scene ${sceneNumber}`}
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </>
  );
}
