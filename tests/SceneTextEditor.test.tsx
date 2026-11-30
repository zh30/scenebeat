import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SceneTextEditor, type SceneTextEditorProps } from '../src/components/SceneTextEditor';
import { EMPTY_TEXT_MESSAGE } from '../src/core/overrides';

const TEXT = 'Revenue grew 45% last year.';

function setup(props: Partial<SceneTextEditorProps> = {}) {
  const handlers = {
    onSave: vi.fn<(raw: string) => string | null>(() => null),
    onClose: vi.fn(),
  };
  // The component renders a fragment; the parent normally wraps it in `.sb-editor`.
  render(
    <div className="sb-editor">
      <SceneTextEditor sceneNumber={3} initialText={TEXT} disabled={false} {...handlers} {...props} />
    </div>,
  );
  return handlers;
}

const field = () => screen.getByRole('textbox', { name: 'Text of scene 3' }) as HTMLTextAreaElement;
const saveButton = () => screen.getByRole('button', { name: 'Save text of scene 3' }) as HTMLButtonElement;
const cancelButton = () => screen.getByRole('button', { name: 'Cancel editing scene 3' }) as HTMLButtonElement;

describe('SceneTextEditor', () => {
  it('has one field, Save, and Cancel with their accessible names and visible text', () => {
    setup();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(saveButton().textContent).toBe('Save');
    expect(cancelButton().textContent).toBe('Cancel');
  });

  it('opens prefilled, focused, with the whole text selected', () => {
    setup();
    const el = field();
    expect(el.value).toBe(TEXT);
    expect(document.activeElement).toBe(el);
    expect(el.selectionStart).toBe(0);
    expect(el.selectionEnd).toBe(TEXT.length);
  });

  it('saves the draft with the Save button and closes', () => {
    const h = setup();
    fireEvent.change(field(), { target: { value: 'Revenue grew 46%.' } });
    fireEvent.click(saveButton());
    expect(h.onSave).toHaveBeenCalledWith('Revenue grew 46%.');
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('saves on Enter', () => {
    const h = setup();
    fireEvent.change(field(), { target: { value: 'New text.' } });
    const notPrevented = fireEvent.keyDown(field(), { key: 'Enter' });
    expect(notPrevented).toBe(false);
    expect(h.onSave).toHaveBeenCalledWith('New text.');
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('cancels on Escape without saving', () => {
    const h = setup();
    fireEvent.change(field(), { target: { value: 'Discarded.' } });
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(h.onSave).not.toHaveBeenCalled();
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('cancels with the Cancel button without saving', () => {
    const h = setup();
    fireEvent.change(field(), { target: { value: 'Discarded.' } });
    fireEvent.click(cancelButton());
    expect(h.onSave).not.toHaveBeenCalled();
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('Shift+Enter neither saves nor inserts a line break', () => {
    const h = setup();
    const notPrevented = fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true });
    // The default action (inserting a line break) is prevented.
    expect(notPrevented).toBe(false);
    expect(h.onSave).not.toHaveBeenCalled();
    expect(h.onClose).not.toHaveBeenCalled();
    expect(field().value).toBe(TEXT);
  });

  it('ignores Enter and Escape during an IME composition', () => {
    const h = setup();
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field(), { key: 'Escape', isComposing: true });
    fireEvent.keyDown(field(), { key: 'Enter', keyCode: 229 });
    expect(h.onSave).not.toHaveBeenCalled();
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('keeps the draft and shows the error when the save is rejected; typing clears it', () => {
    const h = setup({ onSave: vi.fn(() => EMPTY_TEXT_MESSAGE) });
    expect(field().getAttribute('aria-invalid')).toBeNull();
    fireEvent.change(field(), { target: { value: '   ' } });
    fireEvent.click(saveButton());

    expect(h.onClose).not.toHaveBeenCalled();
    expect(field().value).toBe('   ');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe("Scene text can't be empty.");
    // The message sits directly below the field.
    expect(field().nextElementSibling).toBe(alert);

    fireEvent.change(field(), { target: { value: 'Fixed.' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().getAttribute('aria-invalid')).toBeNull();
  });

  it('shows the default message when the save returns an empty string', () => {
    setup({ onSave: vi.fn(() => '') });
    fireEvent.click(saveButton());
    expect(screen.getByRole('alert').textContent).toBe("Scene text can't be empty.");
  });

  it('disables the field and both buttons when disabled', () => {
    setup({ disabled: true });
    expect(field().disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
    expect(cancelButton().disabled).toBe(true);
  });

  it('calls onReveal with the field on mount and with the alert on a validation error', () => {
    const onReveal = vi.fn<(el: HTMLElement) => void>();
    setup({ onReveal, onSave: vi.fn(() => EMPTY_TEXT_MESSAGE) });
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal).toHaveBeenLastCalledWith(field());

    fireEvent.change(field(), { target: { value: '   ' } });
    fireEvent.click(saveButton());
    expect(onReveal).toHaveBeenCalledTimes(2);
    expect(onReveal).toHaveBeenLastCalledWith(screen.getByRole('alert'));

    // A second failed save reveals the message again.
    fireEvent.click(saveButton());
    expect(onReveal).toHaveBeenCalledTimes(3);
    expect(onReveal).toHaveBeenLastCalledWith(screen.getByRole('alert'));
  });
});
