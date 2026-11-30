// Unit tests for the stage controller (scenebeat-scene-visuals Requirements 16.5, 17.2, 17.3, 18).
import { describe, expect, it } from 'vitest';
import { assignTemplate } from '../src/core/assignTemplate';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import type { Scene } from '../src/core/types';
import { fallbackMeasure } from '../src/video/measure';
import type { PaintSource } from '../src/video/scenePainter';
import { createStageController } from '../src/video/stageController';
import { createManualStage } from './manualStage';
import { framesOf, withoutScale } from './recordingContext';

function src(text: string, durationMs = 3000, ratio: '16:9' | '9:16' = '16:9', isLast = false): PaintSource {
  const a = assignTemplate(text);
  const scene = { index: 0, text, template: a.template, durationMs, data: a.data } as Scene;
  const variant = detectVariant(scene);
  const layout = layoutScene(scene, variant, ratio, fallbackMeasure);
  return { layout, plan: buildMotionPlan(layout, variant, 0, durationMs, isLast), template: scene.template };
}

function setup(dpr = 1) {
  const stage = createManualStage({ dpr });
  const c = createStageController(stage.deps);
  const canvas = { width: 0, height: 0 };
  c.setCanvas(canvas);
  return { stage, c, canvas };
}

describe('stage controller', () => {
  it('sizes the backing store to css × dpr, capped at 2, and repaints on resize', () => {
    const { stage, c, canvas } = setup(3);
    c.setInput(src('Lisa Su said, "We ship."'), 'a', { playing: false, remainingMs: 3000 });
    stage.rec.reset();
    c.setSize(480, 270);
    expect(canvas).toEqual({ width: 960, height: 540 });
    expect(stage.rec.calls[0]).toBe('setTransform(0.5,0,0,0.5,0,0)');
    c.setSize(0, 0);
    expect(canvas.width).toBe(960);
  });

  it('requests frames while playing until the scene ends', () => {
    const { stage, c } = setup();
    c.setSize(480, 270);
    c.setInput(src('Lisa Su said, "We ship."'), 'a', { playing: true, remainingMs: 3000 });
    for (let t = 16; t <= 2984; t += 16) {
      stage.advanceTo(t);
      expect(stage.pendingCount()).toBe(1);
    }
    stage.advanceTo(3000);
    expect(stage.pendingCount()).toBe(0);
  });

  it('freezes on pause and shows the Exit_Start frame for a pause during the exit', () => {
    const { stage, c } = setup();
    c.setSize(480, 270);
    const s = src('Lisa Su said, "We ship."');
    c.setInput(s, 'a', { playing: true, remainingMs: 3000 });
    stage.advanceTo(2900);
    c.setInput(s, 'a', { playing: false, remainingMs: 100 });
    expect(c.elapsed()).toBe(2760);
    stage.advanceTo(2916);
    expect(stage.pendingCount()).toBe(0);
  });

  it('replays the entrance once after a paused scene change, then stops', () => {
    const { stage, c } = setup();
    c.setSize(480, 270);
    c.setInput(src('Lisa Su said, "We ship."'), 'a', { playing: false, remainingMs: 3000 });
    let frames = 0;
    for (let t = 16; t < 3000 && stage.pendingCount() > 0; t += 16) {
      stage.advanceTo(t);
      frames += 1;
    }
    expect(c.elapsed()).toBe(1200);
    expect(frames).toBeGreaterThan(50);
    expect(stage.pendingCount()).toBe(0);
  });

  it('keeps the elapsed time when only the ratio changes', () => {
    const { stage, c } = setup();
    c.setSize(480, 270);
    c.setInput(src('Lisa Su said, "We ship."'), 'a', { playing: true, remainingMs: 3000 });
    stage.advanceTo(1000);
    c.setInput(src('Lisa Su said, "We ship."', 3000, '9:16'), 'a', { playing: true, remainingMs: 3000 });
    expect(c.elapsed()).toBe(1000);
  });

  it('applies a reduced-motion change on the next frame', () => {
    const { stage, c } = setup();
    c.setSize(480, 270);
    c.setInput(src('Lisa Su said, "We ship."'), 'a', { playing: false, remainingMs: 3000 });
    stage.advanceTo(5000);
    stage.rec.reset();
    c.setMotionMode('reduced');
    expect(stage.pendingCount()).toBe(1);
    stage.advanceTo(5016);
    expect(framesOf(stage.rec.calls)).toHaveLength(1);
  });

  describe('suspension (scenebeat-presenter-mode Requirements 3.6, 8.3)', () => {
    const QUOTE = 'Lisa Su said, "We ship."';

    /** The Settled_Frame: the last frame a paused scene paints once its entrance has run. */
    function settledFrame(): string[] {
      const { stage, c } = setup();
      c.setSize(480, 270);
      c.setInput(src(QUOTE), 'a', { playing: false, remainingMs: 3000 });
      for (let t = 16; stage.pendingCount() > 0; t += 16) {
        stage.rec.reset();
        stage.advanceTo(t);
      }
      const frames = framesOf(stage.rec.calls);
      return withoutScale(frames[frames.length - 1] ?? []);
    }

    it('cancels the pending frame and paints nothing on setInput or setSize, while the clock still updates', () => {
      const { stage, c, canvas } = setup();
      c.setSize(480, 270);
      c.setInput(src(QUOTE), 'a', { playing: true, remainingMs: 3000 });
      stage.advanceTo(400);
      expect(stage.pendingCount()).toBe(1);
      const cancelledBefore = stage.cancelled.length;
      stage.rec.reset();
      c.suspend();
      expect(stage.pendingCount()).toBe(0);
      expect(stage.cancelled.length).toBe(cancelledBefore + 1);

      stage.advanceTo(1000);
      c.setInput(src(QUOTE), 'a', { playing: false, remainingMs: 2000 });
      c.setSize(960, 540);
      expect(canvas).toEqual({ width: 960, height: 540 });
      expect(stage.rec.calls).toEqual([]);
      expect(stage.pendingCount()).toBe(0);
      expect(c.elapsed()).toBe(1000);

      c.setInput(src('Revenue grew 40% in 2024.'), 'b', { playing: true, remainingMs: 3000 });
      stage.advanceTo(1500);
      expect(c.elapsed()).toBe(500);
      expect(stage.rec.calls).toEqual([]);
      expect(stage.pendingCount()).toBe(0);
    });

    it('resumeSettled paints the Settled_Frame once and requests no frames', () => {
      const { stage, c } = setup();
      c.setSize(480, 270);
      c.setInput(src(QUOTE), 'a', { playing: false, remainingMs: 3000 });
      c.suspend();
      stage.advanceTo(100);
      stage.rec.reset();
      c.resumeSettled();
      const frames = framesOf(stage.rec.calls);
      expect(frames).toHaveLength(1);
      expect(withoutScale(frames[0] ?? [])).toEqual(settledFrame());
      expect(c.elapsed()).toBe(1200);
      expect(stage.pendingCount()).toBe(0);
      stage.advanceTo(5000);
      expect(c.elapsed()).toBe(1200);
      expect(framesOf(stage.rec.calls)).toHaveLength(1);
    });

    it('resumeSettled jumps to the Settle_Time when the clock was mid-entrance while playing', () => {
      const { stage, c } = setup();
      c.setSize(480, 270);
      c.setInput(src(QUOTE), 'a', { playing: true, remainingMs: 3000 });
      stage.advanceTo(300);
      c.suspend();
      stage.advanceTo(320);
      expect(c.elapsed()).toBe(320);
      stage.rec.reset();
      c.resumeSettled();
      const frames = framesOf(stage.rec.calls);
      expect(frames).toHaveLength(1);
      expect(withoutScale(frames[0] ?? [])).toEqual(settledFrame());
      expect(c.elapsed()).toBe(1200);
      expect(stage.pendingCount()).toBe(0);
    });
  });

  it('cancels the pending frame on dispose', () => {
    const { stage, c } = setup();
    c.setSize(480, 270);
    c.setInput(src('Lisa Su said, "We ship."'), 'a', { playing: true, remainingMs: 3000 });
    expect(stage.pendingCount()).toBe(1);
    c.dispose();
    expect(stage.pendingCount()).toBe(0);
    expect(stage.cancelled).toHaveLength(1);
  });
});
