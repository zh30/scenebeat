import { describe, expect, it } from 'vitest';
import {
  activeSectionIndex,
  scrollKeyTarget,
  sectionScrollTop,
  type RegionMetrics,
  type ScrollKey,
} from '../src/core/guideScroll.ts';

/** A 400 px tall region over 2000 px of content: scrollTop runs from 0 to 1600. */
const region = (scrollTop: number): RegionMetrics => ({
  scrollTop,
  clientHeight: 400,
  scrollHeight: 2000,
});

const key = (name: string, mods: Partial<Omit<ScrollKey, 'key'>> = {}): ScrollKey => ({
  key: name,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...mods,
});

describe('sectionScrollTop', () => {
  it('puts the heading gap px below the region top', () => {
    expect(sectionScrollTop(800, 16, region(0))).toBe(784);
  });

  it('clamps at 0 for a heading near the content top', () => {
    expect(sectionScrollTop(10, 16, region(500))).toBe(0);
  });

  it('clamps at scrollHeight - clientHeight for a heading near the end', () => {
    expect(sectionScrollTop(1900, 16, region(0))).toBe(1600);
  });

  it('gives 0 when the content fits in the region', () => {
    expect(sectionScrollTop(300, 16, { scrollTop: 0, clientHeight: 400, scrollHeight: 300 })).toBe(0);
  });
});

describe('activeSectionIndex', () => {
  const offsets = [100, 600, 1200];

  it('returns -1 for an empty list', () => {
    expect(activeSectionIndex([], 500, 24)).toBe(-1);
  });

  it('returns 0 before the first heading', () => {
    expect(activeSectionIndex(offsets, 0, 24)).toBe(0);
  });

  it('returns the last heading at or above scrollTop + threshold between headings', () => {
    expect(activeSectionIndex(offsets, 700, 24)).toBe(1);
    // Exactly on the line counts as reached.
    expect(activeSectionIndex(offsets, 576, 24)).toBe(1);
    expect(activeSectionIndex(offsets, 575, 24)).toBe(0);
  });

  it('returns the last index after the last heading', () => {
    expect(activeSectionIndex(offsets, 1600, 24)).toBe(2);
  });
});

describe('scrollKeyTarget', () => {
  const m = region(800);

  it('moves 40 px for ArrowDown and ArrowUp', () => {
    expect(scrollKeyTarget(key('ArrowDown'), m)).toBe(840);
    expect(scrollKeyTarget(key('ArrowUp'), m)).toBe(760);
  });

  it('moves clientHeight - 40 for PageDown and PageUp', () => {
    expect(scrollKeyTarget(key('PageDown'), m)).toBe(1160);
    expect(scrollKeyTarget(key('PageUp'), m)).toBe(440);
  });

  it('pages down for Space and up for Shift+Space', () => {
    expect(scrollKeyTarget(key(' '), m)).toBe(1160);
    expect(scrollKeyTarget(key(' ', { shiftKey: true }), m)).toBe(440);
  });

  it('goes to 0 for Home and to the maximum for End', () => {
    expect(scrollKeyTarget(key('Home'), m)).toBe(0);
    expect(scrollKeyTarget(key('End'), m)).toBe(1600);
  });

  it('returns null with Alt, Ctrl, or Meta', () => {
    for (const mod of ['altKey', 'ctrlKey', 'metaKey'] as const) {
      for (const name of ['ArrowDown', 'PageUp', ' ', 'Home', 'End']) {
        expect(scrollKeyTarget(key(name, { [mod]: true }), m)).toBeNull();
      }
    }
  });

  it('returns null for an unrelated key', () => {
    expect(scrollKeyTarget(key('a'), m)).toBeNull();
    expect(scrollKeyTarget(key('Tab'), m)).toBeNull();
    expect(scrollKeyTarget(key('Enter'), m)).toBeNull();
  });

  it('clamps at 0 at the top', () => {
    const top = region(20);
    expect(scrollKeyTarget(key('ArrowUp'), top)).toBe(0);
    expect(scrollKeyTarget(key('PageUp'), top)).toBe(0);
    expect(scrollKeyTarget(key(' ', { shiftKey: true }), top)).toBe(0);
  });

  it('clamps at scrollHeight - clientHeight at the bottom', () => {
    const bottom = region(1580);
    expect(scrollKeyTarget(key('ArrowDown'), bottom)).toBe(1600);
    expect(scrollKeyTarget(key('PageDown'), bottom)).toBe(1600);
    expect(scrollKeyTarget(key(' '), bottom)).toBe(1600);
  });
});
