// Grain tile data. Validates: Requirements 7.3, 7.4
import { describe, expect, it } from 'vitest';
import { GRAIN_MAX_ALPHA, GRAIN_TILE, grainTile } from '../src/core/grain';

describe('grainTile', () => {
  it('gives identical data for the same seed', () => {
    expect(grainTile(GRAIN_TILE, 42)).toEqual(grainTile(GRAIN_TILE, 42));
  });

  it('gives different data for a different seed', () => {
    expect(grainTile(GRAIN_TILE, 1)).not.toEqual(grainTile(GRAIN_TILE, 2));
  });

  it('has length size × size × 4', () => {
    expect(grainTile(GRAIN_TILE, 7)).toHaveLength(GRAIN_TILE * GRAIN_TILE * 4);
    expect(grainTile(16, 7)).toHaveLength(16 * 16 * 4);
  });

  it('keeps every alpha at most 10', () => {
    expect(GRAIN_MAX_ALPHA).toBe(10);
    const data = grainTile(GRAIN_TILE, 123);
    let maxAlpha = 0;
    for (let i = 3; i < data.length; i += 4) maxAlpha = Math.max(maxAlpha, data[i]);
    expect(maxAlpha).toBeLessThanOrEqual(10);
  });
});
