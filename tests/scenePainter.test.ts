// Unit tests for the Scene_Painter (scenebeat-scene-visuals Requirements 2.7, 7, 14.6, 19.4).
import { describe, expect, it } from 'vitest';
import { assignTemplate } from '../src/core/assignTemplate';
import type { AspectRatioId } from '../src/core/aspectRatio';
import { layoutScene } from '../src/core/sceneLayout';
import { buildMotionPlan } from '../src/core/sceneMotion';
import { detectVariant } from '../src/core/sceneVariant';
import { deriveData } from '../src/core/deriveData';
import { computeDuration } from '../src/core/duration';
import type { Scene } from '../src/core/types';
import { fallbackMeasure } from '../src/video/measure';
import { createScenePainter, type PaintSource } from '../src/video/scenePainter';
import { createRecordingContext } from './recordingContext';

export function sourceFor(scene: Scene, ratio: AspectRatioId = '16:9', isLast = false): PaintSource {
  const variant = detectVariant(scene);
  const layout = layoutScene(scene, variant, ratio, fallbackMeasure);
  return { layout, plan: buildMotionPlan(layout, variant, scene.index, scene.durationMs, isLast), template: scene.template };
}

function scene(text: string, durationMs = 3500, data?: Scene['data']): Scene {
  const a = assignTemplate(text);
  return { index: 0, text, template: a.template, durationMs, data: data ?? a.data } as Scene;
}

const painter = () => createScenePainter({ createTile: () => ({}) as CanvasImageSource });

describe('Scene_Painter', () => {
  it('starts with the backing-store transform and draws the background layers in order', () => {
    const rec = createRecordingContext();
    painter().paint(rec.ctx, sourceFor(scene('用户增长了 35%。')), 1400, 'full', 0.5);
    expect(rec.calls[0]).toBe('setTransform(0.5,0,0,0.5,0,0)');
    const order = rec.calls.filter((c) => /^create(Linear|Radial)Gradient|^createPattern/.test(c));
    expect(order).toEqual([
      'createLinearGradient(0,0,0,1080)',
      'createRadialGradient(0,0,0,0,0,1)',
      'createPattern(repeat)',
      expect.stringMatching(/^createRadialGradient\(960,540,/),
    ]);
  });

  it('keeps the draw-call budget', () => {
    const rec = createRecordingContext();
    const p = painter();
    for (const t of [0, 300, 700, 1400, 3400]) {
      rec.reset();
      p.paint(rec.ctx, sourceFor(scene('Creators love rhythm and story.', 3500, { keywords: ['Creators', 'rhythm', 'story'] })), t, 'full', 1);
      expect(rec.calls.filter((c) => c.startsWith('create') && c.includes('Gradient')).length).toBeLessThanOrEqual(4);
      expect(rec.calls.filter((c) => c.startsWith('createPattern')).length).toBeLessThanOrEqual(1);
      expect(rec.calls.length).toBeLessThanOrEqual(250);
      const fonts = rec.calls.filter((c) => c.startsWith('font='));
      expect(new Set(fonts).size).toBe(fonts.length);
    }
  });

  it('draws an up arrow and a down arrow as filled paths', () => {
    for (const [text, color] of [['用户增长了 35%。', '#5fd38d'], ['成本降低了 20%。', '#ff7b72']] as const) {
      const rec = createRecordingContext();
      painter().paint(rec.ctx, sourceFor(scene(text)), 1400, 'full', 1);
      const i = rec.calls.indexOf(`fillStyle=${color}`);
      expect(i).toBeGreaterThan(0);
      expect(rec.calls.slice(i + 1, i + 7).map((c) => c.split('(')[0])).toEqual(['beginPath', 'moveTo', 'lineTo', 'lineTo', 'closePath', 'fill']);
    }
  });

  it('keeps the Prefix and Suffix where they are during the count-up', () => {
    const s = scene('We raised $3.5 million.');
    const src = sourceFor(s);
    const affix = (t: number) => {
      const rec = createRecordingContext();
      painter().paint(rec.ctx, src, t, 'full', 1);
      return rec.calls.filter((c) => c.startsWith('fillText($,') || c.startsWith('fillText( million,'));
    };
    expect(affix(400)).toEqual(affix(1400));
  });

  it('draws the last scene at its end with full opacity', () => {
    const src = sourceFor(scene('Lisa Su said, "We ship."', 3000), '16:9', true);
    const rec = createRecordingContext();
    painter().paint(rec.ctx, src, 3000, 'full', 1);
    expect(rec.calls.some((c) => c.startsWith('fillText(We ship.'))).toBe(true);
  });
});

// Draw-call snapshot matrix (Requirement 21.4): 17 Scenes, one snapshot file per Aspect_Ratio.
function forced(template: Scene['template'], text: string, durationMs = 3500): Scene {
  return { index: 0, text, template, durationMs, data: deriveData(template, text) } as Scene;
}

const auto = (text: string): Scene => scene(text, computeDuration(text));

const MATRIX: ReadonlyArray<readonly [name: string, scene: Scene, variant: string]> = [
  ['big-number currency', auto('We raised $3.5 million.'), 'currency'],
  ['big-number percent', auto('Costs fell 20% and rose again.'), 'percent'],
  ['big-number multiplier', auto('It is 5x faster.'), 'multiplier'],
  ['big-number scaled-count', auto('我们有 3 亿用户。'), 'scaled-count'],
  ['big-number plain', auto('More than 300 people came.'), 'plain'],
  ['big-number up', auto('用户增长了 35%。'), 'percent'],
  ['big-number down', auto('Teams shipped 45% fewer bugs.'), 'percent'],
  ['quote short speaker', auto('Lisa Su said, "We ship."'), 'short'],
  ['quote short', auto('「慢慢来」'), 'short'],
  ['quote long speaker', auto('Our guest said, "Every haunted project starts with a single clear spec and a calm team."'), 'long'],
  ['quote long', auto('“每一个让人害怕的项目，都是从一份清楚的需求和一支冷静的团队开始的。”'), 'long'],
  ['timeline year', auto('In 2025 we started.'), 'year'],
  ['timeline date', auto('2025年3月5日我们发布了。'), 'date'],
  ['timeline sequence', auto('首先，我们写需求。'), 'sequence'],
  ['timeline plain', forced('timeline', 'Revenue grew fast'), 'plain'],
  ['keyword statement', auto('Creators love rhythm and story.'), 'statement'],
  ['keyword question', forced('keyword-highlight', 'Why do great stories feel so easy?'), 'question'],
];

const SNAPSHOT_FILE: Record<AspectRatioId, string> = {
  '16:9': './__snapshots__/scenePainter.16x9.txt',
  '9:16': './__snapshots__/scenePainter.9x16.txt',
  '1:1': './__snapshots__/scenePainter.1x1.txt',
  '4:5': './__snapshots__/scenePainter.4x5.txt',
};

function record(src: PaintSource, t: number, mode: 'full' | 'reduced'): string[] {
  const rec = createRecordingContext(src.layout.width, src.layout.height);
  painter().paint(rec.ctx, src, t, mode, 1);
  return rec.calls;
}

describe('Scene_Painter snapshot matrix (Req 21.4)', () => {
  it('covers every Scene_Variant in the table', () => {
    expect(MATRIX).toHaveLength(17);
    for (const [name, s, variant] of MATRIX) {
      expect(detectVariant(s), name).toMatchObject({ template: s.template, variant });
    }
    const dirs = MATRIX.filter(([n]) => n.startsWith('big-number')).map(([, s]) => (detectVariant(s) as { direction: string }).direction);
    expect(dirs).toContain('up');
    expect(dirs).toContain('down');
  });

  it.each(Object.keys(SNAPSHOT_FILE) as AspectRatioId[])('matches the draw calls at %s', async (ratio) => {
    const out: string[] = [];
    let count = 0;
    for (const [name, s] of MATRIX) {
      const src = sourceFor(s, ratio);
      const { settleMs, durationMs } = src.plan;
      const points: Array<[number, 'full' | 'reduced']> =
        ratio === '16:9'
          ? [[0, 'full'], [settleMs / 2, 'full'], [settleMs, 'full'], [durationMs - 120, 'full'], [100, 'reduced'], [durationMs - 120, 'reduced']]
          : [[settleMs, 'full']];
      for (const [t, mode] of points) {
        out.push(`## ${name} | ${mode} | t=${Math.round(t)} of ${durationMs}`, ...record(src, t, mode), '');
        count += 1;
      }
    }
    expect(count).toBe(ratio === '16:9' ? 102 : 17);
    await expect(out.join('\n')).toMatchFileSnapshot(SNAPSHOT_FILE[ratio]);
  });
});
