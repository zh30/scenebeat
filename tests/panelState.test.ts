import { describe, expect, it } from 'vitest';
import {
  downloadTabBadge,
  downloadVisible,
  initialPanelState,
  panelReducer,
  type PanelState,
} from '../src/core/panelState.ts';

function state(overrides: Partial<PanelState> = {}): PanelState {
  return { mode: 'compact', active: 'preview', newResult: false, ...overrides };
}

describe('initialPanelState', () => {
  it('starts on Transcript for an empty or blank transcript', () => {
    expect(initialPanelState('compact', '  \n')).toEqual({
      mode: 'compact',
      active: 'transcript',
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
    expect(next).toEqual(state({ active: 'transcript' }));
  });

  it('launch-applied load-sample activates Preview', () => {
    const s = state({ active: 'scenes' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'load-sample' })).toEqual(
      state({ active: 'preview' }),
    );
  });

  it('launch-applied share activates Preview', () => {
    const s = state({ active: 'transcript' });
    expect(panelReducer(s, { type: 'launch-applied', intent: 'share' })).toEqual(
      state({ active: 'preview' }),
    );
  });

  it('scene-selected leaves the state unchanged', () => {
    const s = state({ active: 'scenes' });
    expect(panelReducer(s, { type: 'scene-selected' })).toBe(s);
  });

  it('focus-entered sets active to the panel', () => {
    const next = panelReducer(state(), { type: 'focus-entered', panel: 'transcript' });
    expect(next).toEqual(state({ active: 'transcript' }));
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
    expect(next).toEqual({ mode: 'compact', active: 'scenes', newResult: false });
  });

  it('layout-changed to compact without a focused panel keeps active', () => {
    const s = state({ mode: 'medium', active: 'scenes' });
    const next = panelReducer(s, { type: 'layout-changed', mode: 'compact', focusedPanel: null });
    expect(next).toEqual({ mode: 'compact', active: 'scenes', newResult: false });
  });

  it('layout-changed to a non-compact mode keeps active even with a focused panel', () => {
    const s = state({ mode: 'compact', active: 'scenes' });
    const next = panelReducer(s, {
      type: 'layout-changed',
      mode: 'wide',
      focusedPanel: 'transcript',
    });
    expect(next).toEqual({ mode: 'wide', active: 'scenes', newResult: false });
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
      newResult: false,
    });
  });

  it('is cleared by layout-changed to medium', () => {
    const s = state({ mode: 'compact', active: 'preview', newResult: true });
    expect(
      panelReducer(s, { type: 'layout-changed', mode: 'medium', focusedPanel: null }),
    ).toEqual({ mode: 'medium', active: 'preview', newResult: false });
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
    const s = state({ active: 'transcript' });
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
