import { useRef, type KeyboardEvent } from 'react';
import { SIDE_PANELS, TAB_LABELS, type SidePanelId } from '../core/panelState.ts';
import { PanelIcon } from './icons.tsx';

export interface SideSwitchProps {
  side: SidePanelId;
  onChoose(panel: SidePanelId): void;
}

/**
 * "Transcript | Scenes" switch above the Side_View in the medium layout.
 * A tablist with a roving tabIndex; Left/Right move to the other option
 * (wrapping), Home and End jump, and every move focuses and chooses the
 * option. Click, Enter, and Space choose through native button activation.
 * Changes are instant (no transition) and the options are never disabled.
 */
export function SideSwitch({ side, onChoose }: SideSwitchProps) {
  const optionRefs = useRef<Partial<Record<SidePanelId, HTMLButtonElement | null>>>({});

  const moveTo = (index: number) => {
    const n = SIDE_PANELS.length;
    const panel = SIDE_PANELS[((index % n) + n) % n]!;
    optionRefs.current[panel]?.focus();
    onChoose(panel);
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
        moveTo(SIDE_PANELS.length - 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div className="sb-side-switch" role="tablist" aria-label="Side panel">
      {SIDE_PANELS.map((panel, index) => {
        const selected = panel === side;
        return (
          <button
            key={panel}
            ref={(el) => {
              optionRefs.current[panel] = el;
            }}
            type="button"
            role="tab"
            id={`sb-side-tab-${panel}`}
            aria-controls={`sb-panel-${panel}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="sb-side-switch__option"
            onClick={() => onChoose(panel)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <PanelIcon panel={panel} />
            <span>{TAB_LABELS[panel]}</span>
          </button>
        );
      })}
    </div>
  );
}

export default SideSwitch;
