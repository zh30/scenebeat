import { describe, expect, it } from 'vitest';
import { selectLayout } from '../src/core/layoutMode.ts';

describe('selectLayout', () => {
  it('switches from compact to medium at 768 px wide (height 800)', () => {
    expect(selectLayout({ width: 767, height: 800 })).toBe('compact');
    expect(selectLayout({ width: 768, height: 800 })).toBe('medium');
  });

  it('switches from medium to wide at 1280 px wide (height 800)', () => {
    expect(selectLayout({ width: 1279, height: 800 })).toBe('medium');
    expect(selectLayout({ width: 1280, height: 800 })).toBe('wide');
  });

  it('needs a height of at least 560 px for a multi-column layout (width 1440)', () => {
    expect(selectLayout({ width: 1440, height: 559 })).toBe('compact');
    expect(selectLayout({ width: 1440, height: 560 })).toBe('wide');
  });

  it('keeps a landscape phone (844x390) on the compact layout', () => {
    expect(selectLayout({ width: 844, height: 390 })).toBe('compact');
  });

  it('gives a portrait tablet (820x1180) the medium layout', () => {
    expect(selectLayout({ width: 820, height: 1180 })).toBe('medium');
  });

  it('returns compact for NaN and negative sizes', () => {
    expect(selectLayout({ width: NaN, height: 800 })).toBe('compact');
    expect(selectLayout({ width: 1440, height: NaN })).toBe('compact');
    expect(selectLayout({ width: NaN, height: NaN })).toBe('compact');
    expect(selectLayout({ width: -1, height: 800 })).toBe('compact');
    expect(selectLayout({ width: 1440, height: -1 })).toBe('compact');
    expect(selectLayout({ width: -1440, height: -800 })).toBe('compact');
  });
});
