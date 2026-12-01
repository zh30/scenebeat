// Unit tests for the Guide_Image composition (scripts/screenshots/guideComposition.ts)
// and the guide layouts (scripts/screenshots/guideLayouts.ts).
// Requirements 10.4, 10.5.

import { describe, expect, it } from 'vitest';
import type { CaptureSize } from '../scripts/screenshots/composition.ts';
import {
  buildGuideImageHtml,
  checkGuideComposition,
  placeContained,
  type GuideCompositionRule,
} from '../scripts/screenshots/guideComposition.ts';
import { GUIDE_LAYOUTS, nominalCapture, type GuideLayout, type GuideTile } from '../scripts/screenshots/guideLayouts.ts';
import { GUIDE_IMAGES, type GuideImage } from '../src/content/guideImages.ts';

const BASE = GUIDE_IMAGES[0];

function makeImage(width: number, height: number, count: number): GuideImage {
  return { ...BASE, width, height, captures: Array.from({ length: count }, () => BASE.captures[0]) };
}

function tile(x: number, y: number, width: number, height: number, radius = 0): GuideTile {
  return { box: { x, y, width, height }, radius };
}

const size = (width: number, height: number): CaptureSize => ({ width, height, dpr: 2 });

function rules(image: GuideImage, layout: GuideLayout, captures: CaptureSize[]): GuideCompositionRule[] {
  return checkGuideComposition(image, layout, captures).map((p) => p.rule);
}

describe('checkGuideComposition: one failing example per rule', () => {
  const image = makeImage(1000, 500, 1);
  const single: GuideLayout = { tiles: [tile(0, 0, 1000, 500)] };

  it('accepts a valid baseline', () => {
    expect(checkGuideComposition(image, single, [size(2000, 1000)])).toEqual([]);
  });

  it('tile-count: fewer captures than tiles', () => {
    const problems = checkGuideComposition(image, single, []);
    expect(problems.map((p) => p.rule)).toEqual(['tile-count']);
    expect(problems[0].subject).toBe('layout');
  });

  it('tile-bounds: a tile reaching outside the image', () => {
    const problems = checkGuideComposition(makeImage(900, 500, 1), single, [size(2000, 1000)]);
    expect(problems.map((p) => p.rule)).toEqual(['tile-bounds']);
    expect(problems[0].subject).toBe('tile 0');
  });

  it('tile-bounds: an empty tile', () => {
    expect(rules(image, { tiles: [tile(0, 0, 0, 500)] }, [size(2000, 1000)])).toContain('tile-bounds');
  });

  it('overlap: two intersecting tiles', () => {
    const layout: GuideLayout = { tiles: [tile(0, 0, 500, 500), tile(400, 0, 500, 500)] };
    const problems = checkGuideComposition(makeImage(1000, 500, 2), layout, [size(1000, 1000), size(1000, 1000)]);
    expect(problems.map((p) => p.rule)).toEqual(['overlap']);
    expect(problems[0].subject).toBe('tile 1');
  });

  it('overlap: touching tiles do not overlap', () => {
    const layout: GuideLayout = { tiles: [tile(0, 0, 500, 500), tile(500, 0, 500, 500)] };
    expect(checkGuideComposition(makeImage(1000, 500, 2), layout, [size(1000, 1000), size(1000, 1000)])).toEqual([]);
  });

  it('upscale: a capture smaller than its tile', () => {
    expect(rules(image, single, [size(500, 250)])).toEqual(['upscale']);
  });

  it('downscale: a capture scaled below 0.25', () => {
    expect(rules(image, single, [size(5000, 2500)])).toEqual(['downscale']);
  });

  it('fill: a capture of another shape than its tile', () => {
    const problems = checkGuideComposition(image, single, [size(2000, 2000)]);
    expect(problems.map((p) => p.rule)).toEqual(['fill']);
    expect(problems[0].message).toContain('a 500x500 tile fits the capture');
  });
});

describe('placeContained', () => {
  it('centres a wider capture vertically', () => {
    expect(placeContained(tile(10, 20, 400, 400), size(800, 400))).toEqual({
      scale: 0.5,
      left: 0,
      top: 100,
      width: 400,
      height: 200,
    });
  });

  it('centres a taller capture horizontally', () => {
    expect(placeContained(tile(0, 0, 400, 400), size(400, 800))).toEqual({
      scale: 0.5,
      left: 100,
      top: 0,
      width: 200,
      height: 400,
    });
  });
});

describe('GUIDE_IMAGES with nominal capture sizes', () => {
  it.each(GUIDE_IMAGES.map((image) => [image.id, image] as const))('%s passes every rule', (_id, image) => {
    const captures = image.captures.map(nominalCapture);
    expect(checkGuideComposition(image, GUIDE_LAYOUTS[image.id], captures)).toEqual([]);
  });
});

describe('buildGuideImageHtml', () => {
  const png = (n: number): Uint8Array => Uint8Array.from([137, 80, 78, 71, n, n + 1, n + 2]);

  function build(image: GuideImage): string {
    const captures = image.captures.map((state, i) => ({ size: nominalCapture(state), png: png(i) }));
    return buildGuideImageHtml(image, GUIDE_LAYOUTS[image.id], captures);
  }

  function textNodes(node: Node): string[] {
    const found: string[] = [];
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) found.push(child.textContent ?? '');
      else found.push(...textNodes(child));
    });
    return found;
  }

  it.each(GUIDE_IMAGES.map((image) => [image.id, image] as const))('%s: tiles, data URLs, size, no text', (_id, image) => {
    const html = build(image);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tiles = doc.querySelectorAll('[data-tile]');
    expect(tiles).toHaveLength(image.captures.length);
    tiles.forEach((el, i) => {
      const imgs = el.querySelectorAll('img');
      expect(imgs).toHaveLength(1);
      expect(imgs[0].getAttribute('src')).toBe(
        `data:image/png;base64,${Buffer.from(png(i)).toString('base64')}`,
      );
    });
    expect(doc.querySelectorAll('img')).toHaveLength(image.captures.length);
    const dims = `width:${image.width}px;height:${image.height}px`;
    expect(doc.documentElement.getAttribute('style')).toContain(dims);
    expect(doc.body.getAttribute('style')).toContain(dims);
    expect(textNodes(doc.body)).toEqual([]);
  });

  it('gives equal HTML for equal inputs', () => {
    for (const image of GUIDE_IMAGES) expect(build(image)).toBe(build(image));
  });

  it('throws when the capture count differs from the tile count', () => {
    const image = GUIDE_IMAGES.find((entry) => entry.id === 'scene-styles')!;
    expect(() => buildGuideImageHtml(image, GUIDE_LAYOUTS[image.id], [])).toThrow();
  });
});
