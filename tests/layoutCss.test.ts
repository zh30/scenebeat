// Feature: scenebeat-app-layout. Layout rules checked from the text of app.css and index.html.
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 4.3, 4.4, 4.7, 4.8, 4.9, 6.3, 6.9, 8.2, 11.2, 11.4, 11.6, 13.4, 15.6, 16.1, 16.2, 16.4, 16.8**
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  atRulesOf,
  has,
  inContainer,
  inMedia,
  parseCss,
  rulesStyling as rulesStylingIn,
  stripComments,
  subject,
  values,
  type Rule,
} from './cssRules';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const rules = parseCss(read('src/styles/app.css'));
const cssText = stripComments(read('src/styles/app.css'));

/** Rules in app.css whose subject carries the given class. */
const rulesStyling = (className: string): Rule[] => rulesStylingIn(rules, className);

/** Top-level (outside @media) rules whose selector list contains exactly `selector`. */
function topLevel(selector: string): Rule[] {
  return rules.filter((r) => !inMedia(r) && r.selectors.includes(selector));
}

describe('Root_Document (Req 1.1 to 1.4, 13.4)', () => {
  it('has an `html, body, #root` rule outside any @media block with height 100% and overscroll-behavior none', () => {
    const rootRules = rules.filter(
      (r) => !inMedia(r) && ['html', 'body', '#root'].every((s) => r.selectors.includes(s)),
    );
    expect(rootRules.length).toBeGreaterThan(0);
    expect(rootRules.some((r) => has(r, 'height', /^100%$/))).toBe(true);
    expect(rootRules.some((r) => has(r, 'overscroll-behavior', /^none$/))).toBe(true);
  });

  it('hides overflow on html in both directions', () => {
    const overflow = topLevel('html').flatMap((r) => values(r, 'overflow'));
    expect(overflow.length).toBeGreaterThan(0);
    expect(overflow[overflow.length - 1]).toBe('hidden');
    for (const r of topLevel('html')) {
      expect(values(r, 'overflow-x')).toEqual([]);
      expect(values(r, 'overflow-y')).toEqual([]);
    }
  });

  it('never sets the root font size in px, so the browser text size applies (Req 11.2)', () => {
    const rootFont = [...topLevel('html'), ...topLevel(':root')].flatMap((r) => values(r, 'font-size'));
    for (const v of rootFont) expect(v).not.toMatch(/px/);
  });
});

describe('App_Frame (Req 2.1, 2.2)', () => {
  const app = topLevel('.sb-app');

  it('declares a 100vh height before the 100dvh height', () => {
    expect(app.length).toBeGreaterThan(0);
    const heights = app.flatMap((r) => values(r, 'height'));
    const vh = heights.findIndex((v) => /(^|[^d])100vh/.test(v));
    const dvh = heights.findIndex((v) => /100dvh/.test(v));
    expect(vh).toBeGreaterThanOrEqual(0);
    expect(dvh).toBeGreaterThan(vh);
  });

  it('pads away from the safe-area insets on all four sides', () => {
    const text = app.flatMap((r) => r.decls.filter(([p]) => p.startsWith('padding')).map(([, v]) => v)).join(' ');
    for (const side of ['top', 'right', 'bottom', 'left']) {
      expect(text).toContain(`env(safe-area-inset-${side}`);
    }
  });

  it('never sets min-height: 100dvh on .sb-app', () => {
    for (const r of rulesStyling('sb-app')) {
      for (const v of values(r, 'min-height')) expect(v).not.toMatch(/100dvh/);
    }
  });
});

describe('Scroll_Regions and panel contents (Req 6.3, 6.9)', () => {
  it('has no resize: vertical anywhere', () => {
    for (const r of rules) expect(values(r, 'resize')).not.toContain('vertical');
  });

  it('gives the transcript textarea resize: none and min-height: 120px', () => {
    const textarea = topLevel('.sb-transcript__textarea');
    expect(textarea.some((r) => has(r, 'resize', /^none$/))).toBe(true);
    expect(textarea.some((r) => has(r, 'min-height', /^120px$/))).toBe(true);
  });

  it('sets no max-height on .sb-list__rows', () => {
    for (const r of rulesStyling('sb-list__rows')) expect(values(r, 'max-height')).toEqual([]);
  });

  it('has no 62vh cap left', () => {
    expect(cssText).not.toMatch(/62vh/);
  });

  it('makes .sb-scroll vertical only, contained, and padded by --sb-notice-h', () => {
    const scroll = topLevel('.sb-scroll');
    expect(scroll.some((r) => has(r, 'overflow-x', /^hidden$/))).toBe(true);
    expect(scroll.some((r) => has(r, 'overflow-y', /^(auto|scroll)$/))).toBe(true);
    expect(scroll.some((r) => has(r, 'overscroll-behavior', /^contain$/))).toBe(true);
    expect(scroll.some((r) => r.decls.some(([, v]) => /var\(--sb-notice-h\b/.test(v)))).toBe(true);
  });
});

describe('Column minimum widths (Req 4.7)', () => {
  const columns = rulesStyling('sb-panels').flatMap((r) => values(r, 'grid-template-columns'));
  const count = (v: string, re: RegExp) => (v.match(re) ?? []).length;

  it('has a two-column grid with each column at least 320px (medium)', () => {
    expect(columns.some((v) => count(v, /minmax\(320px/g) === 2 && count(v, /minmax\(/g) === 2)).toBe(true);
  });

  const WIDE_TEMPLATE = 'minmax(320px, 1fr) minmax(470px, 1.4fr) minmax(362px, 1.2fr)';
  const normalise = (v: string) => v.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim();
  const wideColumns = rules
    .filter((r) => !inMedia(r) && r.selectors.some((s) => normalise(s) === ".sb-app[data-layout='wide'] .sb-panels"))
    .flatMap((r) => values(r, 'grid-template-columns'))
    .map(normalise);

  it('has the wide three-column template minmax(320px, 1fr) minmax(470px, 1.4fr) minmax(362px, 1.2fr) (Req 4.7, 4.8)', () => {
    expect(wideColumns.length).toBeGreaterThan(0);
    expect(wideColumns[wideColumns.length - 1]).toBe(WIDE_TEMPLATE);
  });

  describe('wide column widths derived from the template (Req 4.7 to 4.9)', () => {
    const FRAME_PADDING = 48;
    const MAX_WIDTH = 1600;
    const GAPS = 40;
    const PANEL_OFFSET = 42;
    const LIST_OFFSET = 50;

    const tracks = (wideColumns[wideColumns.length - 1] ?? '')
      .match(/minmax\(\s*(\d+(?:\.\d+)?)px\s*,\s*(\d+(?:\.\d+)?)fr\s*\)/g)!
      .map((t) => {
        const [, min, fr] = /minmax\(\s*([\d.]+)px\s*,\s*([\d.]+)fr\s*\)/.exec(t)!;
        return { min: Number(min), fr: Number(fr) };
      });

    /** CSS grid flexible sizing: tracks whose fr share falls below their minimum stay at the minimum. */
    function columnWidths(viewportWidth: number): number[] {
      const area = Math.min(viewportWidth - FRAME_PADDING, MAX_WIDTH) - GAPS;
      const fixed = new Set<number>();
      for (;;) {
        const free = area - tracks.reduce((s, t, i) => s + (fixed.has(i) ? t.min : 0), 0);
        const frSum = tracks.reduce((s, t, i) => s + (fixed.has(i) ? 0 : t.fr), 0);
        const unit = free / frSum;
        const under = tracks.findIndex((t, i) => !fixed.has(i) && t.fr * unit < t.min);
        if (under === -1) return tracks.map((t, i) => (fixed.has(i) ? t.min : t.fr * unit));
        fixed.add(under);
      }
    }

    it('parses three tracks whose minimums sum to at most 1192', () => {
      expect(tracks).toHaveLength(3);
      expect(tracks.reduce((s, t) => s + t.min, 0)).toBeLessThanOrEqual(1192);
    });

    it.each([1280, 1440, 1600, 1920])('keeps the column minimums at %ipx', (width) => {
      const [transcript, preview, scenes] = columnWidths(width);
      expect(transcript).toBeGreaterThanOrEqual(320);
      expect(preview - PANEL_OFFSET).toBeGreaterThanOrEqual(416);
      expect(scenes).toBeGreaterThanOrEqual(362);
    });

    it('gives the Scenes list at least 384px of content at 1440 and 424px from 1600', () => {
      expect(columnWidths(1440)[2] - LIST_OFFSET).toBeGreaterThanOrEqual(384);
      for (const width of [1600, 1920]) {
        expect(columnWidths(width)[2] - LIST_OFFSET).toBeGreaterThanOrEqual(424);
      }
    });
  });
});

describe('Compact panels and keyboard (Req 8.2, 11.6)', () => {
  it('hides inert Panels with visibility: hidden', () => {
    expect(topLevel('.sb-panel[inert]').some((r) => has(r, 'visibility', /^hidden$/))).toBe(true);
  });

  it('hides the Tab_Bar while the keyboard is open', () => {
    const hidden = rules.filter((r) =>
      r.selectors.some(
        (s) => /\[data-keyboard=['"]?open['"]?\]/.test(s) && /\.sb-tabbar(?![\w-])/.test(subject(s)),
      ),
    );
    expect(hidden.some((r) => has(r, 'display', /^none$/) || has(r, 'visibility', /^hidden$/))).toBe(true);
  });

  it('puts no transition or animation on .sb-panel', () => {
    const panelRules = rulesStyling('sb-panel');
    expect(panelRules.length).toBeGreaterThan(0);
    for (const r of panelRules) {
      for (const [p, v] of r.decls) {
        if (p.startsWith('transition') || p.startsWith('animation')) expect(v).toBe('none');
      }
    }
  });
});

describe('index.html viewport (Req 11.4)', () => {
  it('keeps pinch-zoom available', () => {
    const doc = new DOMParser().parseFromString(read('index.html'), 'text/html');
    const viewport = Array.from(doc.querySelectorAll('meta[name]')).filter((m) => m.getAttribute('name') === 'viewport');
    expect(viewport).toHaveLength(1);
    const content = (viewport[0].getAttribute('content') ?? '').toLowerCase().replace(/\s+/g, '');
    expect(content).not.toContain('maximum-scale');
    expect(content).not.toMatch(/user-scalable=(no|0)/);
  });
});

/** Rules outside any @media or @container block whose selector list contains exactly `selector`. */
function base(selector: string): Rule[] {
  return rules.filter((r) => !inMedia(r) && !inContainer(r) && r.selectors.includes(selector));
}

describe('Column heights (Req 4.3, 4.4, 15.6)', () => {
  it('declares the four Panel minimums on .sb-app with their values', () => {
    const app = base('.sb-app');
    const decl = (prop: string) => app.flatMap((r) => values(r, prop));
    expect(decl('--sb-preview-need')).toEqual(['calc(240px + 18rem)']);
    expect(decl('--sb-transcript-need')).toEqual(['calc(120px + 22rem)']);
    expect(decl('--sb-scenes-min')).toEqual(['13rem']);
    expect(decl('--sb-download-min')).toEqual(['10rem']);
  });

  it('sizes the medium Transcript row from the Transcript_Need and the Scenes_Minimum', () => {
    const panelRows = base('.sb-panels').flatMap((r) => values(r, 'grid-template-rows'));
    expect(panelRows.length).toBeGreaterThan(0);
    const last = panelRows[panelRows.length - 1];
    expect(last).toContain('var(--sb-transcript-need)');
    expect(last).toContain('var(--sb-scenes-min)');
    expect(last).toContain('1fr');
  });

  it('limits the Download_Panel height only outside compact', () => {
    const selector = ".sb-app:not([data-layout='compact']) .sb-column > .sb-panel--download";
    const limited = base(selector);
    const maxHeights = limited.flatMap((r) => values(r, 'max-height'));
    expect(maxHeights).toHaveLength(1);
    expect(maxHeights[0]).toContain('var(--sb-download-min)');
    expect(maxHeights[0]).toContain('50%');
    expect(maxHeights[0]).toContain('var(--sb-preview-need)');

    for (const r of rulesStyling('sb-panel--download')) {
      if (r.selectors.includes(selector)) continue;
      expect(values(r, 'max-height')).toEqual([]);
    }
  });

  it('keeps the Stage_Region min-height at 120px', () => {
    expect(base('.sb-player__stage-region').some((r) => has(r, 'min-height', /^120px$/))).toBe(true);
  });
});

describe('Ratio_Options (Req 16.1, 16.2, 16.4, 16.8)', () => {
  const ratioRules = rules.filter((r) => r.selectors.some((s) => /\.sb-ratio[\w-]*/.test(subject(s))));

  it('never truncates a Ratio_Option with an ellipsis', () => {
    expect(ratioRules.length).toBeGreaterThan(0);
    for (const r of ratioRules) expect(values(r, 'text-overflow')).not.toContain('ellipsis');
  });

  it('lays the Ratio_Options out in one row of four', () => {
    expect(base('.sb-ratio__options').some((r) => has(r, 'grid-template-columns', /repeat\(4/))).toBe(true);
  });

  it('switches to two columns with the Ratio_Platforms shown below 26rem', () => {
    const narrow = rules.filter((r) => atRulesOf(r, 'container').some((a) => a.includes('26rem')));
    expect(
      narrow.some(
        (r) => r.selectors.includes('.sb-ratio__options') && has(r, 'grid-template-columns', /repeat\(2/),
      ),
    ).toBe(true);
    expect(
      narrow.some((r) => r.selectors.includes('.sb-ratio__platforms') && has(r, 'position', /^static$/)),
    ).toBe(true);
  });

  it('visually hides the Ratio_Platforms in the one-row layout', () => {
    expect(base('.sb-ratio__platforms').some((r) => has(r, 'clip', /^(?!auto$)\S/))).toBe(true);
  });

  it('keeps each Ratio_Option at least 44px tall', () => {
    expect(base('.sb-ratio__option').some((r) => has(r, 'min-height', /^44px$/))).toBe(true);
  });
});
