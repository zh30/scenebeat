// Capture planner of the Render_Script: turns one App_State of the Showcase_Definition
// into the user-equivalent steps that put the Production_Build into that state
// (criterion 2.3), plus the in-page checks run before a capture (criteria 2.5, 5.8,
// 5.9) and the text measurement of a rendered Showcase_Template (criterion 5.11).
// Pure: no I/O, no clock. The page sources are plain JavaScript strings, so the same
// text runs in Chrome (Runtime.evaluate) and in a jsdom test (new Function).

import type { AspectRatioId } from '../../src/core/aspectRatio.ts';
import type { PanelId } from '../../src/core/panelState.ts';
import type { SceneTemplate } from '../../src/core/types.ts';
import { TEMPLATE_LABELS } from '../../src/components/templateLabels.ts';
import type { AppState, CaptureTarget, FormFactor } from '../../src/pwa/showcase.ts';

export type Step =
  | { kind: 'viewport'; form: FormFactor }
  /** Clear local storage, then navigate to `./?action=sample`. */
  | { kind: 'reset-and-open' }
  | { kind: 'wait-for'; selector: string; label: string }
  /** Mouse click at the element centre; skipped when `skipIf` matches, or when `optional` and missing. */
  | { kind: 'click'; selector: string; label: string; skipIf?: string; optional?: boolean }
  /** Wheel the element's scroll region until the element is fully visible (at most 20 wheels). */
  | { kind: 'reveal'; selector: string; label: string }
  | { kind: 'hover'; selector: string; label: string }
  /** `Input.dispatchKeyEvent` keyDown (with `text` when given, so type-ahead sees a character), then keyUp. */
  | { kind: 'key'; key: string; text?: string; label: string }
  /** Hover `.sb-brand`, so no row or button shows a hover style. */
  | { kind: 'park' }
  /** `document.activeElement.blur()`. */
  | { kind: 'blur' }
  /** Wait SETTLE_WAIT_MS after the last interaction. */
  | { kind: 'settle' }
  | { kind: 'clean-check'; expect: CleanExpectation }
  | { kind: 'capture'; target: CaptureTarget };

/** What CLEAN_CHECK_SOURCE expects of the page; passed to it as `expect`. */
export interface CleanExpectation {
  layout: 'wide' | 'compact';
  ratio: AspectRatioId;
  presenting: boolean;
  panel?: PanelId;
  listAtTop?: boolean;
  /** The Current_Scene row must be edited (`.sb-list__item[data-current][data-edited]`). */
  editedCurrent?: boolean;
}

/** The Current_Scene row after a `retemplate`. */
export const EDITED_CURRENT_SELECTOR = '.sb-list__item[data-current][data-edited]';

/** Criterion 5.8 needs at least 1500 ms; Settle_Time is at most 1400 ms. */
export const SETTLE_WAIT_MS = 1600;
/** Gap between the two captures that must be byte-equal. */
export const STABLE_GAP_MS = 300;
/** Capture pairs tried before the frame counts as still animating. */
export const STABLE_ATTEMPTS = 3;

/** The capture targets of the Showcase_Set. */
export type ShowcaseCaptureTarget = Extract<CaptureTarget, 'frame' | 'stage' | 'surface'>;

export const CAPTURE_SELECTOR: Readonly<Record<ShowcaseCaptureTarget, string>> = Object.freeze({
  frame: ':root',
  stage: '.sb-player__screen',
  surface: '.sb-present',
});

/**
 * The selector of the element an App_State captures: frame ':root', stage
 * '.sb-player__screen', surface '.sb-present', panel `[data-panel="<panel>"]`
 * (`state.panel` required), player '.sb-player'.
 */
export function captureSelector(state: AppState): string {
  switch (state.capture) {
    case 'frame':
    case 'stage':
    case 'surface':
      return CAPTURE_SELECTOR[state.capture];
    case 'panel':
      if (state.panel === undefined) {
        throw new Error('App_State with capture "panel" needs a panel');
      }
      return `[data-panel="${state.panel}"]`;
    case 'player':
      return '.sb-player';
  }
}

const TAB_NAMES: Readonly<Record<PanelId, string>> = {
  transcript: 'Transcript',
  preview: 'Preview',
  scenes: 'Scenes',
  download: 'Download',
};

function tabStep(panel: PanelId): Step {
  return {
    kind: 'click',
    selector: `#sb-tab-${panel}`,
    label: `${TAB_NAMES[panel]} tab`,
    skipIf: `#sb-tab-${panel}[aria-selected="true"]`,
  };
}

function ratioStep(ratio: AspectRatioId): Step {
  return {
    kind: 'click',
    selector: `.sb-ratio__option[data-ratio="${ratio}"]`,
    label: `Aspect ratio ${ratio}`,
    skipIf: `.sb-ratio__option--checked[data-ratio="${ratio}"]`,
  };
}

const PAUSE_STEP: Step = {
  kind: 'click',
  selector: '.sb-play-button',
  label: 'Play/Pause button',
  skipIf: '.sb-play-button[aria-label="Play"]',
};

function selectSteps(state: AppState): Step[] {
  if (state.select === undefined) return [];
  const template = state.select;
  const selector = `.sb-list__item:has(.sb-chip[data-template="${template}"]) .sb-list__row`;
  const label = `Scene row (${template})`;
  const steps: Step[] = [
    { kind: 'reveal', selector, label },
    { kind: 'click', selector, label },
  ];
  if (state.retemplate !== undefined) steps.push(...retemplateSteps(state.retemplate));
  return steps;
}

/**
 * From the focused row button: Tab to its Template_Chip and type the lowercased first
 * letter of the template's label (type-ahead on the closed native select), then wait
 * for the Current_Scene row to be marked edited.
 */
function retemplateSteps(template: SceneTemplate): Step[] {
  const letter = TEMPLATE_LABELS[template].charAt(0).toLowerCase();
  return [
    { kind: 'key', key: 'Tab', label: 'Tab to Template_Chip' },
    { kind: 'key', key: letter, text: letter, label: `Type-ahead ${TEMPLATE_LABELS[template]}` },
    { kind: 'wait-for', selector: EDITED_CURRENT_SELECTOR, label: 'Edited current row' },
  ];
}

function panelWait(panel: PanelId): Step {
  const selector =
    panel === 'download' ? '[data-panel="download"] .sb-export-panel' : `[data-panel="${panel}"]`;
  return { kind: 'wait-for', selector, label: `${TAB_NAMES[panel]} panel` };
}

function compactSteps(state: AppState): Step[] {
  const finalPanel: PanelId = state.panel ?? 'preview';
  const steps: Step[] = [tabStep('preview'), ratioStep(state.ratio), PAUSE_STEP];
  if (state.select !== undefined) {
    steps.push(tabStep('scenes'), ...selectSteps(state));
    if (finalPanel !== 'scenes') steps.push(tabStep(finalPanel));
  } else if (finalPanel !== 'preview') {
    steps.push(tabStep(finalPanel));
  }
  steps.push({ kind: 'park' }, { kind: 'blur' });
  return steps;
}

function wideSteps(state: AppState): Step[] {
  const steps: Step[] = [ratioStep(state.ratio), PAUSE_STEP];
  steps.push(...selectSteps(state));
  if (state.panel !== undefined) steps.push(panelWait(state.panel));
  if (state.present === true) {
    // The pointer stays over the Presenter_Controls, which keeps them shown.
    steps.push(
      { kind: 'click', selector: '.sb-present-button', label: 'Present button' },
      { kind: 'wait-for', selector: '.sb-present', label: 'Presentation_Surface' },
      { kind: 'hover', selector: '.sb-present__position', label: 'Presenter_Controls position' },
    );
  } else {
    steps.push({ kind: 'park' }, { kind: 'blur' });
  }
  return steps;
}

/** The steps of one App_State, in the order of the design's capture plan table. */
export function planCapture(state: AppState, form: FormFactor): Step[] {
  const expect: CleanExpectation = {
    layout: state.layout,
    ratio: state.ratio,
    presenting: state.present === true,
  };
  if (state.layout === 'compact') expect.panel = state.panel ?? 'preview';
  else if (state.panel !== undefined) expect.panel = state.panel;
  if (state.listAtTop === true) expect.listAtTop = true;
  if (state.select !== undefined && state.retemplate !== undefined) expect.editedCurrent = true;

  return [
    { kind: 'viewport', form },
    { kind: 'reset-and-open' },
    {
      kind: 'wait-for',
      selector: `.sb-app[data-layout="${state.layout}"]`,
      label: `App frame (${state.layout} layout)`,
    },
    { kind: 'wait-for', selector: '.sb-list__item', label: 'Scene row' },
    { kind: 'click', selector: '.sb-install__dismiss', label: 'Dismiss install button', optional: true },
    ...(state.layout === 'compact' ? compactSteps(state) : wideSteps(state)),
    { kind: 'settle' },
    { kind: 'clean-check', expect },
    { kind: 'capture', target: state.capture },
  ];
}

/**
 * Plain JavaScript body run as `new Function('expect', CLEAN_CHECK_SOURCE)(expect)` in
 * the page, with `expect` a CleanExpectation. Returns a string[] of violations; empty
 * means the page is ready to capture.
 */
export const CLEAN_CHECK_SOURCE = String.raw`
var violations = [];
var doc = document;
function has(selector) { return doc.querySelector(selector) !== null; }
if (has('[data-testid="scene-view"]')) violations.push('Fallback_View is shown instead of the canvas stage');
if (!has('canvas.sb-stage-canvas')) violations.push('no canvas stage (canvas.sb-stage-canvas)');
if (has('.sb-player__empty')) violations.push('the stage is empty (.sb-player__empty)');
if (has('.sb-play-button[aria-label="Pause"]')) violations.push('playback is playing');
if (has('.sb-install')) violations.push('Install_UI is visible (.sb-install)');
if (has('.sb-ios-row')) violations.push('iOS install row is visible (.sb-ios-row)');
var noticeArea = doc.querySelector('.sb-notice-area');
if (noticeArea !== null && noticeArea.children.length > 0) violations.push('Notice_Area shows a notice');
if (has('.sb-toast')) violations.push('Update_Prompt is visible (.sb-toast)');
if (has('.sb-dialog__title')) violations.push('Replace_Confirmation is visible');
if (has('.sb-export-panel__unsupported')) violations.push('video export is reported as unsupported');
try {
  if (has(':focus-visible')) violations.push('an element shows a focus ring (:focus-visible)');
} catch (e) {}
var active = doc.activeElement;
if (active !== null && active !== doc.body && typeof active.matches === 'function' &&
    active.matches('textarea, input, [contenteditable]:not([contenteditable="false"])')) {
  violations.push('a text field has focus (' + active.tagName.toLowerCase() + ')');
}
var app = doc.querySelector('.sb-app');
var layout = app === null ? null : app.getAttribute('data-layout');
if (layout !== expect.layout) violations.push('layout is ' + layout + ', expected ' + expect.layout);
var checked = doc.querySelector('.sb-ratio__option--checked');
var ratio = checked === null ? null : checked.getAttribute('data-ratio');
if (ratio !== expect.ratio) violations.push('aspect ratio is ' + ratio + ', expected ' + expect.ratio);
if (expect.layout === 'compact' && expect.panel) {
  var tab = doc.getElementById('sb-tab-' + expect.panel);
  if (tab === null || tab.getAttribute('aria-selected') !== 'true') {
    violations.push('the ' + expect.panel + ' tab is not selected');
  }
}
if (expect.presenting && !has('.sb-present[data-controls="shown"]')) {
  violations.push('Presenter_Controls are hidden or the Presentation_Surface is missing');
}
if (expect.listAtTop) {
  var rows = doc.querySelector('.sb-list__rows');
  if (rows === null) violations.push('scene list (.sb-list__rows) is missing');
  else if (rows.scrollTop !== 0) violations.push('scene list is scrolled to ' + rows.scrollTop + ', expected 0');
}
if (expect.editedCurrent && !has('.sb-list__item[data-current][data-edited]')) {
  violations.push('the current scene row is not edited (.sb-list__item[data-current][data-edited])');
}
return violations;
`;

/** The result type of TEXT_MEASURE_SOURCE, checked by `checkTextFit`. */
export type { TextMeasure } from './composition.ts';

/**
 * Plain JavaScript body run in a rendered Showcase_Template; returns TextMeasure[]
 * (`{ role, fontPx, lines, overflows }`) for `.headline` and
 * `.subline`. Lines are the distinct rounded `top` values of the text's client rects;
 * `overflows` is set when the `.text` box scrolls by more than 0.5 px or the element
 * sticks out of it. Throws when an element is missing.
 */
export const TEXT_MEASURE_SOURCE = String.raw`
var box = document.querySelector('.text');
if (box === null) throw new Error('Showcase_Template has no .text box');
var boxRect = box.getBoundingClientRect();
var boxOverflows = box.scrollHeight > box.clientHeight + 0.5 || box.scrollWidth > box.clientWidth + 0.5;
var roles = ['headline', 'subline'];
var measures = [];
for (var i = 0; i < roles.length; i++) {
  var role = roles[i];
  var el = box.querySelector('.' + role);
  if (el === null) throw new Error('Showcase_Template has no .' + role);
  var range = document.createRange();
  range.selectNodeContents(el);
  var rects = range.getClientRects();
  var tops = {};
  var lines = 0;
  for (var j = 0; j < rects.length; j++) {
    var r = rects[j];
    if (r.width <= 0 || r.height <= 0) continue;
    var top = String(Math.round(r.top));
    if (!tops[top]) { tops[top] = true; lines++; }
  }
  var rect = el.getBoundingClientRect();
  var sticksOut = rect.left < boxRect.left - 0.5 || rect.top < boxRect.top - 0.5 ||
    rect.right > boxRect.right + 0.5 || rect.bottom > boxRect.bottom + 0.5;
  measures.push({
    role: role,
    fontPx: parseFloat(getComputedStyle(el).fontSize),
    lines: lines,
    overflows: boxOverflows || sticksOut,
  });
}
return measures;
`;
