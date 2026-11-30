import { describe, expect, it } from 'vitest';
import { REVEAL_PADDING, revealScrollTop, type RegionBox } from '../src/core/reveal.ts';

// Region at viewport y=100, 400 px tall, scrolled to 200, 2000 px of content.
// Visible content range: [200, 600]; padded range: [208, 592]. Max scrollTop: 1600.
const region: RegionBox = { top: 100, height: 400, scrollTop: 200, scrollHeight: 2000 };

describe('revealScrollTop', () => {
  it('uses an 8 px default padding', () => {
    expect(REVEAL_PADDING).toBe(8);
  });

  it('scrolls up so a target above the visible range shows its top edge plus padding', () => {
    // Content y = 50 - 100 + 200 = 150.
    expect(revealScrollTop(region, { top: 50, height: 40 })).toBe(142);
  });

  it('scrolls down so a target below the visible range shows its bottom edge plus padding', () => {
    // Content y = 580, bottom 620 > 592.
    expect(revealScrollTop(region, { top: 480, height: 40 })).toBe(620 - 400 + 8);
  });

  it('keeps the current scrollTop when the target is already visible', () => {
    expect(revealScrollTop(region, { top: 200, height: 40 })).toBe(200);
    // Exactly at the padded edges still counts as visible.
    expect(revealScrollTop(region, { top: 108, height: 40 })).toBe(200);
    expect(revealScrollTop(region, { top: 452, height: 40 })).toBe(200);
  });

  it('shows the top edge of a target taller than the region', () => {
    // Content y = 400; even though the target overlaps the visible range, its top is aligned.
    expect(revealScrollTop(region, { top: 300, height: 500 })).toBe(392);
  });

  it('clamps to the maximum scrollTop at the end of the content', () => {
    const short: RegionBox = { ...region, scrollHeight: 700 }; // max 300
    // Content y = 660, bottom 700 -> wanted 308, clamped to 300.
    expect(revealScrollTop(short, { top: 560, height: 40 })).toBe(300);
  });

  it('clamps to 0 at the start of the content', () => {
    const nearTop: RegionBox = { ...region, scrollTop: 5 };
    // Content y = 2 -> wanted -6, clamped to 0.
    expect(revealScrollTop(nearTop, { top: 97, height: 20 })).toBe(0);
  });

  it('returns 0 when the content fits the region', () => {
    const fits: RegionBox = { top: 0, height: 400, scrollTop: 0, scrollHeight: 300 };
    expect(revealScrollTop(fits, { top: 250, height: 40 })).toBe(0);
  });

  it('applies a custom padding', () => {
    expect(revealScrollTop(region, { top: 50, height: 40 }, 20)).toBe(130);
    expect(revealScrollTop(region, { top: 480, height: 40 }, 20)).toBe(620 - 400 + 20);
    expect(revealScrollTop(region, { top: 50, height: 40 }, 0)).toBe(150);
    // With 0 padding a target flush with the top edge is visible.
    expect(revealScrollTop(region, { top: 100, height: 40 }, 0)).toBe(200);
  });
});
