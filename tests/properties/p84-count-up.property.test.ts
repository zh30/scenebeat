// Feature: scenebeat-scene-visuals, Property 84: Count-up ends exactly and never goes back
// For any Number_Part (digits, optional separators, optional decimals) and
// progress values `p ≤ q` in [0, 1], `formatCountUp(n, p)` has the same number
// of decimals and separator style as `n`, its numeric value is at most that of
// `formatCountUp(n, q)`, and `formatCountUp(n, 1)` equals `n` exactly.
// **Validates: Requirements 14.3, 14.4, 14.5**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatCountUp } from '../../src/core/countUp';
import { numberPartArb } from './arbitraries';

const value = (s: string) => {
  const [i, d = ''] = s.replace(/[,，]/g, '').split('.');
  return BigInt(i + d);
};

describe('Property 84: count-up ends exactly and never goes back', () => {
  it('is exact at 1, keeps the format, and is monotonic', () => {
    fc.assert(
      fc.property(
        numberPartArb,
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (n, a, b) => {
          const [p, q] = a <= b ? [a, b] : [b, a];
          expect(formatCountUp(n.text, 1)).toBe(n.text);
          const sp = formatCountUp(n.text, p);
          const sq = formatCountUp(n.text, q);
          for (const s of [sp, sq]) {
            expect((s.split('.')[1] ?? '').length).toBe(n.decimals.length);
            if (n.separator === null) expect(/[,，]/.test(s)).toBe(false);
            else expect(s.replace(/\d/g, '').replace('.', '').split('').every((c) => c === n.separator)).toBe(true);
          }
          expect(value(sp) <= value(sq)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});
