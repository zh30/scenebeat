// Unit tests for the Help_Gate (src/core/helpGate.ts).
// Requirements 1.7, 3.1, 3.5, 3.6, 3.9

import { describe, expect, it } from 'vitest';
import {
  INITIAL_HELP_GATE,
  helpGateStep,
  helpGateView,
  type HelpGateEvent,
  type HelpGateState,
} from '../src/core/helpGate';

function state(partial: Partial<HelpGateState> = {}): HelpGateState {
  return { ...INITIAL_HELP_GATE, ...partial };
}

function run(events: HelpGateEvent[], from: HelpGateState = INITIAL_HELP_GATE): HelpGateState {
  return events.reduce(helpGateStep, from);
}

describe('INITIAL_HELP_GATE', () => {
  it('has every flag off and no user closes', () => {
    expect(INITIAL_HELP_GATE).toEqual({ help: false, confirm: false, presenting: false, userCloses: 0 });
  });
});

describe('open-help', () => {
  it('opens the Help_Dialog when nothing else is open', () => {
    expect(helpGateStep(INITIAL_HELP_GATE, { type: 'open-help' })).toEqual(state({ help: true }));
  });

  it('returns the same state while a confirmation is open', () => {
    const s = state({ confirm: true });
    expect(helpGateStep(s, { type: 'open-help' })).toBe(s);
  });

  it('returns the same state while presenting', () => {
    const s = state({ presenting: true });
    expect(helpGateStep(s, { type: 'open-help' })).toBe(s);
  });

  it('returns the same state when already open', () => {
    const s = state({ help: true });
    expect(helpGateStep(s, { type: 'open-help' })).toBe(s);
  });
});

describe('close-help', () => {
  it('closes the Help_Dialog and counts one user close', () => {
    expect(helpGateStep(state({ help: true, userCloses: 2 }), { type: 'close-help' })).toEqual(
      state({ help: false, userCloses: 3 }),
    );
  });

  it('returns the same state when the Help_Dialog is closed', () => {
    const s = state({ userCloses: 1 });
    expect(helpGateStep(s, { type: 'close-help' })).toBe(s);
  });
});

describe('confirm-opened', () => {
  it('opens the confirmation and closes help without a user close', () => {
    expect(helpGateStep(state({ help: true, userCloses: 1 }), { type: 'confirm-opened' })).toEqual(
      state({ confirm: true, userCloses: 1 }),
    );
  });

  it('opens the confirmation from the idle state', () => {
    expect(helpGateStep(INITIAL_HELP_GATE, { type: 'confirm-opened' })).toEqual(state({ confirm: true }));
  });

  it('is ignored while presenting', () => {
    const s = state({ presenting: true });
    expect(helpGateStep(s, { type: 'confirm-opened' })).toBe(s);
  });

  it('returns the same state when the confirmation is already open', () => {
    const s = state({ confirm: true });
    expect(helpGateStep(s, { type: 'confirm-opened' })).toBe(s);
  });
});

describe('confirm-closed', () => {
  it('closes the confirmation', () => {
    expect(helpGateStep(state({ confirm: true }), { type: 'confirm-closed' })).toEqual(INITIAL_HELP_GATE);
  });

  it('returns the same state when no confirmation is open', () => {
    expect(helpGateStep(INITIAL_HELP_GATE, { type: 'confirm-closed' })).toBe(INITIAL_HELP_GATE);
  });
});

describe('presenter-opened', () => {
  it('starts presenting and closes help without a user close', () => {
    expect(helpGateStep(state({ help: true }), { type: 'presenter-opened' })).toEqual(
      state({ presenting: true }),
    );
  });

  it('starts presenting from the idle state', () => {
    expect(helpGateStep(INITIAL_HELP_GATE, { type: 'presenter-opened' })).toEqual(state({ presenting: true }));
  });

  it('is ignored while a confirmation is open', () => {
    const s = state({ confirm: true });
    expect(helpGateStep(s, { type: 'presenter-opened' })).toBe(s);
  });

  it('returns the same state when already presenting', () => {
    const s = state({ presenting: true });
    expect(helpGateStep(s, { type: 'presenter-opened' })).toBe(s);
  });
});

describe('presenter-closed', () => {
  it('stops presenting', () => {
    expect(helpGateStep(state({ presenting: true }), { type: 'presenter-closed' })).toEqual(INITIAL_HELP_GATE);
  });

  it('returns the same state when not presenting', () => {
    expect(helpGateStep(INITIAL_HELP_GATE, { type: 'presenter-closed' })).toBe(INITIAL_HELP_GATE);
  });

  it('allows the Help_Dialog to open afterwards', () => {
    expect(run([{ type: 'presenter-opened' }, { type: 'presenter-closed' }, { type: 'open-help' }])).toEqual(
      state({ help: true }),
    );
  });
});

describe('sync', () => {
  it('returns the same state when the flags already match', () => {
    const s = state({ help: true });
    expect(helpGateStep(s, { type: 'sync', confirm: false, presenting: false })).toBe(s);
  });

  it('applies confirm before presenter: both opening leaves only the confirmation', () => {
    expect(helpGateStep(state({ help: true }), { type: 'sync', confirm: true, presenting: true })).toEqual(
      state({ confirm: true }),
    );
  });

  it('closes the confirmation first, so presenting can then open', () => {
    expect(helpGateStep(state({ confirm: true }), { type: 'sync', confirm: false, presenting: true })).toEqual(
      state({ presenting: true }),
    );
  });

  it('ignores an opening confirmation while presenting stays on', () => {
    const s = state({ presenting: true });
    expect(helpGateStep(s, { type: 'sync', confirm: true, presenting: true })).toBe(s);
  });

  it('closes presenting and then opens the confirmation when presenting turns off', () => {
    // confirm is applied first (ignored while presenting), then presenter-closed.
    expect(helpGateStep(state({ presenting: true }), { type: 'sync', confirm: true, presenting: false })).toEqual(
      INITIAL_HELP_GATE,
    );
  });

  it('closes help without a user close when a confirmation appears', () => {
    expect(
      helpGateStep(state({ help: true, userCloses: 4 }), { type: 'sync', confirm: true, presenting: false }),
    ).toEqual(state({ confirm: true, userCloses: 4 }));
  });
});

describe('helpGateView', () => {
  const flags = [false, true];
  for (const help of flags) {
    for (const confirm of flags) {
      for (const presenting of flags) {
        it(`help=${help} confirm=${confirm} presenting=${presenting}`, () => {
          const view = helpGateView(state({ help, confirm, presenting }));
          expect(view).toEqual({
            buttonShown: !presenting,
            buttonEnabled: !presenting,
            dialogOpen: help && !confirm && !presenting,
          });
        });
      }
    }
  }
});
