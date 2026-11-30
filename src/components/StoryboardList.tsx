import { useEffect, useRef, useState } from 'react';
import { listControls, openEditorIndex } from '../core/rowControls';
import { countByTemplate } from '../core/stats';
import { TEMPLATES, type SceneTemplate, type Storyboard } from '../core/types';
import { SceneRow } from './SceneRow';
import { SceneTotal } from './SceneTotal';
import { TEMPLATE_LABELS } from './templateLabels';

/** Callbacks and state that turn the read-only list into an editable one (Req 1, 2, 3). */
export interface SceneEditorBindings {
  /** True when the scene at `index` has a Scene_Override. */
  isEdited(index: number): boolean;
  /** Disables every editor control, e.g. while a video renders (Req 9.1). */
  disabled: boolean;
  onTemplateChange(index: number, template: SceneTemplate): void;
  /** Returns null on success or the error message to show. */
  onSaveText(index: number, raw: string): string | null;
  onReset(index: number): void;
  /** Called when the text editor of the scene at `index` opens. */
  onEditStart(index: number): void;
}

export interface StoryboardListProps {
  storyboard: Storyboard;
  currentIndex: number;
  onSelect: (index: number) => void;
  /** When given, each row is editable; without it the list is read-only (Req 13.1). */
  editor?: SceneEditorBindings;
  /** Called with true when a scene text editor opens and false when none is open (Req 7.12). */
  onEditingChange?: (editing: boolean) => void;
  /** Passed to each SceneRow as `onReveal` so the parent can scroll the element into view (Req 7.10). */
  onEditorReveal?: (el: HTMLElement) => void;
  /**
   * Shows the scene total at the start of the List_Summary (default true, Req 11.10).
   * The app passes false because it shows the total in the Scenes_Header (Req 11.7).
   */
  showTotal?: boolean;
}

/** List_Summary plus one SceneRow per scene (Req 1.1, 11, 12.8). */
export function StoryboardList({
  storyboard,
  currentIndex,
  onSelect,
  editor,
  onEditingChange,
  onEditorReveal,
  showTotal = true,
}: StoryboardListProps) {
  const counts = countByTemplate(storyboard);
  const scenes = storyboard.scenes;
  const total = scenes.length;
  // Index of the scene whose text editor is open; only one at a time (Req 8.3).
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const openIndex = openEditorIndex(total, editingIndex);
  // The storyboard shrank or emptied under the open editor: forget it, so the editor
  // does not reopen when scenes return (Req 10.3).
  if (editingIndex !== null && openIndex === null) {
    setEditingIndex(null);
  }

  // Report the Editing_Session flag (Req 7.12). The callback is kept in a ref so a new
  // function identity from the parent does not re-fire the report.
  const editing = openIndex !== null;
  const onEditingChangeRef = useRef(onEditingChange);
  onEditingChangeRef.current = onEditingChange;
  useEffect(() => {
    onEditingChangeRef.current?.(editing);
  }, [editing]);

  const controls = listControls({
    sceneCount: total,
    currentIndex,
    edited: editor ? scenes.map((s) => editor.isEdited(s.index)) : [],
    editingIndex: openIndex,
    rendering: editor?.disabled ?? false,
  });

  return (
    <section className="sb-list" aria-label="Storyboard">
      <div className="sb-list__summary">
        {showTotal && <SceneTotal count={total} />}
        <ul className="sb-list__counts">
          {TEMPLATES.map((template) => (
            <li
              key={template}
              className="sb-list__count"
              data-template={template}
              data-testid={`storyboard-count-${template}`}
            >
              <span className={`sb-dot sb-dot--${template}`} aria-hidden="true" />
              <span>{TEMPLATE_LABELS[template]}</span> <span className="sb-list__num">{counts[template]}</span>
            </li>
          ))}
        </ul>
      </div>
      {total === 0 ? (
        <p className="sb-list__empty">Scenes will be listed here, one per sentence.</p>
      ) : (
        <ol className="sb-list__rows sb-scroll" data-scroll-region>
          {scenes.map((scene, pos) => {
            const i = scene.index;
            return (
              <SceneRow
                key={i}
                scene={scene}
                controls={controls[pos]}
                onSelect={() => onSelect(i)}
                handlers={
                  editor
                    ? {
                        onTemplateChange: (t) => editor.onTemplateChange(i, t),
                        onEditOpen: () => {
                          // Replaces any open editor without saving it (Req 8.3).
                          setEditingIndex(i);
                          editor.onEditStart(i);
                        },
                        onEditClose: () => setEditingIndex((cur) => (cur === i ? null : cur)),
                        onSaveText: (raw) => editor.onSaveText(i, raw),
                        onReset: () => editor.onReset(i),
                        onReveal: onEditorReveal,
                      }
                    : undefined
                }
              />
            );
          })}
        </ol>
      )}
    </section>
  );
}
