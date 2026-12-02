import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { PanelId, PanelView } from '../core/panelState.ts';

export interface AppPanelProps {
  panel: PanelId;
  /** From `panelView(panelState, panel)`: visibility, tabpanel role, and label source. */
  view: PanelView;
  /** Id of the Panel's visible heading; labels the Panel when `view.labelledBy` is `'heading'`. */
  headingId: string;
  /** `'panel'`: the section itself is the Scroll_Region. `'inner'`: a child scrolls. */
  scroll: 'panel' | 'inner';
  children?: ReactNode;
}

function labelId(panel: PanelId, view: PanelView, headingId: string): string {
  switch (view.labelledBy) {
    case 'tab':
      return `sb-tab-${panel}`;
    case 'side-tab':
      return `sb-side-tab-${panel}`;
    case 'heading':
      return headingId;
  }
}

/**
 * One of the four Panels. As a tabpanel (compact, and the medium side Panels)
 * it is labelled by its tab; hidden Panels stay mounted (so scroll positions
 * and editor state survive) but get `inert` and `aria-hidden` (Requirements
 * 5.3, 5.6, 7.5, 8.2). Otherwise it is a region landmark labelled by its
 * heading (Requirement 11.5).
 */
export function AppPanel({ panel, view, headingId, scroll, children }: AppPanelProps) {
  const ref = useRef<HTMLElement>(null);
  const { hidden, tabpanel } = view;

  // @types/react 18 has no `inert` prop, so set the attribute directly before paint.
  useLayoutEffect(() => {
    ref.current?.toggleAttribute('inert', hidden);
  }, [hidden]);

  const scrollPanel = scroll === 'panel';
  const className = `sb-panel sb-panel--${panel}${scrollPanel ? ' sb-scroll' : ''}`;

  return (
    <section
      ref={ref}
      data-panel={panel}
      className={className}
      data-scroll-region={scrollPanel ? '' : undefined}
      role={tabpanel ? 'tabpanel' : undefined}
      id={tabpanel ? `sb-panel-${panel}` : undefined}
      aria-labelledby={labelId(panel, view, headingId)}
      aria-hidden={hidden ? 'true' : undefined}
    >
      {children}
    </section>
  );
}

export default AppPanel;
