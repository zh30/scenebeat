import { describe, expect, it } from 'vitest';
import { choiceLine, EMPTY_CHOICE, type ChoiceInput } from '../src/core/choiceLine.ts';
import { videoLengthSeconds } from '../src/core/framePlan.ts';

// Choice_Line texts of scenebeat-compact-layout Requirement 4 (criteria 4.1 to 4.4).

function line(overrides: Partial<ChoiceInput>): string {
  return choiceLine({
    format: 'video',
    sceneCount: 3,
    ratioLabel: '16:9',
    seconds: '12.0',
    ...overrides,
  });
}

describe('choiceLine', () => {
  it('describes a video with the ratio, the length, and no sound (4.1)', () => {
    expect(line({ format: 'video', ratioLabel: '16:9', seconds: '42.5' })).toBe(
      '16:9 · 42.5 seconds · no sound',
    );
    expect(line({ format: 'video', ratioLabel: '9:16', seconds: videoLengthSeconds(2000) })).toBe(
      '9:16 · 2.0 seconds · no sound',
    );
    expect(line({ format: 'video', sceneCount: 1, ratioLabel: '4:5', seconds: '8.0' })).toBe(
      '4:5 · 8.0 seconds · no sound',
    );
  });

  it('counts captions for subtitles, singular for one scene (4.2)', () => {
    expect(line({ format: 'subtitles', sceneCount: 1 })).toBe('1 caption, one per scene');
    expect(line({ format: 'subtitles', sceneCount: 2 })).toBe('2 captions, one per scene');
    expect(line({ format: 'subtitles', sceneCount: 12 })).toBe('12 captions, one per scene');
  });

  it('counts scenes for the storyboard JSON, singular for one scene (4.3)', () => {
    expect(line({ format: 'storyboard-json', sceneCount: 1 })).toBe(
      '1 scene with text, style, and timing',
    );
    expect(line({ format: 'storyboard-json', sceneCount: 2 })).toBe(
      '2 scenes with text, style, and timing',
    );
    expect(line({ format: 'storyboard-json', sceneCount: 40 })).toBe(
      '40 scenes with text, style, and timing',
    );
  });

  it('shows the empty text for no scenes in every format (4.4)', () => {
    expect(EMPTY_CHOICE).toBe('Add some text first. There is nothing to download yet.');
    for (const format of ['video', 'subtitles', 'storyboard-json'] as const) {
      expect(line({ format, sceneCount: 0 })).toBe(EMPTY_CHOICE);
      expect(line({ format, sceneCount: -1 })).toBe(EMPTY_CHOICE);
      expect(line({ format, sceneCount: Number.NaN })).toBe(EMPTY_CHOICE);
    }
  });
});
