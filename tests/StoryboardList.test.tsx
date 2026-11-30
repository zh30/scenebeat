import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoryboardList, type SceneEditorBindings } from '../src/components/StoryboardList';
import type { Scene, SceneTemplate, Storyboard } from '../src/core/types';
import { TEMPLATE_LABELS } from '../src/components/templateLabels';

const scenes: Scene[] = [
  { index: 0, text: 'Revenue grew 45% last year.', template: 'big-number', durationMs: 2500, data: { value: '45%' } },
  { index: 1, text: '她说：「别放弃。」', template: 'quote', durationMs: 2600, data: { quote: '别放弃。' } },
  { index: 2, text: 'Then we launched the beta.', template: 'timeline', durationMs: 2250, data: { label: 'Then' } },
  { index: 3, text: 'Growth beats perfection.', template: 'keyword-highlight', durationMs: 2000, data: { keywords: ['Growth'] } },
  { index: 4, text: '用户增长了3倍。', template: 'big-number', durationMs: 2400, data: { value: '3倍' } },
];

const storyboard: Storyboard = {
  version: '1.0',
  createdAt: '2026-01-01T00:00:00.000Z',
  sceneCount: scenes.length,
  scenes,
};

function renderList(currentIndex = 0, onSelect = vi.fn()) {
  render(<StoryboardList storyboard={storyboard} currentIndex={currentIndex} onSelect={onSelect} />);
  return { onSelect, rows: screen.getAllByRole('button') };
}

describe('StoryboardList', () => {
  it('renders one row per scene in order with number, text, and template', () => {
    const { rows } = renderList();
    expect(rows).toHaveLength(scenes.length);
    rows.forEach((row, i) => {
      const content = row.textContent ?? '';
      expect(within(row).getByText(String(i + 1))).toBeTruthy();
      expect(within(row).getByText(scenes[i].text)).toBeTruthy();
      expect(within(row).getByText(TEMPLATE_LABELS[scenes[i].template])).toBeTruthy();
      expect(content.indexOf(String(i + 1))).toBeLessThan(content.indexOf(scenes[i].text));
    });
  });

  it('marks only the current row with aria-current', () => {
    const { rows } = renderList(2);
    rows.forEach((row, i) => {
      expect(row.getAttribute('aria-current')).toBe(i === 2 ? 'true' : null);
    });
  });

  it('calls onSelect with the scene index when a row is clicked', () => {
    const { rows, onSelect } = renderList(0);
    fireEvent.click(rows[3]);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(3);
  });

  it('displays the total and per-template counts', () => {
    renderList();
    expect(screen.getByTestId('storyboard-total').textContent).toBe('5');
    const expected = { 'big-number': 2, 'keyword-highlight': 1, quote: 1, timeline: 1 };
    for (const [template, count] of Object.entries(expected)) {
      const item = screen.getByTestId(`storyboard-count-${template}`);
      expect(item.textContent).toContain(TEMPLATE_LABELS[template as SceneTemplate]);
      expect(within(item).getByText(String(count))).toBeTruthy();
    }
  });

  it('shows the total by default and only the per-template counts with showTotal={false} (11.6, 11.10, 13.10)', () => {
    const { unmount } = render(<StoryboardList storyboard={storyboard} currentIndex={0} onSelect={vi.fn()} />);
    expect(screen.getByTestId('storyboard-total').textContent).toBe('5');
    unmount();

    render(<StoryboardList storyboard={storyboard} currentIndex={0} onSelect={vi.fn()} showTotal={false} />);
    expect(screen.queryByTestId('storyboard-total')).toBeNull();
    expect(document.querySelector('.sb-list__total')).toBeNull();
    const expected = { quote: 1, timeline: 1, 'big-number': 2, 'keyword-highlight': 1 };
    for (const [template, count] of Object.entries(expected)) {
      const item = screen.getByTestId(`storyboard-count-${template}`);
      expect(item.textContent).toContain(TEMPLATE_LABELS[template as SceneTemplate]);
      expect(item.querySelector('.sb-list__num')?.textContent).toBe(String(count));
    }
  });

  it('shows zero counts and no rows for an empty storyboard', () => {
    const empty: Storyboard = { ...storyboard, sceneCount: 0, scenes: [] };
    render(<StoryboardList storyboard={empty} currentIndex={0} onSelect={vi.fn()} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('storyboard-total').textContent).toBe('0');
    expect(within(screen.getByTestId('storyboard-count-quote')).getByText('0')).toBeTruthy();
  });
});

describe('StoryboardList with editor bindings', () => {
  function makeEditor(overrides: Partial<SceneEditorBindings> = {}): SceneEditorBindings {
    return {
      isEdited: (i) => i === 2,
      disabled: false,
      onTemplateChange: vi.fn(),
      onSaveText: vi.fn(() => null),
      onReset: vi.fn(),
      onEditStart: vi.fn(),
      ...overrides,
    };
  }

  interface ListHarnessProps {
    editor: SceneEditorBindings;
    onSelect?: (index: number) => void;
    onEditingChange?: (editing: boolean) => void;
  }

  /** Holds the Current_Scene like App does: selecting a row makes it current. */
  function ListHarness({ editor, onSelect, onEditingChange }: ListHarnessProps) {
    const [current, setCurrent] = useState(0);
    return (
      <StoryboardList
        storyboard={storyboard}
        currentIndex={current}
        onSelect={(i) => {
          setCurrent(i);
          onSelect?.(i);
        }}
        editor={editor}
        onEditingChange={onEditingChange}
      />
    );
  }

  function renderEditable(editor = makeEditor(), onSelect = vi.fn()) {
    render(<ListHarness editor={editor} onSelect={onSelect} />);
    return { editor, onSelect };
  }

  function rowItems(): HTMLElement[] {
    return screen.getAllByRole('listitem').filter((li) => li.classList.contains('sb-list__item'));
  }

  /** Clicks the Row_Select_Control of scene `n` (1-based), making it the Current_Scene. */
  function selectRow(n: number) {
    const row = rowItems()[n - 1].querySelector<HTMLButtonElement>('.sb-list__row');
    if (!row) throw new Error(`no row button for scene ${n}`);
    fireEvent.click(row);
  }

  it('renders no editor controls without the editor prop', () => {
    renderList();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Edit text/ })).toBeNull();
  });

  it('hosts a SceneEditor in every row, inside that row', () => {
    renderEditable();
    const items = rowItems();
    expect(items).toHaveLength(scenes.length);
    items.forEach((item, i) => {
      const n = i + 1;
      const select = within(item).getByRole('combobox', { name: `Template for scene ${n}` }) as HTMLSelectElement;
      expect(select.value).toBe(scenes[i].template);
      // Row_Actions only on the Current_Scene's row (scene 1 at start).
      const edit = within(item).queryByRole('button', { name: `Edit text of scene ${n}` });
      expect(edit !== null).toBe(i === 0);
      expect(within(item).queryByText('Edited') !== null).toBe(i === 2);
      expect(within(item).getByText(scenes[i].text)).toBeTruthy();
    });
    expect(screen.queryByText('Auto')).toBeNull();
  });

  it('keeps only one text editor open at a time', () => {
    const { editor } = renderEditable();
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Text of scene 1' })).toBeTruthy();

    selectRow(3);
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 3' }));
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Text of scene 3' })).toBeTruthy();
    // Scene 1's editor closed; its row shows the text again (actions only on the current row).
    expect(screen.queryByRole('textbox', { name: 'Text of scene 1' })).toBeNull();
    expect(rowItems()[0].getAttribute('data-editing')).toBeNull();
    expect(editor.onEditStart).toHaveBeenNthCalledWith(1, 0);
    expect(editor.onEditStart).toHaveBeenNthCalledWith(2, 2);
    // Switching rows does not save the first draft.
    expect(editor.onSaveText).not.toHaveBeenCalled();
  });

  it('passes the scene index to template, save, and reset callbacks', () => {
    const { editor } = renderEditable();
    fireEvent.change(screen.getByRole('combobox', { name: 'Template for scene 2' }), {
      target: { value: 'timeline' },
    });
    expect(editor.onTemplateChange).toHaveBeenCalledWith(1, 'timeline');

    selectRow(4);
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 4' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Text of scene 4' }), {
      target: { value: 'Speed beats perfection.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save text of scene 4' }));
    expect(editor.onSaveText).toHaveBeenCalledWith(3, 'Speed beats perfection.');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);

    selectRow(3);
    const reset3 = screen.getByRole('button', { name: 'Reset scene 3 to automatic' }) as HTMLButtonElement;
    expect(reset3.disabled).toBe(false);
    expect(screen.queryByRole('button', { name: 'Reset scene 1 to automatic' })).toBeNull();
    fireEvent.click(reset3);
    expect(editor.onReset).toHaveBeenCalledWith(2);
  });

  it('keeps the editor open and shows the error when saving fails', () => {
    const editor = makeEditor({ onSaveText: vi.fn(() => "Scene text can't be empty.") });
    renderEditable(editor);
    selectRow(2);
    fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 2' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Text of scene 2' }), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save text of scene 2' }));
    expect(screen.getByRole('alert').textContent).toBe("Scene text can't be empty.");
    expect(screen.getByRole('textbox', { name: 'Text of scene 2' })).toBeTruthy();
  });

  it('disables every editor control when bindings are disabled, but rows stay selectable', () => {
    const { onSelect } = renderEditable(makeEditor({ disabled: true }));
    for (const select of screen.getAllByRole('combobox')) {
      expect((select as HTMLSelectElement).disabled).toBe(true);
    }
    const actions = screen.getAllByRole('button', { name: /^(Edit text of|Reset scene)/ });
    // Only the current row (scene 1, not edited) has Row_Actions: its edit button.
    expect(actions.map((b) => b.getAttribute('aria-label'))).toEqual(['Edit text of scene 1']);
    for (const btn of actions) {
      expect((btn as HTMLButtonElement).disabled).toBe(true);
    }
    fireEvent.click(screen.getByRole('button', { name: /^4\s*Growth beats perfection\./ }));
    expect(onSelect).toHaveBeenCalledWith(3);
  });

  describe('onEditingChange (Req 7.5)', () => {
    function renderWithEditing() {
      const onEditingChange = vi.fn();
      render(<ListHarness editor={makeEditor()} onEditingChange={onEditingChange} />);
      return onEditingChange;
    }

    it('reports false on mount, true when a text editor opens, and false when it is cancelled', () => {
      const onEditingChange = renderWithEditing();
      expect(onEditingChange.mock.calls).toEqual([[false]]);

      selectRow(2);
      fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 2' }));
      expect(onEditingChange).toHaveBeenLastCalledWith(true);

      fireEvent.click(screen.getByRole('button', { name: 'Cancel editing scene 2' }));
      expect(onEditingChange.mock.calls).toEqual([[false], [true], [false]]);
    });

    it('reports false after a successful save and does not re-report when switching rows', () => {
      const onEditingChange = renderWithEditing();
      selectRow(1);
      fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 1' }));
      selectRow(3);
      fireEvent.click(screen.getByRole('button', { name: 'Edit text of scene 3' }));
      expect(onEditingChange.mock.calls).toEqual([[false], [true]]);

      fireEvent.click(screen.getByRole('button', { name: 'Save text of scene 3' }));
      expect(onEditingChange.mock.calls).toEqual([[false], [true], [false]]);
    });
  });
});

describe('StoryboardList scene rows (scenebeat-scene-list)', () => {
  function makeSpies(saveResult: string | null = null) {
    return {
      onSelect: vi.fn((_i: number) => {}),
      onTemplateChange: vi.fn((_i: number, _t: SceneTemplate) => {}),
      onSaveText: vi.fn((_i: number, _raw: string): string | null => saveResult),
      onReset: vi.fn((_i: number) => {}),
      onEditStart: vi.fn((_i: number) => {}),
      onEditingChange: vi.fn((_editing: boolean) => {}),
    };
  }

  type Spies = ReturnType<typeof makeSpies>;

  interface HarnessProps {
    spies: Spies;
    /** When given, the test controls the Current_Scene; otherwise row selection does. */
    current?: number;
    board?: Storyboard;
    disabled?: boolean;
    /** Indexes of Edited_Scenes at mount; Reset removes them. */
    initialEdited?: number[];
  }

  /** Stateful bindings: Reset really clears `isEdited`, selection really moves the Current_Scene. */
  function Harness({ spies, current, board = storyboard, disabled = false, initialEdited = [2] }: HarnessProps) {
    const [own, setOwn] = useState(0);
    const [edited, setEdited] = useState(() => new Set(initialEdited));
    const editor: SceneEditorBindings = {
      isEdited: (i) => edited.has(i),
      disabled,
      onTemplateChange: (i, t) => spies.onTemplateChange(i, t),
      onSaveText: (i, raw) => spies.onSaveText(i, raw),
      onReset: (i) => {
        spies.onReset(i);
        setEdited((prev) => {
          const next = new Set(prev);
          next.delete(i);
          return next;
        });
      },
      onEditStart: (i) => spies.onEditStart(i),
    };
    return (
      <StoryboardList
        storyboard={board}
        currentIndex={current ?? own}
        onSelect={(i) => {
          setOwn(i);
          spies.onSelect(i);
        }}
        editor={editor}
        onEditingChange={spies.onEditingChange}
      />
    );
  }

  function items(): HTMLElement[] {
    return screen.getAllByRole('listitem').filter((li) => li.classList.contains('sb-list__item'));
  }

  function rowButton(n: number): HTMLButtonElement {
    const btn = items()[n - 1].querySelector<HTMLButtonElement>('.sb-list__row');
    if (!btn) throw new Error(`no row button for scene ${n}`);
    return btn;
  }

  const FOCUSABLE = 'button, select, textarea, input, a[href], [tabindex]';

  function focusables(root: ParentNode = document): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !(el as HTMLButtonElement).disabled && el.getAttribute('tabindex') !== '-1',
    );
  }

  function button(name: string): HTMLButtonElement {
    return screen.getByRole('button', { name }) as HTMLButtonElement;
  }

  it('puts number and text in the row button and the chip beside it, with nothing interactive inside (1.1 to 1.3, 12.7)', () => {
    render(<Harness spies={makeSpies()} />);
    const rows = items();
    expect(rows).toHaveLength(scenes.length);
    rows.forEach((li, i) => {
      const n = i + 1;
      const row = rowButton(n);
      expect(row.parentElement).toBe(li);
      expect(row.querySelector('.sb-list__index')?.textContent).toBe(String(n));
      expect(row.querySelector('.sb-list__text')?.textContent).toBe(scenes[i].text);
      expect(row.querySelector('button, select, textarea, input, a')).toBeNull();
      const chip = within(li).getByRole('combobox', { name: `Template for scene ${n}` });
      expect(chip.parentElement).toBe(li);
      // Template shown once: only as the chip's selected option.
      expect(row.textContent).not.toContain(TEMPLATE_LABELS[scenes[i].template]);
      // Number, text, chip in document order.
      expect(row.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  it('keeps the full long text and "Edited" in the row button accessible name, and shows no "Auto" (1.9, 4.1 to 4.3)', () => {
    const long =
      'This is a very long sentence that keeps going well past two lines of the scene list so the visible text is clamped with an ellipsis but the accessible name still holds every word of it.';
    const board: Storyboard = {
      ...storyboard,
      sceneCount: 2,
      scenes: [
        { index: 0, text: long, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['long'] } },
        scenes[1],
      ],
    };
    render(<Harness spies={makeSpies()} board={board} initialEdited={[0]} />);
    expect(screen.getByRole('button', { name: `1 ${long} Edited` })).toBe(rowButton(1));
    expect(screen.getByRole('button', { name: `2 ${scenes[1].text}` })).toBe(rowButton(2));
    expect(within(items()[1]).queryByText('Edited')).toBeNull();
    expect(screen.queryByText('Auto')).toBeNull();
    expect(document.body.textContent).not.toMatch(/\bAuto\b/);
  });

  it('shows Row_Actions only in the current row, each with a title and an svg icon (5.1 to 5.4, 5.7, 5.8)', () => {
    const spies = makeSpies();
    const { rerender } = render(<Harness spies={spies} current={2} />);
    items().forEach((li, i) => {
      expect(li.querySelectorAll('.sb-row__action')).toHaveLength(i === 2 ? 2 : 0);
    });
    const edit = button('Edit text of scene 3');
    const reset = button('Reset scene 3 to automatic');
    expect(edit.getAttribute('title')).toBe('Edit text');
    expect(reset.getAttribute('title')).toBe('Reset to automatic');
    expect(edit.querySelector('svg')).not.toBeNull();
    expect(reset.querySelector('svg')).not.toBeNull();
    // Reset after Edit.
    expect(edit.compareDocumentPosition(reset) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // A non-edited current row: Edit only, no Reset placeholder.
    rerender(<Harness spies={spies} current={0} />);
    expect(items()[0].querySelectorAll('.sb-row__action')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Reset scene/ })).toBeNull();
  });

  it('orders the focusable controls of the current row as select, chip, edit, reset (6.1)', () => {
    render(<Harness spies={makeSpies()} current={2} />);
    const order = focusables(items()[2]).map((el) => el.dataset.rowControl);
    expect(order).toEqual(['select', 'chip', 'edit', 'reset']);
  });

  it('keeps focus on a clicked row button and puts its chip and edit button next in Tab order (6.2)', () => {
    const spies = makeSpies();
    render(<Harness spies={spies} />);
    const row3 = rowButton(3);
    row3.focus();
    fireEvent.click(row3);
    expect(spies.onSelect).toHaveBeenCalledWith(2);
    expect(document.activeElement).toBe(rowButton(3));
    const all = focusables();
    const at = all.indexOf(rowButton(3));
    expect(all[at + 1]).toBe(screen.getByRole('combobox', { name: 'Template for scene 3' }));
    expect(all[at + 2]).toBe(button('Edit text of scene 3'));
  });

  it('moves focus from a vanished edit button to its row button without scrolling the list (6.3, 2.6)', () => {
    const spies = makeSpies();
    const { rerender } = render(<Harness spies={spies} current={0} />);
    const list = document.querySelector<HTMLElement>('ol.sb-list__rows');
    if (!list) throw new Error('no list');
    Object.defineProperty(list, 'scrollTop', { value: 37, writable: true, configurable: true });
    button('Edit text of scene 1').focus();

    rerender(<Harness spies={spies} current={2} />);
    expect(screen.queryByRole('button', { name: 'Edit text of scene 1' })).toBeNull();
    expect(document.activeElement).toBe(rowButton(1));
    expect(list.scrollTop).toBe(37);
  });

  it('moves focus from Reset to the same row edit button once the scene is no longer edited (6.4)', () => {
    const spies = makeSpies();
    render(<Harness spies={spies} current={2} />);
    const reset = button('Reset scene 3 to automatic');
    reset.focus();
    fireEvent.click(reset);
    expect(spies.onReset).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('button', { name: 'Reset scene 3 to automatic' })).toBeNull();
    expect(within(items()[2]).queryByText('Edited')).toBeNull();
    expect(document.activeElement).toBe(button('Edit text of scene 3'));
  });

  it('gives ArrowDown no list behaviour on a row button (6.5)', () => {
    const spies = makeSpies();
    render(<Harness spies={spies} />);
    const row1 = rowButton(1);
    row1.focus();
    fireEvent.keyDown(row1, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(row1);
    expect(spies.onSelect).not.toHaveBeenCalled();
  });

  it('opens no editor on a double-click on the text (7.14)', () => {
    const spies = makeSpies();
    render(<Harness spies={spies} />);
    const text = items()[0].querySelector('.sb-list__text');
    if (!text) throw new Error('no text');
    fireEvent.dblClick(text);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(spies.onEditStart).not.toHaveBeenCalled();
  });

  it.each(['Save', 'Cancel'] as const)(
    'returns focus to the edit button after %s on the current row (7.9)',
    (action) => {
      const spies = makeSpies();
      render(<Harness spies={spies} current={1} />);
      fireEvent.click(button('Edit text of scene 2'));
      const field = screen.getByRole('textbox', { name: 'Text of scene 2' });
      expect(document.activeElement).toBe(field);
      const name = action === 'Save' ? 'Save text of scene 2' : 'Cancel editing scene 2';
      const target = button(name);
      target.focus();
      fireEvent.click(target);
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
      expect(document.activeElement).toBe(button('Edit text of scene 2'));
    },
  );

  it.each(['Save', 'Cancel'] as const)(
    'returns focus to the row button after %s on a row that is no longer current (7.9)',
    (action) => {
      const spies = makeSpies();
      const { rerender } = render(<Harness spies={spies} current={0} />);
      fireEvent.click(button('Edit text of scene 1'));
      rerender(<Harness spies={spies} current={2} />);
      const name = action === 'Save' ? 'Save text of scene 1' : 'Cancel editing scene 1';
      const target = button(name);
      target.focus();
      fireEvent.click(target);
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
      expect(document.activeElement).toBe(rowButton(1));
    },
  );

  it('keeps an open editor with its draft and alert when another scene becomes current (8.1 to 8.4)', () => {
    const spies = makeSpies("Scene text can't be empty.");
    const { rerender } = render(<Harness spies={spies} current={0} />);
    fireEvent.click(button('Edit text of scene 1'));
    expect(items()[0].getAttribute('data-editing')).toBe('true');
    items()
      .slice(1)
      .forEach((li) => expect(li.getAttribute('data-editing')).toBeNull());
    fireEvent.change(screen.getByRole('textbox', { name: 'Text of scene 1' }), { target: { value: '   ' } });
    fireEvent.click(button('Save text of scene 1'));
    expect(screen.getByRole('alert').textContent).toBe("Scene text can't be empty.");
    expect(spies.onSaveText).toHaveBeenCalledTimes(1);

    rerender(<Harness spies={spies} current={2} />);
    const field = screen.getByRole('textbox', { name: 'Text of scene 1' }) as HTMLTextAreaElement;
    expect(field.value).toBe('   ');
    expect(screen.getByRole('alert').textContent).toBe("Scene text can't be empty.");
    expect(button('Save text of scene 1')).toBeTruthy();
    expect(button('Cancel editing scene 1')).toBeTruthy();
    expect(items()[0].getAttribute('data-editing')).toBe('true');
    // The new current row shows its Row_Actions.
    expect(button('Edit text of scene 3')).toBeTruthy();
    expect(button('Reset scene 3 to automatic')).toBeTruthy();

    fireEvent.click(button('Edit text of scene 3'));
    expect(screen.queryByRole('textbox', { name: 'Text of scene 1' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Text of scene 3' })).toBeTruthy();
    expect(items()[0].getAttribute('data-editing')).toBeNull();
    expect(items()[2].getAttribute('data-editing')).toBe('true');
    expect(spies.onSaveText).toHaveBeenCalledTimes(1);
  });

  it('disables every chip, action, and editor control while rendering, keeps the marker and row buttons, and re-enables after (2.4, 9.1 to 9.3)', () => {
    const spies = makeSpies();
    const { rerender } = render(<Harness spies={spies} current={0} />);
    fireEvent.click(button('Edit text of scene 1'));
    rerender(<Harness spies={spies} current={2} disabled />);

    const controls = (): HTMLElement[] => [
      ...screen.getAllByRole('combobox'),
      button('Edit text of scene 3'),
      button('Reset scene 3 to automatic'),
      screen.getByRole('textbox', { name: 'Text of scene 1' }),
      button('Save text of scene 1'),
      button('Cancel editing scene 1'),
    ];
    for (const el of controls()) expect((el as HTMLButtonElement).disabled).toBe(true);
    expect(within(items()[2]).getByText('Edited')).toBeTruthy();
    for (let n = 1; n <= scenes.length; n++) expect(rowButton(n).disabled).toBe(false);
    fireEvent.click(rowButton(4));
    expect(spies.onSelect).toHaveBeenCalledWith(3);

    rerender(<Harness spies={spies} current={2} disabled={false} />);
    for (const el of controls()) expect((el as HTMLButtonElement).disabled).toBe(false);
  });

  it('closes an open editor when the storyboard empties and does not reopen it (10.3)', () => {
    const spies = makeSpies();
    const empty: Storyboard = { ...storyboard, sceneCount: 0, scenes: [] };
    const { rerender } = render(<Harness spies={spies} current={0} />);
    fireEvent.click(button('Edit text of scene 1'));
    expect(spies.onEditingChange.mock.calls).toEqual([[false], [true]]);

    rerender(<Harness spies={spies} current={0} board={empty} />);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(spies.onEditingChange.mock.calls).toEqual([[false], [true], [false]]);

    rerender(<Harness spies={spies} current={0} board={storyboard} />);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    items().forEach((li) => expect(li.getAttribute('data-editing')).toBeNull());
    expect(spies.onEditingChange.mock.calls).toEqual([[false], [true], [false]]);
  });

  it('shows the empty message and 0 for the total and every template when empty (10.1, 10.2)', () => {
    const empty: Storyboard = { ...storyboard, sceneCount: 0, scenes: [] };
    render(<Harness spies={makeSpies()} board={empty} />);
    expect(screen.getByText('Scenes will be listed here, one per sentence.')).toBeTruthy();
    expect(screen.getByTestId('storyboard-total').textContent).toBe('0');
    for (const template of ['quote', 'timeline', 'big-number', 'keyword-highlight'] as const) {
      expect(screen.getByTestId(`storyboard-count-${template}`).querySelector('.sb-list__num')?.textContent).toBe('0');
    }
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('wraps the rows in a section named "Storyboard" containing an ol (12.8)', () => {
    render(<Harness spies={makeSpies()} />);
    const region = screen.getByRole('region', { name: 'Storyboard' });
    expect(region.tagName).toBe('SECTION');
    const ol = region.querySelector('ol');
    expect(ol).not.toBeNull();
    expect(ol?.querySelectorAll(':scope > li.sb-list__item')).toHaveLength(scenes.length);
  });
});
