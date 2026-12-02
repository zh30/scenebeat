// Feature: scenebeat-pwa — App persistence (task 9.4)
// Requirements 13.1 to 13.10
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App, REGENERATE_DEBOUNCE_MS } from '../src/components/App';
import { overrideKey } from '../src/core/overrides';
import { SAVED_WORK_KEY, serializeWork, type SavedWork } from '../src/core/savedWork';
import { SAMPLE_TRANSCRIPT } from '../src/data/sampleTranscript';
import { defaultPwaDeps, type PwaDeps } from '../src/pwa/deps';
import { createMemoryStorage, type StorageLike } from '../src/pwa/storage';
import { defaultLayoutDeps, type LayoutDeps } from '../src/layout/deps';
import type { ViewportSize } from '../src/core/layoutMode';

const TOO_LARGE = 'This transcript is too large to save on this device';
const UNAVAILABLE = "Your work can't be saved in this browser";
const TRANSCRIPT = 'Alpha bravo. Charlie delta. Echo foxtrot.';

const textarea = () => screen.getByLabelText('Transcript') as HTMLTextAreaElement;
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const radio = (name: string | RegExp) => screen.getByRole('radio', { name }) as HTMLInputElement;
const templateSelect = (n: number) =>
  screen.getByRole('combobox', { name: `Template for scene ${n}` }) as HTMLSelectElement;
const rowEdited = (container: HTMLElement, n: number) =>
  container.querySelectorAll('.sb-list__item')[n - 1]?.querySelector('.sb-list__edited') != null;
const typeText = (value: string) => fireEvent.change(textarea(), { target: { value } });
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

interface Harness {
  deps: PwaDeps;
  storage: StorageLike;
  hide(): void;
}

/** Fake PwaDeps with the given storage and a controllable onHidden trigger. */
function harness(storage: StorageLike = createMemoryStorage(), useNullStorage = false): Harness {
  const listeners = new Set<() => void>();
  const deps: PwaDeps = {
    ...defaultPwaDeps(),
    storage: useNullStorage ? null : storage,
    onHidden: (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
  };
  return {
    deps,
    storage,
    hide: () =>
      act(() => {
        for (const f of [...listeners]) f();
      }),
  };
}

const stored = (s: StorageLike) => s.getItem(SAVED_WORK_KEY);
const storedWork = (s: StorageLike) => JSON.parse(stored(s) as string) as SavedWork & { version: number };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('App restores Saved_Work on start (Req 13.3 to 13.6)', () => {
  it('restores transcript, overrides, ratio, and export choices instead of the sample', () => {
    const h = harness();
    const work: SavedWork = {
      transcript: TRANSCRIPT,
      overrides: {
        [overrideKey('Charlie delta.', 0)]: { sourceText: 'Charlie delta.', rank: 0, manualTemplate: 'quote' },
      },
      aspectRatio: '9:16',
      exportFormat: 'subtitles',
      subtitleFormat: 'vtt',
    };
    h.storage.setItem(SAVED_WORK_KEY, serializeWork(work));

    const { container } = render(<App pwa={h.deps} />);

    expect(textarea().value).toBe(TRANSCRIPT);
    expect(templateSelect(2).value).toBe('quote');
    expect(rowEdited(container, 2)).toBe(true);
    expect(rowEdited(container, 1)).toBe(false);
    expect(radio(/^9:16/).checked).toBe(true);
    expect(radio('Subtitles').checked).toBe(true);
    expect(radio('WebVTT (web players and YouTube)').checked).toBe(true);
  });

  it('drops restored overrides whose sentence is not in the transcript (reconcile)', () => {
    const h = harness();
    h.storage.setItem(
      SAVED_WORK_KEY,
      serializeWork({
        transcript: TRANSCRIPT,
        overrides: {
          [overrideKey('Missing sentence.', 0)]: { sourceText: 'Missing sentence.', rank: 0, manualTemplate: 'quote' },
        },
        aspectRatio: '16:9',
        exportFormat: 'subtitles',
        subtitleFormat: 'srt',
      }),
    );
    const { container } = render(<App pwa={h.deps} />);
    expect([1, 2, 3].map((n) => rowEdited(container, n))).toEqual([false, false, false]);
  });

  it('a restored "video" format falls back to the browser default without video support', () => {
    const h = harness();
    h.storage.setItem(
      SAVED_WORK_KEY,
      serializeWork({
        transcript: TRANSCRIPT,
        overrides: {},
        aspectRatio: '1:1',
        exportFormat: 'video',
        subtitleFormat: 'srt',
      }),
    );
    render(<App pwa={h.deps} />);
    expect(textarea().value).toBe(TRANSCRIPT);
    expect(radio(/^1:1/).checked).toBe(true);
    expect(radio('Video').checked).toBe(false);
    expect(radio('Subtitles').checked).toBe(true);
  });

  it.each(['not json', '{"version":2,"transcript":"x"}', '{"version":1,"transcript":5}'])(
    'corrupt stored value %j falls back to the sample, and the next write replaces it',
    (raw) => {
      const h = harness();
      h.storage.setItem(SAVED_WORK_KEY, raw);
      render(<App pwa={h.deps} />);
      expect(textarea().value).toBe(SAMPLE_TRANSCRIPT);
      expect(radio(/^16:9/).checked).toBe(true);

      typeText('Fresh start.');
      advance(500);
      expect(storedWork(h.storage).transcript).toBe('Fresh start.');
    },
  );
});

describe('App saves Saved_Work (Req 13.1, 13.2)', () => {
  it('does not write on mount', () => {
    const h = harness();
    render(<App pwa={h.deps} />);
    advance(2000);
    expect(stored(h.storage)).toBeNull();
  });

  it('writes 500 ms after the last change, restarting on each change', () => {
    const h = harness();
    render(<App pwa={h.deps} />);
    typeText('One.');
    advance(400);
    typeText('One. Two.');
    advance(499);
    expect(stored(h.storage)).toBeNull();
    advance(1);
    expect(stored(h.storage)).toBe(
      serializeWork({
        transcript: 'One. Two.',
        overrides: {},
        aspectRatio: '16:9',
        exportFormat: 'subtitles',
        subtitleFormat: 'srt',
      }),
    );
  });

  it('saves settings and scene edits', () => {
    const h = harness();
    render(<App pwa={h.deps} />);
    typeText(TRANSCRIPT);
    advance(REGENERATE_DEBOUNCE_MS);
    fireEvent.change(templateSelect(1), { target: { value: 'timeline' } });
    fireEvent.click(radio(/^4:5/));
    fireEvent.click(radio('Storyboard (JSON)'));
    advance(500);
    const w = storedWork(h.storage);
    expect(w.aspectRatio).toBe('4:5');
    expect(w.exportFormat).toBe('storyboard-json');
    expect(w.overrides).toEqual({
      [overrideKey('Alpha bravo.', 0)]: { sourceText: 'Alpha bravo.', rank: 0, manualTemplate: 'timeline' },
    });
  });

  it('flushes a pending write at once when the page is hidden', () => {
    const h = harness();
    render(<App pwa={h.deps} />);
    typeText('Pending text.');
    advance(100);
    expect(stored(h.storage)).toBeNull();
    h.hide();
    expect(storedWork(h.storage).transcript).toBe('Pending text.');
  });
});

describe('App "Clear" and the saved note (Req 13.9, 13.10)', () => {
  it('"Clear" removes the key at once and the next write stores the cleared state', () => {
    const h = harness();
    h.storage.setItem(
      SAVED_WORK_KEY,
      serializeWork({ transcript: TRANSCRIPT, overrides: {}, aspectRatio: '16:9', exportFormat: 'subtitles', subtitleFormat: 'srt' }),
    );
    render(<App pwa={h.deps} />);
    fireEvent.click(button('Clear'));
    expect(stored(h.storage)).toBeNull();
    advance(500);
    expect(storedWork(h.storage).transcript).toBe('');
  });

  it('shows "Saved on this device only"', () => {
    render(<App pwa={harness().deps} />);
    expect(screen.getByText('Saved on this device only')).not.toBeNull();
  });
});

describe('App storage notices (Req 13.7, 13.8)', () => {
  it('too-large work keeps the previous string, shows the notice, and the next successful write clears it', () => {
    const h = harness();
    const previous = serializeWork({
      transcript: TRANSCRIPT,
      overrides: {},
      aspectRatio: '16:9',
      exportFormat: 'subtitles',
      subtitleFormat: 'srt',
    });
    h.storage.setItem(SAVED_WORK_KEY, previous);
    render(<App pwa={h.deps} />);

    // Flush through "hidden" before the storyboard debounce, so the huge text is never split.
    typeText('a'.repeat(1_000_001));
    h.hide();
    expect(screen.getByText(TOO_LARGE)).not.toBeNull();
    expect(stored(h.storage)).toBe(previous);

    typeText('Short again.');
    h.hide();
    expect(storedWork(h.storage).transcript).toBe('Short again.');
    expect(screen.queryByText(TOO_LARGE)).toBeNull();
  });

  it('a throwing setItem shows the unavailable notice once and the app keeps working', () => {
    const h = harness({
      getItem: () => null,
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
      removeItem: () => {},
    });
    render(<App pwa={h.deps} />);
    typeText('First.');
    advance(500);
    expect(screen.getAllByText(UNAVAILABLE)).toHaveLength(1);
    typeText('First. Second.');
    advance(500);
    expect(screen.getAllByText(UNAVAILABLE)).toHaveLength(1);
    expect(textarea().value).toBe('First. Second.');
    expect(Number(screen.getByTestId('storyboard-total').textContent)).toBe(2);
  });

  it('a throwing getItem at start shows the notice and starts with the sample', () => {
    const h = harness({
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {},
    });
    render(<App pwa={h.deps} />);
    expect(textarea().value).toBe(SAMPLE_TRANSCRIPT);
    expect(screen.getAllByText(UNAVAILABLE)).toHaveLength(1);
    typeText('Next.');
    advance(500);
    expect(screen.getAllByText(UNAVAILABLE)).toHaveLength(1);
  });

  it('missing storage (null) shows the unavailable notice on the first write', () => {
    const h = harness(createMemoryStorage(), true);
    render(<App pwa={h.deps} />);
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    typeText('Hello.');
    advance(500);
    expect(screen.getAllByText(UNAVAILABLE)).toHaveLength(1);
  });
});

// Feature: scenebeat-app-layout — layout state stays out of Saved_Work (task 7.8)
// Requirements 5.14, 14.2

interface LayoutHarness {
  deps: LayoutDeps;
  /** Sets the layout viewport size and fires the viewport change listeners. */
  resize(size: ViewportSize): void;
}

function layoutHarness(initial: ViewportSize): LayoutHarness {
  let size = { ...initial };
  const listeners = new Set<() => void>();
  const base = defaultLayoutDeps();
  const deps: LayoutDeps = {
    ...base,
    viewport: {
      ...base.viewport,
      layoutSize: () => ({ ...size }),
      onViewportChange: (f) => {
        listeners.add(f);
        return () => listeners.delete(f);
      },
    },
  };
  return {
    deps,
    resize: (next) =>
      act(() => {
        size = { ...next };
        for (const f of [...listeners]) f();
      }),
  };
}

interface WriteLog {
  storage: StorageLike;
  writes: string[];
}

/** Memory storage that records every setItem and removeItem call. */
function loggingStorage(): WriteLog {
  const inner = createMemoryStorage();
  const writes: string[] = [];
  return {
    writes,
    storage: {
      getItem: (k) => inner.getItem(k),
      setItem: (k, v) => {
        writes.push(`set:${k}`);
        inner.setItem(k, v);
      },
      removeItem: (k) => {
        writes.push(`remove:${k}`);
        inner.removeItem(k);
      },
    },
  };
}

const COMPACT = { width: 390, height: 844 };
const MEDIUM = { width: 1024, height: 768 };
const WIDE = { width: 1440, height: 900 };
/** The Saved_Work keys from the scenebeat-pwa spec, in their fixed order. */
const SAVED_WORK_KEYS = ['version', 'transcript', 'overrides', 'aspectRatio', 'exportFormat', 'subtitleFormat'];

const tab = (name: string) => screen.getByRole('tab', { name }) as HTMLButtonElement;
const appMode = (container: HTMLElement) => container.querySelector('.sb-app')?.getAttribute('data-layout');

describe('App keeps layout state out of storage (Req 5.14, 14.2)', () => {
  it('switching tabs and Layout_Modes writes nothing to storage', () => {
    const log = loggingStorage();
    const h = harness(log.storage);
    const saved = serializeWork({
      transcript: TRANSCRIPT,
      overrides: {},
      aspectRatio: '9:16',
      exportFormat: 'subtitles',
      subtitleFormat: 'vtt',
    });
    log.storage.setItem(SAVED_WORK_KEY, saved);
    log.writes.length = 0;
    const lh = layoutHarness(COMPACT);

    const { container } = render(<App pwa={h.deps} layout={lh.deps} />);
    advance(2000);
    expect(appMode(container)).toBe('compact');

    for (const name of ['Transcript', 'Scenes', 'Download', 'Preview']) {
      fireEvent.click(tab(name));
      expect(tab(name).getAttribute('aria-selected')).toBe('true');
      advance(600);
    }
    lh.resize(WIDE);
    expect(appMode(container)).toBe('wide');
    advance(600);
    lh.resize(MEDIUM);
    expect(appMode(container)).toBe('medium');
    advance(600);
    lh.resize(COMPACT);
    expect(appMode(container)).toBe('compact');
    fireEvent.click(tab('Scenes'));
    advance(2000);
    h.hide();

    expect(log.writes.filter((w) => w.startsWith('set:'))).toEqual([]);
    expect(log.writes.filter((w) => w.startsWith('remove:'))).toEqual([]);
    expect(stored(log.storage)).toBe(saved);
  });

  it('Saved_Work written after layout changes has the same keys as before this spec', () => {
    const h = harness();
    const lh = layoutHarness(COMPACT);
    render(<App pwa={h.deps} layout={lh.deps} />);

    fireEvent.click(tab('Transcript'));
    // In compact mode the Transcript tab and panel share the "Transcript" name, so query by role.
    fireEvent.change(screen.getByRole('textbox', { name: 'Transcript' }), { target: { value: TRANSCRIPT } });
    fireEvent.click(tab('Download'));
    lh.resize(WIDE);
    advance(500);

    const w = storedWork(h.storage);
    expect(Object.keys(w)).toEqual(SAVED_WORK_KEYS);
    expect(stored(h.storage)).toBe(
      serializeWork({
        transcript: TRANSCRIPT,
        overrides: {},
        aspectRatio: '16:9',
        exportFormat: 'subtitles',
        subtitleFormat: 'srt',
      }),
    );
  });
});

// Feature: scenebeat-compact-layout — the Side_View stays out of Saved_Work (task 5.8)
// Requirements 9.1, 9.9, 20.2

const sideSwitch = () => screen.getByRole('tablist', { name: 'Side panel' });
const sideOption = (name: string) =>
  [...sideSwitch().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((el) => el.textContent === name)!;
const sideView = () =>
  [...sideSwitch().querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    .filter((el) => el.getAttribute('aria-selected') === 'true')
    .map((el) => el.textContent);

describe('App keeps the Side_View out of Saved_Work (Req 9.1, 9.9, 20.2)', () => {
  it('in medium, a Side_Switch change leaves the saved value byte-equal and writes nothing', () => {
    const log = loggingStorage();
    const h = harness(log.storage);
    const saved = serializeWork({
      transcript: TRANSCRIPT,
      overrides: {},
      aspectRatio: '4:5',
      exportFormat: 'storyboard-json',
      subtitleFormat: 'vtt',
    });
    log.storage.setItem(SAVED_WORK_KEY, saved);
    log.writes.length = 0;
    const lh = layoutHarness(MEDIUM);

    const { container } = render(<App pwa={h.deps} layout={lh.deps} />);
    expect(appMode(container)).toBe('medium');
    advance(2000);
    const before = stored(log.storage);
    expect(before).toBe(saved);

    for (const name of ['Transcript', 'Scenes', 'Transcript']) {
      fireEvent.click(sideOption(name));
      expect(sideView()).toEqual([name]);
      advance(600);
    }
    fireEvent.keyDown(sideOption('Transcript'), { key: 'ArrowRight' });
    expect(sideView()).toEqual(['Scenes']);
    advance(2000);
    h.hide();

    expect(stored(log.storage)).toBe(before);
    expect(log.writes).toEqual([]);
  });

  it('in medium, work saved after a Side_Switch change equals work saved without it', () => {
    const h = harness();
    const lh = layoutHarness(MEDIUM);
    render(<App pwa={h.deps} layout={lh.deps} />);

    fireEvent.click(sideOption('Transcript'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Transcript' }), { target: { value: TRANSCRIPT } });
    advance(500);
    const before = stored(h.storage);
    expect(before).toBe(
      serializeWork({
        transcript: TRANSCRIPT,
        overrides: {},
        aspectRatio: '16:9',
        exportFormat: 'subtitles',
        subtitleFormat: 'srt',
      }),
    );

    fireEvent.click(sideOption('Scenes'));
    advance(600);
    h.hide();
    expect(stored(h.storage)).toBe(before);
    expect(Object.keys(storedWork(h.storage))).toEqual(SAVED_WORK_KEYS);
  });

  it.each([
    ['a non-empty restored transcript', TRANSCRIPT, 'Scenes'],
    ['a blank restored transcript', '  \n ', 'Transcript'],
  ])('starts the Side_View from %s, whatever was chosen before the reload', (_label, transcript, expected) => {
    const storage = createMemoryStorage();
    storage.setItem(
      SAVED_WORK_KEY,
      serializeWork({ transcript, overrides: {}, aspectRatio: '16:9', exportFormat: 'subtitles', subtitleFormat: 'srt' }),
    );

    const first = render(<App pwa={harness(storage).deps} layout={layoutHarness(MEDIUM).deps} />);
    expect(sideView()).toEqual([expected]);
    const other = expected === 'Scenes' ? 'Transcript' : 'Scenes';
    fireEvent.click(sideOption(other));
    expect(sideView()).toEqual([other]);
    advance(2000);
    first.unmount();

    render(<App pwa={harness(storage).deps} layout={layoutHarness(MEDIUM).deps} />);
    expect(sideView()).toEqual([expected]);
  });
});
