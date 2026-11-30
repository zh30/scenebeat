// Unit tests for the Presenter_Mode Key_Map (src/core/presenterKeys.ts).
// Requirements 6.1 to 6.7, 7.5.
import { describe, expect, it } from 'vitest';
import {
  mapPresenterKey,
  NEXT_KEYS,
  PREVIOUS_KEYS,
  type KeyDecision,
  type KeyInput,
} from '../src/core/presenterKeys.ts';

function input(key: string, extra: Partial<KeyInput> = {}): KeyInput {
  return {
    key,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    onButton: false,
    surface: 'overlay',
    ...extra,
  };
}

const NONE: KeyDecision = { command: null, preventDefault: false, reveal: false };
const CONSUMED: KeyDecision = { command: null, preventDefault: true, reveal: false };

describe('mapPresenterKey', () => {
  it('lists the next and previous keys of criterion 6.1', () => {
    expect([...NEXT_KEYS]).toEqual(['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']);
    expect([...PREVIOUS_KEYS]).toEqual(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']);
  });

  it.each([
    ['ArrowRight', 'next'],
    ['ArrowDown', 'next'],
    ['PageDown', 'next'],
    [' ', 'next'],
    ['Enter', 'next'],
    ['ArrowLeft', 'previous'],
    ['ArrowUp', 'previous'],
    ['PageUp', 'previous'],
    ['Backspace', 'previous'],
    ['Home', 'first'],
    ['End', 'last'],
  ] as const)('maps %j to %s and prevents the default (6.1, 6.5)', (key, command) => {
    expect(mapPresenterKey(input(key))).toEqual({ command, preventDefault: true, reveal: false });
  });

  it.each(['a', 'b', 'F1', 'Shift', 'Delete', 'Unidentified'])(
    'maps the unlisted key %j to nothing (6.1)',
    (key) => {
      expect(mapPresenterKey(input(key))).toEqual(NONE);
    },
  );

  it('maps Shift+Space to next: Shift alone does not change the mapping (6.2)', () => {
    expect(mapPresenterKey(input(' ', { shiftKey: true }))).toEqual({
      command: 'next',
      preventDefault: true,
      reveal: false,
    });
  });

  it.each([
    ['ctrlKey', 'ArrowRight'],
    ['metaKey', 'ArrowLeft'],
    ['altKey', 'Home'],
    ['ctrlKey', 'F5'],
    ['metaKey', 'Escape'],
  ] as const)('leaves %s+%s to the browser (6.2)', (modifier, key) => {
    expect(mapPresenterKey(input(key, { [modifier]: true }))).toEqual(NONE);
  });

  it('maps Ctrl+ArrowRight to nothing (6.2)', () => {
    expect(mapPresenterKey(input('ArrowRight', { ctrlKey: true }))).toEqual(NONE);
  });

  it('consumes F5, Shift+F5, and a repeated F5 without a command (6.7)', () => {
    expect(mapPresenterKey(input('F5'))).toEqual(CONSUMED);
    expect(mapPresenterKey(input('F5', { shiftKey: true }))).toEqual(CONSUMED);
    expect(mapPresenterKey(input('F5', { repeat: true }))).toEqual(CONSUMED);
  });

  it('reveals the controls on Tab and Shift+Tab without blocking focus moves (7.5)', () => {
    const reveal: KeyDecision = { command: null, preventDefault: false, reveal: true };
    expect(mapPresenterKey(input('Tab'))).toEqual(reveal);
    expect(mapPresenterKey(input('Tab', { shiftKey: true }))).toEqual(reveal);
    expect(mapPresenterKey(input('Tab', { onButton: true }))).toEqual(reveal);
  });

  it('maps Escape to exit on the Overlay_Surface and while fullscreen is pending (6.6)', () => {
    const exit: KeyDecision = { command: 'exit', preventDefault: true, reveal: false };
    expect(mapPresenterKey(input('Escape', { surface: 'overlay' }))).toEqual(exit);
    expect(mapPresenterKey(input('Escape', { surface: 'pending' }))).toEqual(exit);
  });

  it('leaves Escape to the browser on the Fullscreen_Surface (6.6)', () => {
    expect(mapPresenterKey(input('Escape', { surface: 'fullscreen' }))).toEqual(NONE);
  });

  it('maps Enter and Space on a focused button to nothing so the button activates (6.4)', () => {
    expect(mapPresenterKey(input('Enter', { onButton: true }))).toEqual(NONE);
    expect(mapPresenterKey(input(' ', { onButton: true }))).toEqual(NONE);
  });

  it('still navigates with other keys while a button has focus (6.4)', () => {
    expect(mapPresenterKey(input('ArrowRight', { onButton: true }))).toEqual({
      command: 'next',
      preventDefault: true,
      reveal: false,
    });
  });

  it('maps a repeated PageDown to no command but prevents the default (6.3)', () => {
    expect(mapPresenterKey(input('PageDown', { repeat: true }))).toEqual(CONSUMED);
  });

  it.each([...NEXT_KEYS, ...PREVIOUS_KEYS, 'Home', 'End'])(
    'maps a repeated %j to no command (6.3)',
    (key) => {
      expect(mapPresenterKey(input(key, { repeat: true }))).toEqual(CONSUMED);
    },
  );

  it('leaves a repeated unlisted key alone (6.1)', () => {
    expect(mapPresenterKey(input('a', { repeat: true }))).toEqual(NONE);
  });

  it('maps navigation keys the same on every surface kind (6.1)', () => {
    for (const surface of ['pending', 'fullscreen', 'overlay'] as const) {
      expect(mapPresenterKey(input('End', { surface })).command).toBe('last');
    }
  });
});
