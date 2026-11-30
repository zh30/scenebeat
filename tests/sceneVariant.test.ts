// Unit tests for the Variant_Detector (scenebeat-scene-visuals Requirements 1 to 6, 21.3).
import { describe, expect, it } from 'vitest';
import { assignTemplate } from '../src/core/assignTemplate';
import { deriveData } from '../src/core/deriveData';
import { detectDirection } from '../src/core/direction';
import { detectVariant, parseValueParts } from '../src/core/sceneVariant';
import type { Scene, SceneTemplate } from '../src/core/types';

function auto(text: string): Scene {
  const a = assignTemplate(text);
  return { index: 0, text, template: a.template, durationMs: 3000, data: a.data } as Scene;
}

function forced(template: SceneTemplate, text: string): Scene {
  return { index: 0, text, template, templateSource: 'manual', durationMs: 3000, data: deriveData(template, text) };
}

describe('big-number variants (Req 1, 2, 21.3)', () => {
  it.each([
    ['用户增长了 35%。', 'percent', 'up'],
    ['We raised $3.5 million.', 'currency', 'none'],
    ['速度快了 10 倍。', 'multiplier', 'none'],
    ['用户少了 2 万。', 'scaled-count', 'down'],
    ['收入达到 500 万元。', 'currency', 'none'],
    ['It is 5x faster.', 'multiplier', 'none'],
    ['We grew 3 times over.', 'multiplier', 'up'],
    ['我们有 3 亿用户。', 'scaled-count', 'none'],
    ['More than 300 people came.', 'plain', 'none'],
    ['Teams shipped 45% fewer bugs.', 'percent', 'down'],
    ['Costs fell 20% and rose again.', 'percent', 'none'],
  ])('%s', (text, variant, direction) => {
    const v = detectVariant(auto(text));
    expect(v).toMatchObject({ template: 'big-number', variant, direction });
  });

  it('uses × as the Suffix of a multiplier detected from the text', () => {
    const v = detectVariant(auto('It is 5x faster.'));
    expect(v).toMatchObject({ suffixText: '×', parts: { prefix: '', number: '5', suffix: '' } });
  });

  it('gives plain for a value without digits and keeps it as the Prefix', () => {
    expect(parseValueParts('三倍')).toEqual({ prefix: '三倍', number: '', suffix: '' });
    expect(detectVariant(auto('增长了三倍'))).toMatchObject({ variant: 'plain' });
  });

  it('splits Value_Parts at the first Number_Part', () => {
    expect(parseValueParts('$1,234.5 million')).toEqual({ prefix: '$', number: '1,234.5', suffix: ' million' });
    expect(parseValueParts('12，000元')).toEqual({ prefix: '', number: '12，000', suffix: '元' });
  });

  it('counts comparatives only when not followed by than (Req 2.4)', () => {
    expect(detectDirection('more than 300 people')).toBe('none');
    expect(detectDirection('300 more people')).toBe('up');
    expect(detectDirection('LESS than half')).toBe('none');
    expect(detectDirection('lower costs')).toBe('down');
  });
});

describe('quote variants and speakers (Req 3, 21.3)', () => {
  it.each([
    ['Lisa Su said, "We ship."', 'Lisa Su', 'curly'],
    ['主持人笑着说：「慢慢来。」', '主持人', 'corner'],
    ['He said, "OK."', null, 'curly'],
    ['"We ship," Lisa Su said.', 'Lisa Su', 'curly'],
    ['"Why not," asked The host.', 'The host', 'curly'],
    ['节目里，老王也问：『为什么不呢？』', '老王', 'double-corner'],
    ['他们说：「好」', null, 'corner'],
  ])('%s', (text, speaker, style) => {
    expect(detectVariant(auto(text))).toMatchObject({ template: 'quote', speaker, style });
  });

  it('classifies short and long quotes by Reading_Units', () => {
    expect(detectVariant(auto('She said, "We ship."'))).toMatchObject({ variant: 'short' });
    expect(
      detectVariant(auto('Our guest said, "Every haunted project starts with a single clear spec and a calm team."')),
    ).toMatchObject({ variant: 'long', speaker: 'Our guest' });
  });

  it('keeps the Quote_Context and drops it when the quote is the whole text', () => {
    expect(detectVariant(auto('「慢慢来」'))).toMatchObject({ context: '' });
    expect(detectVariant(auto('At the end of the show, Lisa Su said, "We ship."'))).toMatchObject({
      speaker: 'Lisa Su',
      context: 'At the end of the show',
    });
  });

  it('uses curly with no Speaker and no context for a forced quote on unrelated text', () => {
    expect(detectVariant(forced('quote', 'Revenue grew fast'))).toMatchObject({
      template: 'quote',
      style: 'curly',
      speaker: null,
      context: '',
    });
  });
});

describe('timeline variants (Req 4, 21.3)', () => {
  it.each([
    ['In 2025 we started.', 'year', null, null],
    ['2025年我们开始了。', 'year', null, null],
    ['2025年3月5日我们发布了。', 'date', { year: '2025年', day: '3月5日' }, null],
    ['On March 5, 2025 we shipped.', 'date', { year: '2025', day: 'March 5' }, null],
    ['On 3/5 we shipped.', 'date', null, null],
    ['首先，我们写需求。', 'sequence', null, 1],
    ['Then we built it.', 'sequence', null, 2],
    ['最后，我们发布。', 'sequence', null, 3],
  ])('%s', (text, variant, dateParts, step) => {
    expect(detectVariant(auto(text))).toMatchObject({ template: 'timeline', variant, dateParts, step });
  });

  it('gives plain for a forced timeline on unrelated text (Req 6.2)', () => {
    expect(detectVariant(forced('timeline', 'Revenue grew fast'))).toMatchObject({ variant: 'plain' });
  });
});

describe('keyword-highlight variants (Req 5)', () => {
  it('detects questions, including closing marks after the question mark', () => {
    expect(detectVariant(forced('keyword-highlight', 'What now?'))).toMatchObject({ variant: 'question' });
    expect(detectVariant(forced('keyword-highlight', '「为什么呢？」'))).toMatchObject({ variant: 'question' });
    expect(detectVariant(forced('keyword-highlight', 'We ship today.'))).toMatchObject({ variant: 'statement' });
  });

  it('orders keywords by first occurrence and drops absent ones', () => {
    const scene: Scene = {
      index: 0,
      text: 'Creators love rhythm and story.',
      template: 'keyword-highlight',
      durationMs: 3000,
      data: { keywords: ['story', 'zebra', 'Creators'] },
    };
    expect(detectVariant(scene)).toMatchObject({ keywords: ['Creators', 'story'] });
  });

  it('gives a forced big-number on unrelated text the Plain_Variant', () => {
    expect(detectVariant(forced('big-number', 'Hello world'))).toMatchObject({ variant: 'plain', direction: 'none' });
  });
});
