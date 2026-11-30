import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { LayoutMode } from '../core/layoutMode.ts';
import type { PanelId } from '../core/panelState.ts';

export interface AppPanelProps {
  panel: PanelId;
  mode: LayoutMode;
  /** Whether this Panel is the Active_Panel (only affects `compact`). */
  active: boolean;
  /** Id of the Panel's visible heading; labels the region outside `compact`. */
  headingId: string;
  /** Id of the Panel's Tab_Bar tab; labels the tabpanel in `compact`. */
  tabId: string;
  /** `'panel'`: the section itself is the Scroll_Region. `'inner'`: a child scrolls. */
  scroll: 'panel' | 'inner';
  children?: ReactNode;
}

/**
 * One of the four Panels. In `compact` it is a tabpanel controlled by the
 * Tab_Bar; inactive Panels stay mounted (so scroll positions and editor state
 * survive) but get `inert` and `aria-hidden` (Requirements 5.3, 5.6). In the
 * other modes it is a region landmark labelled by its heading (Requirement 11.5).
 */
export function AppPanel({ panel, mode, active, headingId, tabId, scroll, children }: AppPanelProps) {
  const ref = useRef<HTMLElement>(null);
  const compact = mode === 'compact';
  const hidden = compact && !active;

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
      role={compact ? 'tabpanel' : undefined}
      id={compact ? `sb-panel-${panel}` : undefined}
      aria-labelledby={compact ? tabId : headingId}
      aria-hidden={hidden ? 'true' : undefined}
    >
      {children}
    </section>
  );
}

export default AppPanel;
