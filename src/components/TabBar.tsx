import { useRef, type KeyboardEvent } from 'react';
import { PANELS, TAB_LABELS, type DownloadTabBadge, type PanelId } from '../core/panelState.ts';
import { PanelIcon } from './icons.tsx';

export interface TabBarProps {
  active: PanelId;
  onActivate: (panel: PanelId) => void;
  badge: DownloadTabBadge;
}

/**
 * Bottom tab bar for the compact layout. Each tab shows its Tab_Icon
 * (aria-hidden) above the label; the Download tab's percent badge and
 * "New result" dot sit on that icon. Roving tabIndex; Left/Right wrap,
 * Home/End jump, and every move focuses and activates the tab.
 * State changes are instant (no transition or animation).
 */
export function TabBar({ active, onActivate, badge }: TabBarProps) {
  const tabRefs = useRef<Partial<Record<PanelId, HTMLButtonElement | null>>>({});

  const moveTo = (index: number) => {
    const n = PANELS.length;
    const panel = PANELS[((index % n) + n) % n]!;
    tabRefs.current[panel]?.focus();
    onActivate(panel);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowLeft':
        moveTo(index - 1);
        break;
      case 'ArrowRight':
        moveTo(index + 1);
        break;
      case 'Home':
        moveTo(0);
        break;
      case 'End':
        moveTo(PANELS.length - 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <nav className="sb-tabbar" aria-label="Sections">
      <div role="tablist" className="sb-tabbar__list">
        {PANELS.map((panel, index) => {
          const selected = panel === active;
          const isDownload = panel === 'download';
          return (
            <button
              key={panel}
              ref={(el) => {
                tabRefs.current[panel] = el;
              }}
              type="button"
              role="tab"
              id={`sb-tab-${panel}`}
              aria-controls={`sb-panel-${panel}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="sb-tabbar__tab"
              onClick={() => onActivate(panel)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <PanelIcon panel={panel} />
              <span className="sb-tabbar__label">{TAB_LABELS[panel]}</span>
              {isDownload && badge.percent !== null && (
                <span className="sb-tabbar__percent"> {badge.percent}%</span>
              )}
              {isDownload && badge.newResult && (
                <span className="sb-tabbar__dot" role="img" aria-label="New result" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default TabBar;
