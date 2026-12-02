import { afterEach, describe, expect, it } from 'vitest';
import {
  CAPTURE_SELECTOR,
  CLEAN_CHECK_SOURCE,
  EDITED_CURRENT_SELECTOR,
  SETTLE_WAIT_MS,
  captureSelector,
  planCapture,
  type CleanExpectation,
  type Step,
} from '../scripts/screenshots/appStates.ts';
import {
  CAPTURE_VIEWPORT,
  PRESENT_VIEWPORT,
  SHOWCASE,
  captureViewport,
  type AppState,
  type ShowcaseEntry,
} from '../src/pwa/showcase.ts';
import { GUIDE_IMAGES, type GuideImageId } from '../src/content/guideImages.ts';

// Requirements 2.3, 2.5, 5.6, 5.7, 5.8, 5.9: the capture planner and the in-page clean check.

function entry(id: ShowcaseEntry['id']): ShowcaseEntry {
  const found = SHOWCASE.find((e) => e.id === id);
  if (found === undefined) throw new Error(`no Showcase entry ${id}`);
  return found;
}

/** One readable line per step: kind plus label (and selector for clicks and waits). */
function describeStep(step: Step): string {
  switch (step.kind) {
    case 'click':
    case 'reveal':
    case 'hover':
    case 'wait-for':
      return `${step.kind} ${step.label} @ ${step.selector}`;
    case 'key':
      return `key ${step.label} @ ${step.key}${step.text === undefined ? '' : ` text ${step.text}`}`;
    case 'viewport':
      return `viewport ${step.form}`;
    case 'capture':
      return `capture ${step.target}`;
    default:
      return step.kind;
  }
}

const row = (template: string): string =>
  `.sb-list__item:has(.sb-chip[data-template="${template}"]) .sb-list__row`;
const ratio = (r: string): string => `click Aspect ratio ${r} @ .sb-ratio__option[data-ratio="${r}"]`;
const PAUSE = 'click Play/Pause button @ .sb-play-button';
const tab = (name: string, id: string): string => `click ${name} tab @ #sb-tab-${id}`;
const select = (template: string): string[] => [
  `reveal Scene row (${template}) @ ${row(template)}`,
  `click Scene row (${template}) @ ${row(template)}`,
];
const PARK_BLUR = ['park', 'blur'];

/** The per-state steps of the design's capture plan table, between the prefix and `settle`. */
const TABLE: Record<ShowcaseEntry['id'], string[][]> = {
  W1: [[ratio('16:9'), PAUSE, ...select('big-number'), ...PARK_BLUR]],
  W2: ['big-number', 'quote', 'timeline', 'keyword-highlight'].map((t) => [
    ratio('16:9'),
    PAUSE,
    ...select(t),
    ...PARK_BLUR,
  ]),
  W3: [
    [
      ratio('16:9'),
      PAUSE,
      ...select('quote'),
      'click Present button @ .sb-present-button',
      'wait-for Presentation_Surface @ .sb-present',
      'hover Presenter_Controls position @ .sb-present__position',
    ],
  ],
  W4: [
    [ratio('16:9'), PAUSE, 'wait-for Download panel @ [data-panel="download"] .sb-export-panel', ...PARK_BLUR],
  ],
  N1: [
    [
      tab('Preview', 'preview'),
      ratio('9:16'),
      PAUSE,
      tab('Scenes', 'scenes'),
      ...select('big-number'),
      tab('Preview', 'preview'),
      ...PARK_BLUR,
    ],
  ],
  N2: [[tab('Preview', 'preview'), ratio('9:16'), PAUSE, tab('Scenes', 'scenes'), ...PARK_BLUR]],
  // The compact Scenes tab with the first quote row selected; the Scenes tab stays, so no final tab change.
  N3: [[tab('Preview', 'preview'), ratio('9:16'), PAUSE, tab('Scenes', 'scenes'), ...select('quote'), ...PARK_BLUR]],
};

const wideStageSteps = (r: string, template: string): string[] => [ratio(r), PAUSE, ...select(template), ...PARK_BLUR];

/** The per-state steps of every Guide_Image capture (Requirements 10.2, 10.4). */
const GUIDE_TABLE: Record<GuideImageId, string[][]> = {
  'transcript-panel': [[ratio('16:9'), PAUSE, 'wait-for Transcript panel @ [data-panel="transcript"]', ...PARK_BLUR]],
  'scene-styles': ['big-number', 'quote', 'timeline', 'keyword-highlight'].map((t) => wideStageSteps('16:9', t)),
  'scene-editing': [
    [
      ratio('16:9'),
      PAUSE,
      ...select('keyword-highlight'),
      'key Tab to Template_Chip @ Tab',
      'key Type-ahead Quote @ q text q',
      'wait-for Edited current row @ .sb-list__item[data-current][data-edited]',
      'wait-for Scenes panel @ [data-panel="scenes"]',
      ...PARK_BLUR,
    ],
  ],
  'video-shapes': ['16:9', '9:16', '1:1', '4:5'].map((r) => wideStageSteps(r, 'big-number')),
  'preview-desktop': [wideStageSteps('16:9', 'big-number')],
  'preview-phone': TABLE.N1,
  presenting: TABLE.W3,
  // The wide Download panel, the same steps as W4.
  'download-panel': [[ratio('16:9'), PAUSE, 'wait-for Download panel @ [data-panel="download"] .sb-export-panel', ...PARK_BLUR]],
};

const CAPTURES: Record<ShowcaseEntry['id'], string[]> = {
  W1: ['frame'],
  W2: ['stage', 'stage', 'stage', 'stage'],
  W3: ['surface'],
  W4: ['frame'],
  N1: ['frame'],
  N2: ['frame'],
  N3: ['frame'],
};

const ALL_STATES: { id: ShowcaseEntry['id']; form: ShowcaseEntry['formFactor']; state: AppState }[] =
  SHOWCASE.flatMap((e) => e.captures.map((state) => ({ id: e.id, form: e.formFactor, state })));

const USER_EQUIVALENT_KINDS = new Set([
  'viewport',
  'reset-and-open',
  'wait-for',
  'click',
  'reveal',
  'hover',
  'park',
  'blur',
  'settle',
  'clean-check',
  'capture',
]);
const INTERACTIVE_KINDS = new Set(['click', 'reveal', 'hover', 'park', 'blur']);

describe('planCapture', () => {
  it.each(SHOWCASE.map((e) => [e.id] as const))('%s matches the capture plan table', (id) => {
    const e = entry(id);
    expect(e.captures).toHaveLength(TABLE[id].length);
    e.captures.forEach((state, i) => {
      const steps = planCapture(state, e.formFactor);
      const middle = steps.slice(5, -3).map(describeStep);
      expect(middle).toEqual(TABLE[id][i]);
      const last = steps[steps.length - 1];
      expect(last).toEqual({ kind: 'capture', target: CAPTURES[id][i] });
    });
  });

  it.each(ALL_STATES.map((s, i) => [`${s.id}#${i}`, s] as const))(
    '%s starts with the common prefix and ends with settle, clean-check, capture',
    (_name, { form, state }) => {
      const steps = planCapture(state, form);
      expect(steps[0]).toEqual({ kind: 'viewport', form });
      expect(steps[1]).toEqual({ kind: 'reset-and-open' });
      expect(steps[2]).toMatchObject({ kind: 'wait-for', selector: `.sb-app[data-layout="${state.layout}"]` });
      expect(steps[3]).toMatchObject({ kind: 'wait-for', selector: '.sb-list__item' });
      expect(steps[4]).toMatchObject({ kind: 'click', selector: '.sb-install__dismiss', optional: true });
      expect(steps.slice(-3).map((s) => s.kind)).toEqual(['settle', 'clean-check', 'capture']);

      const settleAt = steps.findIndex((s) => s.kind === 'settle');
      expect(steps.slice(settleAt + 1).some((s) => INTERACTIVE_KINDS.has(s.kind))).toBe(false);
      for (const s of steps) expect(USER_EQUIVALENT_KINDS.has(s.kind)).toBe(true);
    },
  );

  it('makes tab, ratio, and pause clicks conditional on the current state', () => {
    const steps = planCapture(entry('N1').captures[0], 'narrow');
    const clicks = steps.filter((s): s is Extract<Step, { kind: 'click' }> => s.kind === 'click');
    expect(clicks.find((s) => s.label === 'Preview tab')?.skipIf).toBe('#sb-tab-preview[aria-selected="true"]');
    expect(clicks.find((s) => s.label === 'Aspect ratio 9:16')?.skipIf).toBe(
      '.sb-ratio__option--checked[data-ratio="9:16"]',
    );
    expect(clicks.find((s) => s.label === 'Play/Pause button')?.skipIf).toBe('.sb-play-button[aria-label="Play"]');
  });

  it('passes the expected layout, ratio, panel, presenting, and list position to the clean check', () => {
    const expectationOf = (id: ShowcaseEntry['id']): CleanExpectation => {
      const e = entry(id);
      const check = planCapture(e.captures[0], e.formFactor).find((s) => s.kind === 'clean-check');
      if (check?.kind !== 'clean-check') throw new Error('no clean-check');
      return check.expect;
    };
    expect(expectationOf('W1')).toEqual({ layout: 'wide', ratio: '16:9', presenting: false });
    expect(expectationOf('W3')).toEqual({ layout: 'wide', ratio: '16:9', presenting: true });
    expect(expectationOf('W4')).toEqual({ layout: 'wide', ratio: '16:9', presenting: false, panel: 'download' });
    expect(expectationOf('N1')).toEqual({ layout: 'compact', ratio: '9:16', presenting: false, panel: 'preview' });
    expect(expectationOf('N2')).toEqual({
      layout: 'compact',
      ratio: '9:16',
      presenting: false,
      panel: 'scenes',
      listAtTop: true,
    });
    expect(expectationOf('N3')).toEqual({ layout: 'compact', ratio: '9:16', presenting: false, panel: 'scenes' });
    const download = GUIDE_IMAGES.find((g) => g.id === 'download-panel')?.captures[0];
    if (download === undefined) throw new Error('no download-panel capture');
    const downloadCheck = planCapture(download, 'wide').find((s) => s.kind === 'clean-check');
    if (downloadCheck?.kind !== 'clean-check') throw new Error('no clean-check');
    expect(downloadCheck.expect).toEqual({ layout: 'wide', ratio: '16:9', presenting: false, panel: 'download' });
  });

  it('waits at least 1500 ms before the clean check, and maps capture targets to selectors', () => {
    expect(SETTLE_WAIT_MS).toBeGreaterThanOrEqual(1500);
    expect(CAPTURE_SELECTOR).toEqual({ frame: ':root', stage: '.sb-player__screen', surface: '.sb-present' });
  });

  it.each(GUIDE_IMAGES.map((image) => [image.id] as const))(
    'guide image %s matches the capture plan table',
    (id) => {
      const image = GUIDE_IMAGES.find((g) => g.id === id);
      if (image === undefined) throw new Error(`no Guide_Image ${id}`);
      expect(image.captures).toHaveLength(GUIDE_TABLE[id].length);
      image.captures.forEach((state, i) => {
        const form = state.layout === 'compact' ? 'narrow' : 'wide';
        const steps = planCapture(state, form);
        expect(steps[0]).toEqual({ kind: 'viewport', form });
        expect(steps.slice(5, -3).map(describeStep)).toEqual(GUIDE_TABLE[id][i]);
        expect(steps.slice(-3).map((s) => s.kind)).toEqual(['settle', 'clean-check', 'capture']);
        expect(steps[steps.length - 1]).toEqual({ kind: 'capture', target: state.capture });
        expect(() => captureSelector(state)).not.toThrow();
      });
    },
  );

  it('retemplates with Tab and type-ahead, then waits for the edited current row before settle', () => {
    const state = GUIDE_IMAGES.find((g) => g.id === 'scene-editing')?.captures[0];
    if (state === undefined) throw new Error('no scene-editing capture');
    const steps = planCapture(state, 'wide');
    const tabAt = steps.findIndex((s) => s.kind === 'key' && s.key === 'Tab');
    const clickRowAt = steps.findIndex((s) => s.kind === 'click' && s.label === 'Scene row (keyword-highlight)');
    const settleAt = steps.findIndex((s) => s.kind === 'settle');
    expect(clickRowAt).toBeGreaterThan(0);
    expect(steps.slice(tabAt, tabAt + 3)).toEqual([
      { kind: 'key', key: 'Tab', label: 'Tab to Template_Chip' },
      { kind: 'key', key: 'q', text: 'q', label: 'Type-ahead Quote' },
      { kind: 'wait-for', selector: EDITED_CURRENT_SELECTOR, label: 'Edited current row' },
    ]);
    expect(tabAt).toBe(clickRowAt + 1);
    expect(tabAt + 2).toBeLessThan(settleAt);
    const check = steps.find((s) => s.kind === 'clean-check');
    if (check?.kind !== 'clean-check') throw new Error('no clean-check');
    expect(check.expect).toEqual({
      layout: 'wide',
      ratio: '16:9',
      presenting: false,
      panel: 'scenes',
      editedCurrent: true,
    });
    expect(EDITED_CURRENT_SELECTOR).toBe('.sb-list__item[data-current][data-edited]');
  });

  it('gives the capture selector of every guide image target', () => {
    const selectors = GUIDE_IMAGES.flatMap((g) => g.captures.map(captureSelector));
    expect(selectors).toEqual([
      '[data-panel="transcript"]',
      '.sb-player__screen',
      '.sb-player__screen',
      '.sb-player__screen',
      '.sb-player__screen',
      '[data-panel="scenes"]',
      '.sb-player__screen',
      '.sb-player__screen',
      '.sb-player__screen',
      '.sb-player__screen',
      '.sb-player',
      ':root',
      '.sb-present',
      '[data-panel="download"]',
    ]);
  });

  it('gives the capture selector of every target', () => {
    const base: AppState = { layout: 'wide', ratio: '16:9', capture: 'frame' };
    expect(captureSelector(base)).toBe(':root');
    expect(captureSelector({ ...base, capture: 'stage' })).toBe('.sb-player__screen');
    expect(captureSelector({ ...base, capture: 'surface' })).toBe('.sb-present');
    expect(captureSelector({ ...base, capture: 'panel', panel: 'download' })).toBe('[data-panel="download"]');
    expect(captureSelector({ ...base, capture: 'player' })).toBe('.sb-player');
    expect(() => captureSelector({ ...base, capture: 'panel' })).toThrow();
  });
});

describe('captureViewport', () => {
  it('captures W3 on a 16:9 screen and every other App_State at the Form_Factor viewport (5.7)', () => {
    expect(PRESENT_VIEWPORT).toEqual({ width: 1280, height: 720, dpr: 2, mobile: false });
    for (const e of SHOWCASE) {
      for (const state of e.captures) {
        const expected = e.id === 'W3' ? PRESENT_VIEWPORT : CAPTURE_VIEWPORT[e.formFactor];
        expect(captureViewport(state, e.formFactor)).toBe(expected);
      }
    }
  });
});

describe('CLEAN_CHECK_SOURCE', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const WIDE: CleanExpectation = { layout: 'wide', ratio: '16:9', presenting: false };
  const COMPACT: CleanExpectation = { layout: 'compact', ratio: '9:16', presenting: false, panel: 'scenes' };

  interface PageOptions {
    layout?: string;
    checked?: string;
    screen?: string;
    playLabel?: string;
    notices?: string;
    extra?: string;
    selectedTab?: string;
  }

  function page(o: PageOptions = {}): void {
    const checked = o.checked ?? '16:9';
    const options = ['16:9', '9:16', '1:1', '4:5']
      .map(
        (r) =>
          `<button class="sb-ratio__option${r === checked ? ' sb-ratio__option--checked' : ''}" data-ratio="${r}"></button>`,
      )
      .join('');
    const tabs = ['transcript', 'preview', 'scenes', 'download']
      .map((p) => `<button id="sb-tab-${p}" aria-selected="${p === (o.selectedTab ?? 'scenes')}">${p}</button>`)
      .join('');
    document.body.innerHTML = `
      <div class="sb-app" data-layout="${o.layout ?? 'wide'}">
        <header><span class="sb-brand">SceneBeat</span></header>
        <div class="sb-ratio">${options}</div>
        <div class="sb-player__screen">${o.screen ?? '<canvas class="sb-stage-canvas"></canvas>'}</div>
        <button class="sb-play-button" aria-label="${o.playLabel ?? 'Play'}"></button>
        <div class="sb-notice-area">${o.notices ?? ''}</div>
        <textarea></textarea>
        <ul class="sb-list__rows"><li class="sb-list__item"><button class="sb-list__row">row</button></li></ul>
        <nav>${tabs}</nav>
        ${o.extra ?? ''}
      </div>`;
  }

  function check(expectation: CleanExpectation): string[] {
    const run = new Function('expect', CLEAN_CHECK_SOURCE) as (e: CleanExpectation) => string[];
    return run(expectation);
  }

  function violationsMatching(violations: string[], pattern: RegExp): string[] {
    return violations.filter((v) => pattern.test(v));
  }

  it('returns [] for a clean wide, compact, and presenting document', () => {
    page();
    expect(check(WIDE)).toEqual([]);
    page({ layout: 'compact', checked: '9:16' });
    expect(check(COMPACT)).toEqual([]);
    expect(check({ ...COMPACT, listAtTop: true })).toEqual([]);
    page({ extra: '<div class="sb-present" data-controls="shown"></div>' });
    expect(check({ ...WIDE, presenting: true })).toEqual([]);
  });

  it('reports the Fallback_View', () => {
    page({ screen: '<div data-testid="scene-view">text</div>' });
    const v = check(WIDE);
    expect(violationsMatching(v, /Fallback_View/)).toHaveLength(1);
    expect(violationsMatching(v, /no canvas/)).toHaveLength(1);
  });

  it('reports a missing canvas', () => {
    page({ screen: '' });
    expect(check(WIDE)).toEqual(['no canvas stage (canvas.sb-stage-canvas)']);
  });

  it('reports playback that is playing', () => {
    page({ playLabel: 'Pause' });
    expect(check(WIDE)).toEqual(['playback is playing']);
  });

  it('reports a child of the Notice_Area', () => {
    page({ notices: '<p class="sb-notice">Ready to work offline</p>' });
    expect(check(WIDE)).toEqual(['Notice_Area shows a notice']);
  });

  it('reports the install UI', () => {
    page({ extra: '<div class="sb-install"><button>Install app</button></div>' });
    expect(check(WIDE)).toEqual(['Install_UI is visible (.sb-install)']);
    page({ extra: '<div class="sb-ios-row">Add to Home Screen</div>' });
    expect(check(WIDE)).toEqual(['iOS install row is visible (.sb-ios-row)']);
  });

  it('reports the Replace_Confirmation', () => {
    page({ extra: '<div role="dialog"><h2 class="sb-dialog__title">Replace transcript?</h2></div>' });
    expect(check(WIDE)).toEqual(['Replace_Confirmation is visible']);
  });

  it('reports a focused textarea', () => {
    page();
    document.querySelector('textarea')?.focus();
    expect(violationsMatching(check(WIDE), /text field has focus \(textarea\)/)).toHaveLength(1);
  });

  it('reports a wrong tab in the compact layout', () => {
    page({ layout: 'compact', checked: '9:16', selectedTab: 'preview' });
    expect(check(COMPACT)).toEqual(['the scenes tab is not selected']);
  });

  it('reports a wrong aspect ratio', () => {
    page({ checked: '1:1' });
    expect(check(WIDE)).toEqual(['aspect ratio is 1:1, expected 16:9']);
  });

  it('reports a wrong layout', () => {
    page({ layout: 'medium' });
    expect(check(WIDE)).toEqual(['layout is medium, expected wide']);
  });

  it('reports hidden Presenter_Controls and a missing Presentation_Surface', () => {
    page({ extra: '<div class="sb-present" data-controls="hidden"></div>' });
    expect(check({ ...WIDE, presenting: true })).toEqual([
      'Presenter_Controls are hidden or the Presentation_Surface is missing',
    ]);
    page();
    expect(check({ ...WIDE, presenting: true })).toEqual([
      'Presenter_Controls are hidden or the Presentation_Surface is missing',
    ]);
  });

  it('reports a scrolled scene list', () => {
    page({ layout: 'compact', checked: '9:16' });
    const rows = document.querySelector('.sb-list__rows');
    if (rows === null) throw new Error('no list');
    Object.defineProperty(rows, 'scrollTop', { value: 120, configurable: true });
    expect(check({ ...COMPACT, listAtTop: true })).toEqual(['scene list is scrolled to 120, expected 0']);
    expect(check(COMPACT)).toEqual([]);
  });

  it('reports a current scene row that is not edited when editedCurrent is set', () => {
    const MISSING = 'the current scene row is not edited (.sb-list__item[data-current][data-edited])';
    const item = (): Element => {
      const found = document.querySelector('.sb-list__item');
      if (found === null) throw new Error('no row');
      return found;
    };
    page();
    expect(check({ ...WIDE, editedCurrent: true })).toEqual([MISSING]);
    item().setAttribute('data-current', '');
    expect(check({ ...WIDE, editedCurrent: true })).toEqual([MISSING]);
    item().removeAttribute('data-current');
    item().setAttribute('data-edited', '');
    expect(check({ ...WIDE, editedCurrent: true })).toEqual([MISSING]);
    item().setAttribute('data-current', '');
    expect(check({ ...WIDE, editedCurrent: true })).toEqual([]);
    page();
    expect(check(WIDE)).toEqual([]);
  });
});
