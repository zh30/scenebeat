/**
 * Scene_Motion (scenebeat-scene-visuals Requirements 12 to 16): a motion plan
 * per Scene and layout, and the Element_State of every element at any elapsed
 * time. Frames are pure functions of time, so the Player and the
 * Video_Renderer draw identical frames.
 */
import { countUpEligible, formatCountUp } from './countUp';
import { EASE, type EaseName } from './easing';
import { parseValueParts, type SceneVariantInfo } from './sceneVariant';
import type { LayoutElement, SceneLayout } from './sceneLayout';

export type MotionMode = 'full' | 'reduced';

/** Exit_Duration in ms. */
export const EXIT_MS = 240;
/** Reduced-motion fade in ms (Requirement 16.1). */
export const REDUCED_FADE_MS = 200;
/** Glow rise in ms (Requirement 13.1). */
export const GLOW_RISE_MS = 600;
/** Marker halo breathing (Requirement 15.3). */
export const HALO_PERIOD_MS = 2400;
export const HALO_BASE = 0.35;
export const HALO_AMPLITUDE = 0.12;
/** Total glow drift as a fraction of the frame width (Requirement 15.2). */
export const GLOW_DRIFT = 0.03;
/** Upward exit offset in px (Requirement 12.7). */
export const EXIT_RISE_PX = 12;

export type EntryKind = 'fade-up' | 'draw' | 'pop' | 'count' | 'static';

export interface PlanEntry {
  startMs: number;
  durMs: number;
  ease: EaseName;
  kind: EntryKind;
  /** Entrance offset in px (positive: from below). */
  fromDy: number;
  /** Entrance scale. */
  fromScale: number;
  /** True for keyword emphasis reveals (Requirement 13.5, 13.6). */
  reveal: boolean;
}

export interface MotionPlan {
  durationMs: number;
  settleMs: number;
  exitStartMs: number | null;
  glowDir: 1 | -1;
  frameWidth: number;
  /** Aligned with `layout.elements`. */
  entries: PlanEntry[];
  countUp: { elementIndex: number; startMs: number; durMs: number; numberPart: string } | null;
  /** Index of the timeline Marker, for the idle halo. */
  haloIndex: number | null;
}

/** Settle_Time: `min(1400, 0.4 × D)`. */
export function settleTime(durationMs: number): number {
  return Math.min(1400, 0.4 * durationMs);
}

/**
 * Entrance starts of `n` elements of one sequence: 60 to 90 ms apart, every
 * start at most 700 and at most `settle - 300`; elements share a start when
 * they would not fit otherwise (Requirement 12.3).
 */
export function staggerStarts(n: number, settleMs: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const cap = Math.max(0, Math.min(700, settleMs - 300));
  const g = Math.min(90, Math.floor(cap / (n - 1)));
  if (g >= 60) return Array.from({ length: n }, (_, i) => i * g);
  const slots = Math.floor(cap / 60) + 1;
  return Array.from({ length: n }, (_, i) => 60 * Math.floor((i * slots) / n));
}

interface Nominal {
  kind: EntryKind;
  durMs: number;
  ease: EaseName;
  fromDy: number;
  fromScale: number;
}

const FADE_UP: Nominal = { kind: 'fade-up', durMs: 450, ease: 'expoOut', fromDy: 24, fromScale: 1 };
const HERO: Nominal = { kind: 'fade-up', durMs: 600, ease: 'expoOut', fromDy: 32, fromScale: 0.96 };
const DRAW: Nominal = { kind: 'draw', durMs: 500, ease: 'quartOut', fromDy: 0, fromScale: 1 };
const POP: Nominal = { kind: 'pop', durMs: 450, ease: 'popOut', fromDy: 0, fromScale: 0.9 };
const NODES: Nominal = { kind: 'pop', durMs: 300, ease: 'expoOut', fromDy: 0, fromScale: 0.9 };

function nominalFor(el: LayoutElement): Nominal {
  switch (el.type) {
    case 'value':
      return HERO;
    case 'text':
      if (el.role === 'mark') return POP;
      return el.role === 'hero' ? HERO : FADE_UP;
    case 'arrow':
      return { ...FADE_UP, fromDy: el.direction === 'up' ? 16 : -16 };
    case 'bar':
    case 'rule':
    case 'track':
      return DRAW;
    case 'nodes':
      return NODES;
    case 'marker':
      return POP;
    case 'emphasis':
      return DRAW;
  }
}

/** Builds the motion plan of a laid-out Scene. Pure. */
export function buildMotionPlan(
  layout: SceneLayout,
  variant: SceneVariantInfo,
  sceneIndex: number,
  durationMs: number,
  isLast: boolean,
): MotionPlan {
  const settleMs = settleTime(durationMs);
  const entries: PlanEntry[] = new Array(layout.elements.length);
  const seq = layout.elements.map((el, i) => ({ el, i })).filter(({ el }) => el.type !== 'emphasis');
  const starts = staggerStarts(seq.length, settleMs);
  seq.forEach(({ el, i }, k) => {
    const n = nominalFor(el);
    const startMs = starts[k];
    const durMs = Math.min(Math.max(n.durMs, 300), Math.max(300, Math.min(600, settleMs - startMs)));
    entries[i] = { startMs, durMs, ease: n.ease, kind: n.kind, fromDy: n.fromDy, fromScale: n.fromScale, reveal: false };
  });

  // Keyword reveals (Requirement 13.5, 13.6).
  const reveals = layout.elements.map((el, i) => ({ el, i })).filter(({ el }) => el.type === 'emphasis');
  if (reveals.length > 0) {
    const m = reveals.length;
    const r0 = Math.max(250, Math.ceil(0.3 * settleMs));
    let dur = 300;
    if (r0 + dur + (m - 1) * 140 > settleMs) dur = 240;
    const spacing = m > 1 ? Math.min(300, Math.max(140, Math.floor((settleMs - r0 - dur) / (m - 1)))) : 0;
    reveals.forEach(({ i }, k) => {
      entries[i] = { startMs: r0 + k * spacing, durMs: dur, ease: 'quartOut', kind: 'draw', fromDy: 0, fromScale: 1, reveal: true };
    });
  }

  // Count-up with the value entrance (Requirement 14.1, 14.2).
  let countUp: MotionPlan['countUp'] = null;
  const valueIndex = layout.elements.findIndex((e) => e.type === 'value');
  if (valueIndex >= 0 && variant.template === 'big-number' && !layout.truncated) {
    const el = layout.elements[valueIndex];
    if (el.type === 'value' && countUpEligible(parseValueParts(el.numberPart))) {
      const startMs = entries[valueIndex].startMs;
      countUp = { elementIndex: valueIndex, startMs, durMs: Math.min(1000, 0.3 * durationMs, settleMs - startMs), numberPart: el.numberPart };
    }
  }
  const haloIndex = layout.elements.findIndex((e) => e.type === 'marker');
  return {
    durationMs,
    settleMs,
    exitStartMs: isLast ? null : durationMs - EXIT_MS,
    glowDir: sceneIndex % 2 === 0 ? 1 : -1,
    frameWidth: layout.width,
    entries,
    countUp,
    haloIndex: haloIndex >= 0 ? haloIndex : null,
  };
}

export interface ElementState {
  opacity: number;
  dy: number;
  scale: number;
  /** Draw progress, 0 to 1. */
  progress: number;
  /** Marker halo opacity. */
  halo: number;
  /** Count-up Number_Part string, or null for the final value. */
  text: string | null;
}

export interface FrameState {
  /** Whole-scene opacity (reduced mode fade); 1 in full mode. */
  layer: number;
  glow: { intensity: number; dx: number };
  elements: ElementState[];
}

const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x);

function blank(): ElementState {
  return { opacity: 1, dy: 0, scale: 1, progress: 1, halo: HALO_BASE, text: null };
}

/**
 * Element_State of every element at elapsed time `tMs`. Pure; `out` lets a
 * caller reuse one FrameState between frames.
 */
export function evaluateFrame(plan: MotionPlan, layout: SceneLayout, tMs: number, mode: MotionMode, out?: FrameState): FrameState {
  const n = layout.elements.length;
  const frame: FrameState = out ?? { layer: 1, glow: { intensity: 1, dx: 0 }, elements: [] };
  if (frame.elements.length !== n) frame.elements = Array.from({ length: n }, blank);
  const t = Math.min(Math.max(tMs, 0), plan.durationMs);

  if (mode === 'reduced') {
    frame.layer = Math.min(1, t / REDUCED_FADE_MS);
    frame.glow.intensity = 1;
    frame.glow.dx = 0;
    for (const s of frame.elements) {
      s.opacity = 1;
      s.dy = 0;
      s.scale = 1;
      s.progress = 1;
      s.halo = HALO_BASE;
      s.text = null;
    }
    return frame;
  }

  const exitQ = plan.exitStartMs === null ? 0 : clamp01((t - plan.exitStartMs) / EXIT_MS);
  const exitE = exitQ > 0 ? EASE.exitIn(exitQ) : 0;
  const keep = 1 - exitE;
  frame.layer = 1;
  frame.glow.intensity = EASE.expoOut(clamp01(t / GLOW_RISE_MS)) * keep;
  frame.glow.dx = plan.glowDir * GLOW_DRIFT * plan.frameWidth * (t / plan.durationMs);

  const cu = plan.countUp;
  const countP = cu ? EASE.quartOut(clamp01((t - cu.startMs) / cu.durMs)) : 1;
  for (let i = 0; i < n; i += 1) {
    const entry = plan.entries[i];
    const s = frame.elements[i];
    const p = clamp01((t - entry.startMs) / entry.durMs);
    const e = p === 0 ? 0 : p === 1 ? 1 : EASE[entry.ease](p);
    s.opacity = clamp01(e) * keep;
    s.dy = entry.fromDy * (1 - e) - EXIT_RISE_PX * exitE;
    s.scale = entry.fromScale + (1 - entry.fromScale) * e;
    s.progress = clamp01(e);
    s.halo = HALO_BASE;
    s.text = null;
    const el = layout.elements[i];
    if (el.type === 'bar' && el.mode === 'count' && cu) s.progress = countP;
    if (cu && i === cu.elementIndex && countP < 1) s.text = formatCountUp(cu.numberPart, countP);
  }
  if (plan.haloIndex !== null && t > plan.settleMs) {
    const phase = (2 * Math.PI * (t - plan.settleMs)) / HALO_PERIOD_MS;
    frame.elements[plan.haloIndex].halo = HALO_BASE + HALO_AMPLITUDE * Math.sin(phase);
  }
  return frame;
}
