// Feature: scenebeat-presenter-mode, Property 92: Key map model
// For any key string (the table keys, `Escape`, `F5`, `Tab`, printable
// characters, and random strings), auto-repeat flag, combination of Control,
// Meta, Alt, and Shift, focus target (button or not), and surface kind,
// `mapPresenterKey` equals the reference model of the rule table: no command
// and no `preventDefault` with Control, Meta, or Alt; `F5` consumed without a
// command; `Tab` reveals without a command; `Escape` is `exit` with
// `preventDefault` on `overlay` and `pending` and no command on `fullscreen`;
// `Enter` and Space on a button give no command and no `preventDefault`; a
// repeated table key gives no command; a table key otherwise gives its command
// with `preventDefault`; Shift alone never changes the result; every other key
// gives no command and no `preventDefault`.
// **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  mapPresenterKey,
  type KeyDecision,
  type KeyInput,
  type NavigationCommand,
} from '../../src/core/presenterKeys';
import { keyInputArb } from './arbitraries';

// Navigation table written out independently of NEXT_KEYS / PREVIOUS_KEYS.
const TABLE: ReadonlyMap<string, NavigationCommand> = new Map<string, NavigationCommand>([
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
]);

function referenceModel(k: KeyInput): KeyDecision {
  const none: KeyDecision = { command: null, preventDefault: false, reveal: false };
  if (k.ctrlKey || k.metaKey || k.altKey) return none;
  if (k.key === 'F5') return { command: null, preventDefault: true, reveal: false };
  if (k.key === 'Tab') return { command: null, preventDefault: false, reveal: true };
  if (k.key === 'Escape') {
    return k.surface === 'fullscreen' ? none : { command: 'exit', preventDefault: true, reveal: false };
  }
  if (k.onButton && (k.key === 'Enter' || k.key === ' ')) return none;
  const command = TABLE.get(k.key);
  if (command === undefined) return none;
  if (k.repeat) return { command: null, preventDefault: true, reveal: false };
  return { command, preventDefault: true, reveal: false };
}

describe('Property 92: key map model', () => {
  it('matches the reference model of the rule table and ignores Shift', () => {
    fc.assert(
      fc.property(keyInputArb, (input) => {
        const decision = mapPresenterKey(input);
        expect(decision).toEqual(referenceModel(input));
        expect(mapPresenterKey({ ...input, shiftKey: !input.shiftKey })).toEqual(decision);
      }),
      { numRuns: 100 },
    );
  });
});
