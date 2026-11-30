import { useEffect, useLayoutEffect, useRef, type FocusEvent } from 'react';
import { focusTarget, type RowControlId, type RowControls } from '../core/rowControls';
import type { Scene, SceneTemplate } from '../core/types';
import { PencilIcon, ResetIcon } from './icons';
import { SceneTextEditor } from './SceneTextEditor';
import { TemplateChip } from './TemplateChip';

/** Callbacks that make a Scene_Row editable; without them the row is read-only (Req 13.1). */
export interface SceneRowHandlers {
  onTemplateChange(template: SceneTemplate): void;
  /** The Edit_Text_Button was activated. */
  onEditOpen(): void;
  /** The Inline_Editor closed by Save or Cancel. */
  onEditClose(): void;
  /** Returns null on success, or the error message to show. */
  onSaveText(raw: string): string | null;
  onReset(): void;
  /** Scrolls the editor's field or validation message into view (Req 7.10). */
  onReveal?(el: HTMLElement): void;
}

export interface SceneRowProps {
  scene: Scene;
  controls: RowControls;
  onSelect(): void;
  handlers?: SceneRowHandlers;
}

const CONTROL_SELECTOR = '[data-row-control]';

function controlOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? (target.closest(CONTROL_SELECTOR) as HTMLElement | null) : null;
}

/**
 * One entry of the scene list: the Row_Select_Control, the Template_Chip, the
 * Row_Actions of the Current_Scene, and the Inline_Editor, as siblings inside the
 * `li` (Req 12.7). When a commit removes the control that had focus and focus fell
 * to the body, focus moves to `focusTarget(...)` in the same row (Req 6.3, 6.4, 7.9).
 */
export function SceneRow({ scene, controls: c, onSelect, handlers: h }: SceneRowProps) {
  const n = scene.index + 1;
  const liRef = useRef<HTMLLIElement>(null);
  // The row control that last had focus; cleared once focus leaves the row.
  const lastFocused = useRef<HTMLElement | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClear = () => {
    if (clearTimer.current !== null) {
      clearTimeout(clearTimer.current);
      clearTimer.current = null;
    }
  };

  useEffect(() => cancelClear, []);

  const trackFocus = (e: FocusEvent<HTMLLIElement>) => {
    cancelClear();
    lastFocused.current = controlOf(e.target);
  };

  const trackBlur = (e: FocusEvent<HTMLLIElement>) => {
    const next = e.relatedTarget;
    if (next === null) {
      // Focus went nowhere, or the focused control is being removed. A removal inside a
      // React commit is handled by the layout effect below before this timer runs.
      cancelClear();
      clearTimer.current = setTimeout(() => {
        clearTimer.current = null;
        const li = liRef.current;
        const active = typeof document === 'undefined' ? null : document.activeElement;
        lastFocused.current = li && active && li.contains(active) ? controlOf(active) : null;
      }, 0);
    } else if (!(next instanceof Node) || !liRef.current?.contains(next)) {
      cancelClear();
      lastFocused.current = null;
    }
  };

  // After every commit: restore focus when the tracked control disappeared.
  useLayoutEffect(() => {
    const li = liRef.current;
    const tracked = lastFocused.current;
    if (!li || !tracked || li.contains(tracked)) return;
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const id = tracked.dataset.rowControl as RowControlId | undefined;
    if (!id) return;
    const target = focusTarget(id, c);
    // 'editor': SceneTextEditor focuses its own field on mount.
    if (target === null || target === 'editor') return;
    const el = li.querySelector<HTMLElement>(`[data-row-control="${target}"]`);
    if (!el) return;
    el.focus({ preventScroll: true });
    lastFocused.current = el;
  });

  if (!h) {
    return (
      <li ref={liRef} className="sb-list__item" data-current={c.current || undefined}>
        <button
          type="button"
          className="sb-list__row"
          aria-current={c.current ? 'true' : undefined}
          onClick={onSelect}
        >
          <span className="sb-list__index">{n}</span>{' '}
          <span className="sb-list__text">{scene.text}</span>{' '}
          <TemplateChip template={scene.template} sceneNumber={n} />
        </button>
      </li>
    );
  }

  return (
    <li
      ref={liRef}
      className="sb-list__item"
      data-current={c.current || undefined}
      data-editing={c.editorOpen || undefined}
      data-edited={c.editedMarker || undefined}
      onFocus={trackFocus}
      onBlur={trackBlur}
    >
      <button
        type="button"
        className="sb-list__row"
        data-row-control="select"
        aria-current={c.current ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className="sb-list__index">{n}</span>{' '}
        <span className={c.editorOpen ? 'sb-list__text sb-visually-hidden' : 'sb-list__text'}>{scene.text}</span>
        {c.editedMarker && (
          <>
            {' '}
            <span className="sb-list__edited">Edited</span>
          </>
        )}
      </button>
      <TemplateChip
        template={scene.template}
        sceneNumber={n}
        disabled={c.disabled}
        onChange={h.onTemplateChange}
      />
      {(c.editButton || c.resetButton) && (
        <div className="sb-row__actions">
          {c.editButton && (
            <button
              type="button"
              className="sb-row__action"
              data-row-control="edit"
              title="Edit text"
              aria-label={`Edit text of scene ${n}`}
              disabled={c.disabled}
              onClick={h.onEditOpen}
            >
              <PencilIcon />
            </button>
          )}
          {c.resetButton && (
            <button
              type="button"
              className="sb-row__action"
              data-row-control="reset"
              title="Reset to automatic"
              aria-label={`Reset scene ${n} to automatic`}
              disabled={c.disabled}
              onClick={h.onReset}
            >
              <ResetIcon />
            </button>
          )}
        </div>
      )}
      {c.editorOpen && (
        <div className="sb-editor" data-row-control="editor">
          <SceneTextEditor
            sceneNumber={n}
            initialText={scene.text}
            disabled={c.disabled}
            onSave={h.onSaveText}
            onClose={h.onEditClose}
            onReveal={h.onReveal}
          />
        </div>
      )}
    </li>
  );
}
