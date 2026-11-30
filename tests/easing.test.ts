// Unit tests for src/core/easing.ts. Requirements 12.5, 12.6.
import { describe, expect, it } from 'vitest';
import { EASE, cubicBezier } from '../src/core/easing';

const grid = Array.from({ length: 101 }, (_, i) => i / 100);

describe('easing', () => {
  it('every curve maps 0 to 0 and 1 to 1', () => {
    for (const e of [...Object.values(EASE), cubicBezier(0.5, 0, 0.5, 1)]) {
      expect(e(0)).toBe(0);
      expect(e(1)).toBe(1);
    }
  });

  it.each(['expoOut', 'quartOut', 'popOut'] as const)('%s is at or above linear', (name) => {
    for (const p of grid) expect(EASE[name](p)).toBeGreaterThanOrEqual(p - 1e-9);
  });

  it('popOut applied as 0.9 + 0.1 × e peaks at most 1.06', () => {
    const peak = Math.max(...grid.map((p) => 0.9 + 0.1 * EASE.popOut(p)));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(1.06);
  });
});
