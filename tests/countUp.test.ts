// Unit tests for the Count_Up_Formatter (scenebeat-scene-visuals Requirement 14).
import { describe, expect, it } from 'vitest';
import { countUpEligible, formatCountUp } from '../src/core/countUp';
import { parseValueParts } from '../src/core/sceneVariant';

describe('formatCountUp', () => {
  it('counts 1,234,567 with its separators', () => {
    expect(formatCountUp('1,234,567', 0)).toBe('0');
    expect(formatCountUp('1,234,567', 0.5)).toBe('617,283');
    expect(formatCountUp('1,234,567', 1)).toBe('1,234,567');
  });

  it('keeps decimals and the full-width separator', () => {
    expect(formatCountUp('3.5', 0)).toBe('0.0');
    expect(formatCountUp('3.5', 0.5)).toBe('1.7');
    expect(formatCountUp('12，000', 0.25)).toBe('3，000');
  });

  it('returns the input string exactly at progress 1', () => {
    for (const n of ['0', '007', '99.90', '1，234', '123456789012345']) expect(formatCountUp(n, 1)).toBe(n);
  });
});

describe('countUpEligible (Req 14.1)', () => {
  it('accepts ordinary numbers and rejects leading zeros, long values, and empty parts', () => {
    expect(countUpEligible(parseValueParts('35%'))).toBe(true);
    expect(countUpEligible(parseValueParts('0.5'))).toBe(true);
    expect(countUpEligible(parseValueParts('007'))).toBe(false);
    expect(countUpEligible(parseValueParts('1234567890123456'))).toBe(false);
    expect(countUpEligible(parseValueParts('123456789012345'))).toBe(true);
    expect(countUpEligible(parseValueParts('三倍'))).toBe(false);
  });
});
