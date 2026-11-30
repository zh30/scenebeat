import { describe, expect, it } from 'vitest';
import { fitStage, MIN_STAGE_HEIGHT } from '../src/core/stageFit.ts';
import type { AspectRatioId } from '../src/core/aspectRatio.ts';

type Case = [AspectRatioId, number, number];

function expectFit(
  actual: { width: number; height: number; raised: boolean },
  width: number,
  height: number,
  raised: boolean,
): void {
  expect(actual.width).toBeCloseTo(width, 6);
  expect(actual.height).toBeCloseTo(height, 6);
  expect(actual.raised).toBe(raised);
}

describe('fitStage', () => {
  it('uses a minimum stage height of 120 px', () => {
    expect(MIN_STAGE_HEIGHT).toBe(120);
  });

  describe('1000x500 region (height-bound for every ratio)', () => {
    const cases: Case[] = [
      ['16:9', 8000 / 9, 500],
      ['9:16', 281.25, 500],
      ['1:1', 500, 500],
      ['4:5', 400, 500],
    ];
    it.each(cases)('%s fits as %f x %f', (ratio, width, height) => {
      expectFit(fitStage({ width: 1000, height: 500 }, ratio), width, height, false);
    });
  });

  describe('300x900 region (width-bound for every ratio)', () => {
    const cases: Case[] = [
      ['16:9', 300, 168.75],
      ['9:16', 300, 1600 / 3],
      ['1:1', 300, 300],
      ['4:5', 300, 375],
    ];
    it.each(cases)('%s fits as %f x %f', (ratio, width, height) => {
      expectFit(fitStage({ width: 300, height: 900 }, ratio), width, height, false);
    });
  });

  describe('raised to the minimum height when the fit is shorter than 120 px', () => {
    // 100x50: the raised width is capped to the region width for 16:9 and 1:1.
    const small: Case[] = [
      ['16:9', 100, 56.25],
      ['9:16', 67.5, 120],
      ['1:1', 100, 100],
      ['4:5', 96, 120],
    ];
    it.each(small)('100x50, %s raises to %f x %f', (ratio, width, height) => {
      expectFit(fitStage({ width: 100, height: 50 }, ratio), width, height, true);
    });

    // 1000x60: the region is wide enough, so every ratio reaches 120 px high.
    const short: Case[] = [
      ['16:9', 640 / 3, 120],
      ['9:16', 67.5, 120],
      ['1:1', 120, 120],
      ['4:5', 96, 120],
    ];
    it.each(short)('1000x60, %s raises to %f x %f', (ratio, width, height) => {
      expectFit(fitStage({ width: 1000, height: 60 }, ratio), width, height, true);
    });
  });

  it('is not raised when the fitting height is exactly 120 px', () => {
    expectFit(fitStage({ width: 1000, height: 120 }, '1:1'), 120, 120, false);
  });

  describe('inputs of 0 are treated as 1 px', () => {
    const ratios: AspectRatioId[] = ['16:9', '9:16', '1:1', '4:5'];
    it.each(ratios)('%s', (ratio) => {
      const one = fitStage({ width: 1, height: 1 }, ratio);
      expect(fitStage({ width: 0, height: 0 }, ratio)).toEqual(one);
      expect(fitStage({ width: 0, height: 1 }, ratio)).toEqual(one);
      expect(fitStage({ width: 1, height: 0 }, ratio)).toEqual(one);
      expect(one.raised).toBe(true);
      expect(one.width).toBeLessThanOrEqual(1);
      expect(Number.isFinite(one.height)).toBe(true);
      expect(one.height).toBeGreaterThan(0);
    });

    it('a zero height with a wide region still raises to 120 px', () => {
      expectFit(fitStage({ width: 1000, height: 0 }, '1:1'), 120, 120, true);
    });
  });
});
