import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TabBar } from '../src/components/TabBar.tsx';
import type { DownloadTabBadge, PanelId } from '../src/core/panelState.ts';

const NO_BADGE: DownloadTabBadge = { percent: null, newResult: false };

function Harness({ initial, badge = NO_BADGE }: { initial: PanelId; badge?: DownloadTabBadge }) {
  const [active, setActive] = useState<PanelId>(initial);
  return <TabBar active={active} onActivate={setActive} badge={badge} />;
}

const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(`^${name}`) });

function expectActive(name: string) {
  const tabs = screen.getAllByRole('tab');
  for (const t of tabs) {
    const isActive = t === tab(name);
    expect(t.getAttribute('aria-selected')).toBe(String(isActive));
    expect(t.tabIndex).toBe(isActive ? 0 : -1);
  }
  expect(document.activeElement).toBe(tab(name));
}

describe('TabBar', () => {
  it('renders four tabs in order with role, aria-selected, aria-controls, and roving tabIndex (5.2, 5.3)', () => {
    render(<TabBar active="scenes" onActivate={() => {}} badge={NO_BADGE} />);
    expect(screen.getByRole("tablist")).toBeTruthy();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Transcript', 'Preview', 'Scenes', 'Download']);
    const ids: PanelId[] = ['transcript', 'preview', 'scenes', 'download'];
    tabs.forEach((t, i) => {
      const selected = ids[i] === 'scenes';
      expect(t.getAttribute('aria-selected')).toBe(String(selected));
      expect(t.getAttribute('aria-controls')).toBe(`sb-panel-${ids[i]}`);
      expect(t.getAttribute('id')).toBe(`sb-tab-${ids[i]}`);
      expect(t.tabIndex).toBe(selected ? 0 : -1);
    });
  });

  it('activates a tab on click', () => {
    const onActivate = vi.fn();
    render(<TabBar active="transcript" onActivate={onActivate} badge={NO_BADGE} />);
    fireEvent.click(tab('Download'));
    expect(onActivate).toHaveBeenCalledWith('download');
  });

  it('Right Arrow moves to the next tab and wraps from the last to the first (5.5)', () => {
    render(<Harness initial="scenes" />);
    tab('Scenes').focus();
    fireEvent.keyDown(tab('Scenes'), { key: 'ArrowRight' });
    expectActive('Download');
    fireEvent.keyDown(tab('Download'), { key: 'ArrowRight' });
    expectActive('Transcript');
  });

  it('Left Arrow moves to the previous tab and wraps from the first to the last (5.5)', () => {
    render(<Harness initial="preview" />);
    tab('Preview').focus();
    fireEvent.keyDown(tab('Preview'), { key: 'ArrowLeft' });
    expectActive('Transcript');
    fireEvent.keyDown(tab('Transcript'), { key: 'ArrowLeft' });
    expectActive('Download');
  });

  it('Home and End focus and activate the first and last tab (5.5)', () => {
    render(<Harness initial="preview" />);
    tab('Preview').focus();
    fireEvent.keyDown(tab('Preview'), { key: 'End' });
    expectActive('Download');
    fireEvent.keyDown(tab('Download'), { key: 'Home' });
    expectActive('Transcript');
  });

  it('ignores other keys', () => {
    const onActivate = vi.fn();
    render(<TabBar active="preview" onActivate={onActivate} badge={NO_BADGE} />);
    fireEvent.keyDown(tab('Preview'), { key: 'a' });
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('shows the render percent next to the Download label (5.11)', () => {
    render(<TabBar active="preview" onActivate={() => {}} badge={{ percent: 42, newResult: false }} />);
    expect(tab("Download").textContent).toBe("Download 42%");
    expect(screen.queryByRole('img', { name: 'New result' })).toBeNull();
  });

  it('shows a "New result" marker on the Download tab (5.12)', () => {
    render(<TabBar active="preview" onActivate={() => {}} badge={{ percent: null, newResult: true }} />);
    const marker = screen.getByRole('img', { name: 'New result' });
    expect(tab("Download").contains(marker)).toBe(true);
    expect(tab("Download").textContent).not.toContain("%");
  });

  it('shows no percent or marker without a badge', () => {
    render(<TabBar active="preview" onActivate={() => {}} badge={NO_BADGE} />);
    expect(tab("Download").textContent).toBe("Download");
    expect(screen.queryByRole('img', { name: 'New result' })).toBeNull();
  });

  // compact-layout Requirement 15: a Tab_Icon before each label.
  it('shows an aria-hidden icon before each label and keeps the names (compact-layout 15.1, 15.2)', () => {
    render(<TabBar active="preview" onActivate={() => {}} badge={NO_BADGE} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Transcript', 'Preview', 'Scenes', 'Download']);
    for (const name of ['Transcript', 'Preview', 'Scenes', 'Download']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy();
    }
    for (const t of tabs) {
      const icons = t.querySelectorAll('svg');
      expect(icons).toHaveLength(1);
      expect(icons[0].getAttribute('aria-hidden')).toBe('true');
      const label = t.querySelector('.sb-tabbar__label')!;
      expect(icons[0].compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('keeps the percent and the "New result" marker inside the Download tab (compact-layout 15.4, 15.5)', () => {
    const { rerender } = render(
      <TabBar active="preview" onActivate={() => {}} badge={{ percent: 37, newResult: false }} />,
    );
    // jsdom applies no CSS, so the label and percent spans (flex items in a browser)
    // are joined without a space in the computed name.
    const download = screen.getByRole('tab', { name: /^Download\s*37%$/ });
    expect(download.querySelector('.sb-tabbar__percent')?.textContent).toBe(' 37%');
    expect(download.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    rerender(<TabBar active="preview" onActivate={() => {}} badge={{ percent: null, newResult: true }} />);
    expect(tab('Download').contains(screen.getByRole('img', { name: 'New result' }))).toBe(true);
    for (const name of ['Transcript', 'Preview', 'Scenes']) {
      expect(tab(name).querySelector('.sb-tabbar__percent, .sb-tabbar__dot')).toBeNull();
    }
  });
});

