import { describe, expect, it } from 'vitest';
import {
  downloadTabBadge,
  downloadVisible,
  focusReturnPanel,
  initialPanelState,
  panelReducer,
  panelView,
  visiblePanels,
  type PanelId,
  type PanelState,
} from '../src/core/panelState.ts';

function state(overrides: Partial<PanelState> = {}): PanelState {
  return { mode: 'compact', active: 'preview', side: 'scenes', newResult: false, ...overrides };
}

describe('initialPanelState', () => {
  it('starts on Transcript for an empty or blank transcript', () => {
    expect(initialPanelState('compact', '  \n')).toEqual({
      mode: 'compact',
      active: 'transcript',
      side: 'transcript',
      newResult: false,
    });
  });

  it('starts on Preview when there is a transcript', () => {
    expect(initialPanelState('wide', 'Hello.').active).toBe('preview');
  });
});

describe('panelReducer transitions table', () => {
  it('tab-activated sets active to the panel', () => {
    const next = panelReducer(state(), { type: 'tab-activated', panel: 'scenes' });
    expect(next).toEqual(state({ active: 'scenes' }));
  });

  it('launch-applied new-transcript activates Transcript', () => {
    const next = panelReducer(state(), { type: 'launch-applied', intent: 'new-transcript' });
    expect(next).toEqual(state({ active: 'transcript', side: 'transcript' }));
  });

  it('launch-applied load-sample activates Preview', () => {
    const s = state({ active: 'scenes' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'load-sample' })).toEqual(
      state({ active: 'preview' }),
    );
  });

  it('launch-applied share activates Preview', () => {
    const s = state({ active: 'transcript', side: 'transcript' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'share' })).toEqual(
      state({ active: 'preview', side: 'scenes' }),
    );
  });

  it('scene-selected leaves the state unchanged', () => {
    const s = state({ active: 'scenes' });
    expect(panelReducer(s, { type: 'scene-selected' })).toBe(s);
  });

  it('focus-entered sets active to the panel', () => {
    const next = panelReducer(state(), { type: 'focus-entered', panel: 'transcript' });
    expect(next).toEqual(state({ active: 'transcript', side: 'transcript' }));
  });

  it('render-progress leaves the state unchanged', () => {
    const s = state({ active: 'scenes' });
    expect(panelReducer(s, { type: 'render-progress' })).toBe(s);
  });

  it('render-ended sets newResult when Download is hidden', () => {
    const next = panelReducer(state(), { type: 'render-ended' });
    expect(next).toEqual(state({ newResult: true }));
  });

  it('layout-changed to compact with a focused panel activates that panel', () => {
    const s = state({ mode: 'wide', active: 'preview' });
    const next = panelReducer(s, {
      type: 'layout-changed',
      mode: 'compact',
      focusedPanel: 'scenes',
    });
    expect(next).toEqual({ mode: 'compact', active: 'scenes', side: 'scenes', newResult: false });
  });

  it('layout-changed to compact without a focused panel keeps active', () => {
    const s = state({ mode: 'medium', active: 'scenes' });
    const next = panelReducer(s, { type: 'layout-changed', mode: 'compact', focusedPanel: null });
    expect(next).toEqual({ mode: 'compact', active: 'scenes', side: 'scenes', newResult: false });
  });

  it('layout-changed to a non-compact mode keeps active even with a focused panel', () => {
    const s = state({ mode: 'compact', active: 'scenes' });
    const next = panelReducer(s, {
      type: 'layout-changed',
      mode: 'wide',
      focusedPanel: 'transcript',
    });
    expect(next).toEqual({ mode: 'wide', active: 'scenes', side: 'scenes', newResult: false });
  });
});

describe('New result marker', () => {
  it('is set by render-ended while Download is hidden in compact', () => {
    const s = state({ mode: 'compact', active: 'scenes' });
    expect(downloadVisible(s)).toBe(false);
    expect(panelReducer(s, { type: 'render-ended' }).newResult).toBe(true);
  });

  it('is not set by render-ended when Download is active in compact', () => {
    const s = state({ mode: 'compact', active: 'download' });
    expect(panelReducer(s, { type: 'render-ended' }).newResult).toBe(false);
  });

  it('is not set by render-ended in wide', () => {
    const s = state({ mode: 'wide', active: 'preview' });
    const next = panelReducer(s, { type: 'render-ended' });
    expect(next.newResult).toBe(false);
    expect(next).toBe(s);
  });

  it('is not set by render-ended in medium', () => {
    const s = state({ mode: 'medium', active: 'scenes' });
    const next = panelReducer(s, { type: 'render-ended' });
    expect(next.newResult).toBe(false);
    expect(next).toBe(s);
  });

  it('is cleared by tab-activated download', () => {
    const s = state({ mode: 'compact', active: 'preview', newResult: true });
    expect(panelReducer(s, { type: 'tab-activated', panel: 'download' })).toEqual({
      mode: 'compact',
      active: 'download',
      side: 'scenes',
      newResult: false,
    });
  });

  it('is cleared by layout-changed to medium', () => {
    const s = state({ mode: 'compact', active: 'preview', newResult: true });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: null }),
    ).toEqual({ mode: 'medium', active: 'preview', side: 'scenes', newResult: false });
  });

  it('stays set when switching to another hidden-Download tab', () => {
    const s = state({ mode: 'compact', active: 'preview', newResult: true });
    expect(panelReducer(s, { type: 'tab-activated', panel: 'scenes' }).newResult).toBe(true);
  });
});

describe('downloadTabBadge', () => {
  it('shows the percent while Download is hidden', () => {
    const s = state({ mode: 'compact', active: 'preview' });
    expect(downloadTabBadge(s, 42)).toEqual({ percent: 42, newResult: false });
  });

  it('hides the percent while Download is active in compact', () => {
    const s = state({ mode: 'compact', active: 'download' });
    expect(downloadTabBadge(s, 42)).toEqual({ percent: null, newResult: false });
  });

  it('hides the percent in wide and medium, where Download is always visible', () => {
    expect(downloadTabBadge(state({ mode: 'wide' }), 10).percent).toBeNull();
    expect(downloadTabBadge(state({ mode: 'medium' }), 10).percent).toBeNull();
  });

  it('shows no percent when not rendering and reports the marker', () => {
    const s = state({ mode: 'compact', active: 'scenes', newResult: true });
    expect(downloadTabBadge(s, null)).toEqual({ percent: null, newResult: true });
  });
});

describe('unchanged events return the same object', () => {
  it('returns s for a tab-activated on the already-active panel', () => {
    const s = state({ active: 'scenes' });
    expect(panelReducer(s, { type: 'tab-activated', panel: 'scenes' })).toBe(s);
  });

  it('returns s for a focus-entered on the already-active panel', () => {
    const s = state({ active: 'transcript', side: 'transcript' });
    expect(panelReducer(s, { type: 'focus-entered', panel: 'transcript' })).toBe(s);
  });

  it('returns s for layout-changed to the same mode with no focused panel', () => {
    const s = state({ mode: 'medium', active: 'preview' });
    expect(panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: null })).toBe(s);
  });

  it('returns s for render-ended when the marker is already set', () => {
    const s = state({ mode: 'compact', active: 'preview', newResult: true });
    expect(panelReducer(s, { type: 'render-ended' })).toBe(s);
  });

  it('returns s for launch-applied that targets the already-active panel', () => {
    const s = state({ active: 'preview' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'share' })).toBe(s);
  });
});

describe('Side_View', () => {
  it('starts on Transcript for an empty transcript', () => {
    expect(initialPanelState('medium', '').side).toBe('transcript');
  });

  it('starts on Transcript for a whitespace-only transcript', () => {
    expect(initialPanelState('medium', ' \t\n ').side).toBe('transcript');
  });

  it('starts on Scenes for a non-empty transcript', () => {
    expect(initialPanelState('medium', 'Hello.').side).toBe('scenes');
  });

  for (const mode of ['wide', 'medium', 'compact'] as const) {
    it(`side-chosen sets side and active in ${mode}`, () => {
      const s = state({ mode, active: 'preview', side: 'scenes' });
      expect(panelReducer(s, { type: 'side-chosen', panel: 'transcript' })).toEqual(
        state({ mode, active: 'transcript', side: 'transcript' }),
      );
      const t = state({ mode, active: 'download', side: 'transcript' });
      expect(panelReducer(t, { type: 'side-chosen', panel: 'scenes' })).toEqual(
        state({ mode, active: 'scenes', side: 'scenes' }),
      );
    });
  }

  it('side-chosen on the current side and active panel returns the same object', () => {
    const s = state({ mode: 'medium', active: 'scenes', side: 'scenes' });
    expect(panelReducer(s, { type: 'side-chosen', panel: 'scenes' })).toBe(s);
  });

  it('side-chosen in compact keeps the marker while Download stays hidden', () => {
    const s = state({ mode: 'compact', active: 'preview', newResult: true });
    expect(panelReducer(s, { type: 'side-chosen', panel: 'transcript' }).newResult).toBe(true);
  });

  it('launch-applied new-transcript sets side to Transcript', () => {
    const s = state({ mode: 'medium', side: 'scenes' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'new-transcript' }).side).toBe(
      'transcript',
    );
  });

  it('launch-applied load-sample sets side to Scenes', () => {
    const s = state({ mode: 'medium', active: 'transcript', side: 'transcript' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'load-sample' }).side).toBe('scenes');
  });

  it('launch-applied share sets side to Scenes', () => {
    const s = state({ mode: 'medium', active: 'transcript', side: 'transcript' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'share' }).side).toBe('scenes');
  });

  it('tab-activated and focus-entered on preview or download keep side', () => {
    const s = state({ mode: 'medium', active: 'transcript', side: 'transcript' });
    expect(panelReducer(s, { type: 'tab-activated', panel: 'download' }).side).toBe('transcript');
    expect(panelReducer(s, { type: 'focus-entered', panel: 'preview' }).side).toBe('transcript');
  });

  it('scene-selected, render-progress, and render-ended keep side', () => {
    const s = state({ mode: 'medium', side: 'transcript' });
    expect(panelReducer(s, { type: 'scene-selected' }).side).toBe('transcript');
    expect(panelReducer(s, { type: 'render-progress' }).side).toBe('transcript');
    expect(panelReducer(s, { type: 'render-ended' }).side).toBe('transcript');
  });

  it('layout-changed to medium with focus in the Transcript_Panel shows Transcript', () => {
    const s = state({ mode: 'wide', active: 'preview', side: 'scenes' });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: 'transcript' }),
    ).toEqual(state({ mode: 'medium', active: 'preview', side: 'transcript' }));
  });

  it('layout-changed to medium with focus in the Scenes_Panel shows Scenes', () => {
    const s = state({ mode: 'compact', active: 'scenes', side: 'transcript' });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: 'scenes' }),
    ).toEqual(state({ mode: 'medium', active: 'scenes', side: 'scenes' }));
  });

  it('layout-changed to medium with focus in the Preview_Panel keeps side', () => {
    const s = state({ mode: 'wide', active: 'transcript', side: 'transcript' });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: 'preview' }),
    ).toEqual(state({ mode: 'medium', active: 'transcript', side: 'transcript' }));
  });

  it('layout-changed to medium with no focused panel keeps side', () => {
    const s = state({ mode: 'wide', active: 'preview', side: 'transcript' });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: null }),
    ).toEqual(state({ mode: 'medium', active: 'preview', side: 'transcript' }));
  });

  it('layout-changed to wide or compact with a focused side panel keeps side', () => {
    const s = state({ mode: 'medium', active: 'preview', side: 'scenes' });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'wide', focusedPanel: 'transcript' }).side,
    ).toBe('scenes');
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'compact', focusedPanel: 'transcript' }),
    ).toEqual(state({ mode: 'compact', active: 'transcript', side: 'scenes' }));
  });
});

describe('visiblePanels', () => {
  it('shows all four panels in wide', () => {
    expect(visiblePanels(state({ mode: 'wide', active: 'scenes', side: 'transcript' }))).toEqual([
      'transcript',
      'preview',
      'scenes',
      'download',
    ]);
  });

  it('shows the side panel, Preview, and Download in medium, in PANELS order', () => {
    expect(visiblePanels(state({ mode: 'medium', side: 'transcript' }))).toEqual([
      'transcript',
      'preview',
      'download',
    ]);
    expect(visiblePanels(state({ mode: 'medium', active: 'transcript', side: 'scenes' }))).toEqual(
      ['preview', 'scenes', 'download'],
    );
  });

  it('shows only the active panel in compact', () => {
    expect(visiblePanels(state({ mode: 'compact', active: 'download', side: 'scenes' }))).toEqual([
      'download',
    ]);
  });
});

describe('panelView', () => {
  const panels: readonly PanelId[] = ['transcript', 'preview', 'scenes', 'download'];

  it('in wide every panel is a visible region labelled by its heading', () => {
    const s = state({ mode: 'wide', active: 'scenes', side: 'transcript' });
    for (const panel of panels) {
      expect(panelView(s, panel)).toEqual({ hidden: false, tabpanel: false, labelledBy: 'heading' });
    }
  });

  it('in medium the side panels are tabpanels labelled by the switch and only the side view shows', () => {
    const s = state({ mode: 'medium', active: 'preview', side: 'scenes' });
    expect(panelView(s, 'transcript')).toEqual({
      hidden: true,
      tabpanel: true,
      labelledBy: 'side-tab',
    });
    expect(panelView(s, 'scenes')).toEqual({ hidden: false, tabpanel: true, labelledBy: 'side-tab' });
    expect(panelView(s, 'preview')).toEqual({ hidden: false, tabpanel: false, labelledBy: 'heading' });
    expect(panelView(s, 'download')).toEqual({
      hidden: false,
      tabpanel: false,
      labelledBy: 'heading',
    });
  });

  it('in compact every panel is a tabpanel labelled by its tab and only the active one shows', () => {
    const s = state({ mode: 'compact', active: 'download', side: 'transcript' });
    for (const panel of panels) {
      expect(panelView(s, panel)).toEqual({
        hidden: panel !== 'download',
        tabpanel: true,
        labelledBy: 'tab',
      });
    }
  });
});

describe('focusReturnPanel', () => {
  it('is the Side_View in medium', () => {
    expect(focusReturnPanel(state({ mode: 'medium', active: 'download', side: 'transcript' }))).toBe(
      'transcript',
    );
  });

  it('is the active panel in wide and compact', () => {
    expect(focusReturnPanel(state({ mode: 'wide', active: 'download', side: 'transcript' }))).toBe(
      'download',
    );
    expect(focusReturnPanel(state({ mode: 'compact', active: 'preview', side: 'transcript' }))).toBe(
      'preview',
    );
  });
});

describe('downloadVisible results are unchanged', () => {
  it('is true in wide and medium for every active panel and side', () => {
    for (const mode of ['wide', 'medium'] as const) {
      for (const active of ['transcript', 'preview', 'scenes', 'download'] as const) {
        for (const side of ['transcript', 'scenes'] as const) {
          expect(downloadVisible(state({ mode, active, side }))).toBe(true);
        }
      }
    }
  });

  it('is true in compact only when Download is active', () => {
    for (const active of ['transcript', 'preview', 'scenes', 'download'] as const) {
      expect(downloadVisible(state({ mode: 'compact', active }))).toBe(active === 'download');
    }
  });
});
