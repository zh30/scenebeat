// Unit tests for the Scene_Motion (scenebeat-scene-visuals Requirements 12 to 16).
import { describe, expect, it } from 'vitest';
import { assignTemplate } from '../src/core/assignTemplate';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan, evaluateFrame, settleTime, staggerStarts } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import type { Scene } from '../src/core/types';
import { fallbackMeasure } from '../src/video/measure';

function setup(text: string, durationMs = 3500, isLast = false, data?: Scene['data']) {
  const a = assignTemplate(text);
  const scene = { index: 0, text, template: a.template, durationMs, data: data ?? a.data } as Scene;
  const variant = detectVariant(scene);
  const layout = layoutScene(scene, variant, '16:9', fallbackMeasure);
  const plan = buildMotionPlan(layout, variant, 0, durationMs, isLast);
  return { scene, layout, plan };
}

describe('staggerStarts (Req 12.3)', () => {
  it('spaces starts 60 to 90 ms apart and keeps them at or before 700 ms', () => {
    expect(staggerStarts(1, 1400)).toEqual([0]);
    expect(staggerStarts(4, 1400)).toEqual([0, 90, 180, 270]);
    expect(staggerStarts(12, 1400)).toEqual(Array.from({ length: 12 }, (_, i) => i * 63));
    const short = staggerStarts(10, settleTime(2000));
    expect(Math.max(...short)).toBeLessThanOrEqual(500);
    for (let i = 1; i < short.length; i += 1) expect([0, 60]).toContain(short[i] - short[i - 1]);
  });

  it('uses min(1400, 0.4 D) as the Settle_Time', () => {
    expect(settleTime(2000)).toBe(800);
    expect(settleTime(3500)).toBe(1400);
    expect(settleTime(8000)).toBe(1400);
  });
});

describe('entrance order per template (Req 13.2 to 13.5)', () => {
  it('enters big-number elements in layout order with the count-up on the value', () => {
    const { layout, plan } = setup('用户增长了 35%。');
    expect(layout.elements.map((e) => e.id)).toEqual(['arrow', 'value', 'bar', 'context-0']);
    expect(plan.entries.map((e) => e.startMs)).toEqual([0, 90, 180, 270]);
    expect(plan.countUp).toMatchObject({ elementIndex: 1, startMs: 90, numberPart: '35' });
    expect(plan.countUp!.durMs).toBe(1000);
  });

  it('pops the quote mark and the timeline marker', () => {
    const q = setup('Lisa Su said, "We ship."');
    expect(q.plan.entries[0]).toMatchObject({ kind: 'pop', ease: 'popOut', fromScale: 0.9 });
    const t = setup('2025年3月5日我们发布了。');
    const marker = t.layout.elements.findIndex((e) => e.type === 'marker');
    expect(t.plan.entries[marker]).toMatchObject({ kind: 'pop', ease: 'popOut' });
    expect(t.plan.entries[0]).toMatchObject({ kind: 'draw', ease: 'quartOut' });
  });

  it('reveals three keywords at 420, 720, and 1020 ms when the Settle_Time is 1400 ms', () => {
    const s: Scene['data'] = { keywords: ['Creators', 'rhythm', 'story'] };
    const { plan } = setup('Creators love rhythm and story.', 3500, false, s);
    const reveals = plan.entries.filter((e) => e.reveal);
    expect(reveals.map((e) => e.startMs)).toEqual([420, 720, 1020]);
    expect(reveals.every((e) => e.durMs === 300)).toBe(true);
  });

  it('skips the count-up for a 16-digit value', () => {
    const { plan } = setup('Total 1234567890123456 views.', 3500, false, { value: '1234567890123456' });
    expect(plan.countUp).toBeNull();
  });
});

describe('frames (Req 12.8, 16)', () => {
  it('has no exit on the last scene', () => {
    const { layout, plan } = setup('Lisa Su said, "We ship."', 3000, true);
    expect(plan.exitStartMs).toBeNull();
    const end = evaluateFrame(plan, layout, 3000, 'full');
    expect(end.elements.every((s) => s.opacity === 1)).toBe(true);
    expect(end.glow.intensity).toBeCloseTo(1);
  });

  it('fades the exit of a non-last scene to zero', () => {
    const { layout, plan } = setup('Lisa Su said, "We ship."', 3000);
    const end = evaluateFrame(plan, layout, 3000, 'full');
    expect(end.elements.every((s) => s.opacity === 0)).toBe(true);
    expect(end.glow.intensity).toBe(0);
  });

  it('fades the whole scene as one layer in reduced mode', () => {
    const { layout, plan } = setup('用户增长了 35%。');
    expect(evaluateFrame(plan, layout, 0, 'reduced').layer).toBe(0);
    expect(evaluateFrame(plan, layout, 100, 'reduced').layer).toBeCloseTo(0.5);
    const f = evaluateFrame(plan, layout, 200, 'reduced');
    expect(f.layer).toBe(1);
    expect(f.elements.every((s) => s.dy === 0 && s.scale === 1 && s.text === null)).toBe(true);
  });

  it('counts the number up and ends on the exact value', () => {
    const { layout, plan } = setup('We have 1,234,567 users.', 3500, false, { value: '1,234,567' });
    const mid = evaluateFrame(plan, layout, 400, 'full');
    const i = plan.countUp!.elementIndex;
    expect(mid.elements[i].text).not.toBeNull();
    expect(evaluateFrame(plan, layout, 1400, 'full').elements[i].text).toBeNull();
  });
});
