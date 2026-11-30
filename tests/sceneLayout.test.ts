// Unit tests for the Canvas_Layout (scenebeat-scene-visuals Requirements 1 to 5, 8, 10, 11).
import { describe, expect, it } from 'vitest';
import { assignTemplate } from '../src/core/assignTemplate';
import type { AspectRatioId } from '../src/core/aspectRatio';
import {
  contentZone,
  layoutScene,
  type LayoutElement,
  type SceneLayout,
  type TextElement,
} from '../src/core/sceneLayout';
import { detectVariant } from '../src/core/sceneVariant';
import type { Scene } from '../src/core/types';
import { fallbackMeasure } from '../src/video/measure';

function scene(text: string, over: Partial<Scene> = {}): Scene {
  const a = assignTemplate(text);
  return { index: 0, text, template: a.template, durationMs: 3000, data: a.data, ...over } as Scene;
}

function lay(s: Scene, ratio: AspectRatioId = '16:9'): SceneLayout {
  return layoutScene(s, detectVariant(s), ratio, fallbackMeasure);
}

const ids = (l: SceneLayout) => l.elements.map((e) => e.id);
const byId = <T extends LayoutElement['type']>(l: SceneLayout, id: string) =>
  l.elements.find((e) => e.id === id) as Extract<LayoutElement, { type: T }>;

describe('Content_Zone (Req 10.2)', () => {
  it('uses the 6% Safe_Area, and 12% top / 20% bottom for 9:16', () => {
    const w = contentZone('16:9');
    for (const [k, v] of Object.entries({ x: 115.2, y: 64.8, width: 1689.6, height: 950.4 })) {
      expect(w[k as keyof typeof w]).toBeCloseTo(v);
    }
    const z = contentZone('9:16');
    expect(z.y).toBeCloseTo(230.4);
    expect(z.height).toBeCloseTo(1920 - 230.4 - 384);
  });
});

describe('big-number layout (Req 1, 2)', () => {
  it('orders arrow, value, bar, and context, with a percent bar filled to the value', () => {
    const l = lay(scene('用户增长了 35%。'));
    expect(ids(l)).toEqual(['arrow', 'value', 'bar', 'context-0']);
    const bar = byId<'bar'>(l, 'bar');
    expect(bar.fill).toBeCloseTo(0.35);
    expect(bar.trackColor).not.toBeNull();
    expect(bar.mode).toBe('count');
    expect(byId<'arrow'>(l, 'arrow').direction).toBe('up');
  });

  it('draws two comparison bars for a multiplier and an accent bar otherwise', () => {
    const m = lay(scene('速度快了 4 倍。'));
    expect(byId<'bar'>(m, 'bar-0').fill).toBeCloseTo(0.25);
    expect(byId<'bar'>(m, 'bar-1').fill).toBe(1);
    const c = lay(scene('We raised $3.5 million.'));
    expect(ids(c)).not.toContain('arrow');
    expect(byId<'bar'>(c, 'bar').trackColor).toBeNull();
  });

  it('uses tabular digit cells, a 55% affix size, and the value in accent in the context', () => {
    const l = lay(scene('We raised $3.5 million.'));
    const v = byId<'value'>(l, 'value');
    expect(v.affixFont.sizePx).toBe(Math.round(v.numberFont.sizePx * 0.55));
    for (const c of v.cells) if (/\d/.test(c.char)) expect(c.w).toBe(v.digitWidth);
    expect(v.prefix.x + v.prefix.width).toBeCloseTo(v.cells[0].x);
    expect(v.suffix.x).toBeCloseTo(v.numberRight);
    const ctx = byId<'text'>(l, 'context-0');
    expect(ctx.lines[0].segments.some((s) => s.accent && s.text === '$3.5 million')).toBe(true);
  });
});

describe('quote layout (Req 3)', () => {
  it('centres a short quote with a 2.4× mark and an attribution', () => {
    const l = lay(scene('Lisa Su said, "We ship."'));
    expect(ids(l)).toEqual(['mark', 'quote-0', 'attribution-0']);
    const q = byId<'text'>(l, 'quote-0');
    expect(byId<'text'>(l, 'mark').font.sizePx).toBe(Math.round(2.4 * q.font.sizePx));
    expect(q.font.family).toBe('serif');
    expect(byId<'text'>(l, 'attribution-0').lines[0].text).toBe('— Lisa Su');
  });

  it('left-aligns a long quote next to a rule', () => {
    const l = lay(scene('Our guest said, "Every haunted project starts with a single clear spec and a calm team."'));
    expect(ids(l)[0]).toBe('mark');
    expect(ids(l)[1]).toBe('rule');
    const lines = l.elements.filter((e): e is TextElement => e.type === 'text' && e.id.startsWith('quote-'));
    expect(new Set(lines.map((e) => e.lines[0].x)).size).toBe(1);
    const rule = byId<'rule'>(l, 'rule');
    expect(rule.rect.x).toBeLessThan(lines[0].lines[0].x);
  });

  it('uses the Chinese attribution dash and drops a context equal to nothing', () => {
    const l = lay(scene('主持人笑着说：「慢慢来。」'));
    expect(byId<'text'>(l, 'attribution-0').lines[0].text).toBe('—— 主持人');
    expect(ids(l)).not.toContain('context-0');
  });
});

describe('timeline layout (Req 4)', () => {
  it('shows ticks for a date and splits Date_Parts into kicker and hero', () => {
    const l = lay(scene('2025年3月5日我们发布了。'));
    expect(ids(l).slice(0, 4)).toEqual(['track', 'marker', 'kicker-0', 'label-0']);
    expect(byId<'track'>(l, 'track').ticks).toHaveLength(5);
    expect(byId<'text'>(l, 'kicker-0').lines[0].text).toBe('2025年');
    expect(byId<'text'>(l, 'label-0').lines[0].text).toBe('3月5日');
    expect(byId<'track'>(l, 'track').rect.width).toBeCloseTo(0.7 * l.zone.width);
  });

  it('marks the Step_Position on a three-node track', () => {
    for (const [text, step] of [['首先，我们写需求。', 1], ['然后，我们测试。', 2], ['最后，我们发布。', 3]] as const) {
      const l = lay(scene(text));
      const nodes = byId<'nodes'>(l, 'nodes');
      expect(nodes.kinds.filter((k) => k === 'filled')).toHaveLength(step);
      expect(byId<'marker'>(l, 'marker').cx).toBeCloseTo(nodes.cx[step - 1]);
    }
  });
});

describe('keyword-highlight layout (Req 5)', () => {
  it('puts a sweep under the primary keyword and underlines under the others', () => {
    const s: Scene = {
      index: 0,
      text: 'Creators love rhythm and story.',
      template: 'keyword-highlight',
      durationMs: 3000,
      data: { keywords: ['story', 'Creators'] },
    };
    const l = lay(s);
    expect(byId<'emphasis'>(l, 'emphasis-0').kind).toBe('sweep');
    expect(byId<'emphasis'>(l, 'emphasis-1').kind).toBe('underline');
    expect(byId<'emphasis'>(l, 'emphasis-1').redraw[0].text).toBe('story');
  });

  it('adds a faint question mark above a question', () => {
    const l = lay(scene('What is the rhythm of a good story?'));
    const q = byId<'text'>(l, 'qmark');
    expect(q.alpha).toBeCloseTo(0.3);
    expect(q.lines[0].text).toBe('?');
  });
});

describe('fitting and truncation (Req 8.6, 10.3, 11.7, 11.8)', () => {
  it('keeps the hero at least 2.5 times the context', () => {
    const l = lay(scene('用户增长了 35%。'));
    const hero = byId<'value'>(l, 'value').numberFont.sizePx;
    const ctx = byId<'text'>(l, 'context-0').font.sizePx;
    expect(hero / ctx).toBeGreaterThanOrEqual(2.5);
  });

  it('centres the stack optically inside the zone', () => {
    const l = lay(scene('Lisa Su said, "We ship."'));
    const mid = l.stack.y + l.stack.height / 2;
    const zoneMid = l.zone.y + l.zone.height / 2;
    expect(mid).toBeLessThan(zoneMid);
    expect(zoneMid - mid).toBeCloseTo(0.03 * l.zone.height, 0);
  });

  it('truncates a very long Chinese statement with an ellipsis', () => {
    const text = '我们'.repeat(400) + '。';
    const s: Scene = { index: 0, text, template: 'keyword-highlight', durationMs: 8000, data: { keywords: ['我们'] } };
    const l = lay(s, '9:16');
    expect(l.truncated).toBe(true);
    expect(l.scale).toBe(0.4);
    const lines = l.elements.filter((e): e is TextElement => e.type === 'text' && e.id.startsWith('statement-'));
    expect(lines.length).toBeLessThanOrEqual(5);
    expect(lines.at(-1)?.lines[0].text.endsWith('…')).toBe(true);
  });
});
