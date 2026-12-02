// Feature: scenebeat-compact-layout, Property 120: Panel visibility
// **Validates: Requirements 7.5, 7.6, 8.2, 9.11, 10.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  downloadVisible,
  focusReturnPanel,
  panelView,
  visiblePanels,
  type PanelId,
  type PanelState,
} from '../../src/core/panelState.ts';
import { panelStateArb } from './arbitraries.ts';

const ORDER: PanelId[] = ['transcript', 'preview', 'scenes', 'download'];

/** Reference visible set, written from the property text. */
function expectedVisible(s: PanelState): PanelId[] {
  if (s.mode === 'wide') return ['transcript', 'preview', 'scenes', 'download'];
  if (s.mode === 'compact') return [s.active];
  // medium: the side Panel, Preview, and Download, in PANELS order
  return s.side === 'transcript'
    ? ['transcript', 'preview', 'download']
    : ['preview', 'scenes', 'download'];
}

function expectedTabpanel(s: PanelState, p: PanelId): boolean {
  if (s.mode === 'compact') return true;
  return s.mode === 'medium' && (p === 'transcript' || p === 'scenes');
}

function expectedLabelledBy(s: PanelState, p: PanelId): 'tab' | 'side-tab' | 'heading' {
  if (s.mode === 'compact') return 'tab';
  if (s.mode === 'medium' && (p === 'transcript' || p === 'scenes')) return 'side-tab';
  return 'heading';
}

describe('Property 120: Panel visibility', () => {
  it('visiblePanels, panelView, downloadVisible, and focusReturnPanel match the reference', () => {
    fc.assert(
      fc.property(panelStateArb, (s) => {
        const visible = expectedVisible(s);
        expect([...visiblePanels(s)]).toEqual(visible);

        for (const p of ORDER) {
          expect(panelView(s, p)).toEqual({
            hidden: !visible.includes(p),
            tabpanel: expectedTabpanel(s, p),
            labelledBy: expectedLabelledBy(s, p),
          });
        }

        expect(downloadVisible(s)).toBe(visible.includes('download'));

        const focus = focusReturnPanel(s);
        expect(visible).toContain(focus);
        expect(focus).toBe(s.mode === 'medium' ? s.side : s.active);
      }),
      { numRuns: 100 },
    );
  });
});
