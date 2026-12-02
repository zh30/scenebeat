import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SideSwitch } from '../src/components/SideSwitch.tsx';
import type { SidePanelId } from '../src/core/panelState.ts';

function Harness({ initial, onChoose }: { initial: SidePanelId; onChoose?: (panel: SidePanelId) => void }) {
  const [side, setSide] = useState<SidePanelId>(initial);
  return (
    <SideSwitch
      side={side}
      onChoose={(panel) => {
        onChoose?.(panel);
        setSide(panel);
      }}
    />
  );
}

const option = (name: 'Transcript' | 'Scenes') => screen.getByRole('tab', { name });

function expectSelected(name: 'Transcript' | 'Scenes') {
  for (const t of screen.getAllByRole('tab')) {
    const selected = t === option(name);
    expect(t.getAttribute('aria-selected')).toBe(String(selected));
    expect(t.tabIndex).toBe(selected ? 0 : -1);
  }
}

describe('SideSwitch', () => {
  it('is a tablist named "Side panel" with two tabs, icons first and no other text (8.1, 8.2)', () => {
    render(<SideSwitch side="scenes" onChoose={() => {}} />);
    const list = screen.getByRole('tablist', { name: 'Side panel' });
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs.every((t) => list.contains(t))).toBe(true);
    expect(tabs.map((t) => t.textContent)).toEqual(['Transcript', 'Scenes']);
    for (const t of tabs) {
      const first = t.firstElementChild;
      expect(first?.tagName.toLowerCase()).toBe('svg');
      expect(first?.getAttribute('aria-hidden')).toBe('true');
      expect(t.querySelectorAll('svg')).toHaveLength(1);
    }
  });

  it('marks the Side_View selected, controls the side Panels, and uses its own ids (8.2, 8.3, 8.6)', () => {
    render(<SideSwitch side="transcript" onChoose={() => {}} />);
    expectSelected('Transcript');
    expect(option('Transcript').getAttribute('aria-controls')).toBe('sb-panel-transcript');
    expect(option('Scenes').getAttribute('aria-controls')).toBe('sb-panel-scenes');
    const ids = screen.getAllByRole('tab').map((t) => t.id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) {
      expect(id).not.toBe('');
      expect(id.startsWith('sb-tab-')).toBe(false);
      expect(id.startsWith('sb-step-')).toBe(false);
      expect(id.startsWith('sb-panel-')).toBe(false);
    }
  });

  it('chooses an option on click and on Enter (8.4)', () => {
    const onChoose = vi.fn();
    render(<Harness initial="scenes" onChoose={onChoose} />);
    fireEvent.click(option('Transcript'));
    expect(onChoose).toHaveBeenLastCalledWith('transcript');
    expectSelected('Transcript');

    // Enter on a native button activates it with a click.
    const scenes = option('Scenes');
    scenes.focus();
    fireEvent.keyDown(scenes, { key: 'Enter' });
    fireEvent.click(scenes);
    expect(onChoose).toHaveBeenLastCalledWith('scenes');
    expectSelected('Scenes');
  });

  it('Left and Right move focus to the other option, wrapping, and choose it (8.5)', () => {
    const onChoose = vi.fn();
    render(<Harness initial="transcript" onChoose={onChoose} />);
    option('Transcript').focus();

    fireEvent.keyDown(option('Transcript'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(option('Scenes'));
    expect(onChoose).toHaveBeenLastCalledWith('scenes');
    expectSelected('Scenes');

    fireEvent.keyDown(option('Scenes'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(option('Transcript'));
    expectSelected('Transcript');

    fireEvent.keyDown(option('Transcript'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(option('Scenes'));
    expectSelected('Scenes');

    fireEvent.keyDown(option('Scenes'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(option('Transcript'));
    expect(onChoose).toHaveBeenLastCalledWith('transcript');
    expectSelected('Transcript');
  });

  it('Home and End focus and choose the first and last option (8.5)', () => {
    const onChoose = vi.fn();
    render(<Harness initial="transcript" onChoose={onChoose} />);
    option('Transcript').focus();

    fireEvent.keyDown(option('Transcript'), { key: 'End' });
    expect(document.activeElement).toBe(option('Scenes'));
    expect(onChoose).toHaveBeenLastCalledWith('scenes');
    expectSelected('Scenes');

    fireEvent.keyDown(option('Scenes'), { key: 'Home' });
    expect(document.activeElement).toBe(option('Transcript'));
    expect(onChoose).toHaveBeenLastCalledWith('transcript');
    expectSelected('Transcript');
  });

  it('ignores other keys', () => {
    const onChoose = vi.fn();
    render(<Harness initial="scenes" onChoose={onChoose} />);
    option('Scenes').focus();
    fireEvent.keyDown(option('Scenes'), { key: 'ArrowDown' });
    fireEvent.keyDown(option('Scenes'), { key: 'a' });
    expect(onChoose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(option('Scenes'));
    expectSelected('Scenes');
  });
});
