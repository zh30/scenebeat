import { describe, expect, it } from 'vitest';
import { fitPresentation, type PresentationRect } from '../src/core/presentationFit.ts';
import type { AspectRatioId } from '../src/core/aspectRatio.ts';

// Requirement 2.4: the Presentation_Stage is the largest box of the ratio inside the screen, centred.

function expectRect(actual: PresentationRect, expected: PresentationRect): void {
  expect(actual.x).toBeCloseTo(expected.x, 9);
  expect(actual.y).toBeCloseTo(expected.y, 9);
  expect(actual.width).toBeCloseTo(expected.width, 9);
  expect(actual.height).toBeCloseTo(expected.height, 9);
}

describe('fitPresentation', () => {
  describe('on a 1920x1080 screen', () => {
    const screen = { width: 1920, height: 1080 };
    const cases: [AspectRatioId, PresentationRect][] = [
      ['16:9', { x: 0, y: 0, width: 1920, height: 1080 }],
      ['9:16', { x: 656.25, y: 0, width: 607.5, height: 1080 }],
      ['1:1', { x: 420, y: 0, width: 1080, height: 1080 }],
      ['4:5', { x: 528, y: 0, width: 864, height: 1080 }],
    ];
    it.each(cases)('fits %s', (ratio, expected) => {
      expectRect(fitPresentation(screen, ratio), expected);
    });
  });

  it('fits a portrait phone (390x844) by width for 16:9 and 9:16', () => {
    const phone = { width: 390, height: 844 };
    expectRect(fitPresentation(phone, '16:9'), { x: 0, y: 312.3125, width: 390, height: 219.375 });
    expectRect(fitPresentation(phone, '9:16'), {
      x: 0,
      y: (844 - 390 * (16 / 9)) / 2,
      width: 390,
      height: 390 * (16 / 9),
    });
  });

  it('fits a 4K screen (3840x2160) without a size cap or rounding', () => {
    const uhd = { width: 3840, height: 2160 };
    expectRect(fitPresentation(uhd, '16:9'), { x: 0, y: 0, width: 3840, height: 2160 });
    expectRect(fitPresentation(uhd, '4:5'), { x: 1056, y: 0, width: 1728, height: 2160 });
  });

  it('fits a 1x1 screen with no Min_Stage_Height', () => {
    const tiny = { width: 1, height: 1 };
    expectRect(fitPresentation(tiny, '16:9'), { x: 0, y: 0.21875, width: 1, height: 0.5625 });
    expectRect(fitPresentation(tiny, '9:16'), { x: 0.21875, y: 0, width: 0.5625, height: 1 });
    expectRect(fitPresentation(tiny, '1:1'), { x: 0, y: 0, width: 1, height: 1 });
  });

  it('treats a 0x0 screen (and NaN) as 1x1', () => {
    for (const ratio of ['16:9', '9:16', '1:1', '4:5'] as const) {
      const oneByOne = fitPresentation({ width: 1, height: 1 }, ratio);
      expect(fitPresentation({ width: 0, height: 0 }, ratio)).toEqual(oneByOne);
      expect(fitPresentation({ width: Number.NaN, height: Number.NaN }, ratio)).toEqual(oneByOne);
    }
  });
});
