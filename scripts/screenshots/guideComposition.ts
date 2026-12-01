// Composition of the Guide_Images. `checkGuideComposition` applies the rule table of the
// design ("Guide composition rules") to one Guide_Image, its layout, and the device-pixel
// sizes of its App_Captures; `placeContained` scales a capture with `contain` into its tile;
// `buildGuideImageHtml` writes the page the Render_Script screenshots at dpr 1.
// Pure: no I/O, no clock.

import type { GuideImage } from '../../src/content/guideImages.ts';
import type { CaptureSize } from './composition.ts';
import { GUIDE_BACKGROUND, MIN_TILE_FILL, MIN_TILE_SCALE, type GuideLayout, type GuideTile } from './guideLayouts.ts';
import type { Rect } from './layouts.ts';

export type GuideCompositionRule = 'tile-count' | 'tile-bounds' | 'overlap' | 'upscale' | 'downscale' | 'fill';

export interface GuideCompositionProblem {
  rule: GuideCompositionRule;
  /** `layout` or `tile <i>`. */
  subject: string;
  message: string;
}

/**
 * Contained placement in output px: scale = min(tile w / capture w, tile h / capture h)
 * in device px; the scaled capture is centred in the tile (left and top are offsets from
 * the tile's top-left corner).
 */
export function placeContained(
  tile: GuideTile,
  capture: CaptureSize,
): { scale: number; left: number; top: number; width: number; height: number } {
  const scale = Math.min(tile.box.width / capture.width, tile.box.height / capture.height);
  const width = capture.width * scale;
  const height = capture.height * scale;
  return {
    scale,
    left: (tile.box.width - width) / 2,
    top: (tile.box.height - height) / 2,
    width,
    height,
  };
}

function describe(r: Rect): string {
  return `${r.x}, ${r.y}, ${r.width}x${r.height}`;
}

function intersects(a: Rect, b: Rect): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0;
}

/**
 * Checks one Guide_Image against its layout and capture sizes (capture i fills tile i).
 * Problems follow the rule table order. `upscale`, `downscale`, and `fill` are checked
 * for the tiles that have a capture; a tile without one is reported by `tile-count` only.
 */
export function checkGuideComposition(
  image: GuideImage,
  layout: GuideLayout,
  captures: readonly CaptureSize[],
): GuideCompositionProblem[] {
  const problems: GuideCompositionProblem[] = [];
  const add = (rule: GuideCompositionRule, subject: string, message: string): void => {
    problems.push({ rule, subject, message });
  };
  const W = image.width;
  const H = image.height;
  const tiles = layout.tiles;

  // tile-count
  if (captures.length !== tiles.length || captures.length !== image.captures.length) {
    add(
      'tile-count',
      'layout',
      `${tiles.length} tiles, ${image.captures.length} App_States, but ${captures.length} captures`,
    );
  }

  // tile-bounds
  tiles.forEach((t, i) => {
    const b = t.box;
    const inside = b.x >= 0 && b.y >= 0 && b.x + b.width <= W && b.y + b.height <= H;
    if (!(b.width > 0 && b.height > 0) || !inside) {
      add('tile-bounds', `tile ${i}`, `tile box (${describe(b)}) is empty or outside the ${W}x${H} image`);
    }
  });

  // overlap
  for (let j = 1; j < tiles.length; j++) {
    for (let i = 0; i < j; i++) {
      if (intersects(tiles[i].box, tiles[j].box)) add('overlap', `tile ${j}`, `tile ${j} overlaps tile ${i}`);
    }
  }

  const placed = tiles.map((t, i) => {
    const c = captures[i];
    return c === undefined || !(c.width > 0 && c.height > 0) ? undefined : { c, p: placeContained(t, c) };
  });

  // upscale
  placed.forEach((entry, i) => {
    if (entry === undefined) return;
    if (entry.p.scale > 1) {
      add(
        'upscale',
        `tile ${i}`,
        `capture ${entry.c.width}x${entry.c.height} would be enlarged ${entry.p.scale.toFixed(3)}× into the ${tiles[i].box.width}x${tiles[i].box.height} tile`,
      );
    }
  });

  // downscale
  placed.forEach((entry, i) => {
    if (entry === undefined) return;
    if (!(entry.p.scale >= MIN_TILE_SCALE)) {
      add(
        'downscale',
        `tile ${i}`,
        `capture ${entry.c.width}x${entry.c.height} is scaled ${entry.p.scale.toFixed(3)}× into the ${tiles[i].box.width}x${tiles[i].box.height} tile, below ${MIN_TILE_SCALE}`,
      );
    }
  });

  // fill
  placed.forEach((entry, i) => {
    if (entry === undefined) return;
    const box = tiles[i].box;
    const area = entry.p.width * entry.p.height;
    const tileArea = box.width * box.height;
    if (!(area >= MIN_TILE_FILL * tileArea)) {
      const fitW = Math.round(entry.p.width);
      const fitH = Math.round(entry.p.height);
      add(
        'fill',
        `tile ${i}`,
        `capture ${entry.c.width}x${entry.c.height} fills ${((area / tileArea) * 100).toFixed(1)}% of the ${box.width}x${box.height} tile, below ${MIN_TILE_FILL * 100}%; a ${fitW}x${fitH} tile fits the capture`,
      );
    }
  });

  return problems;
}

// ---------------------------------------------------------------------------
// Composition builder

/** A CSS pixel length with at most three decimals, so equal inputs give equal text. */
function px(n: number): string {
  const v = Number(n.toFixed(3));
  return `${Object.is(v, -0) ? 0 : v}px`;
}

function base64(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}

/**
 * A complete HTML document of exactly `image.width × image.height` px on GUIDE_BACKGROUND,
 * with one overflow-hidden tile per capture holding its `data:image/png;base64,` image
 * placed by `placeContained`. Inline styles only and no text nodes. Throws when the
 * capture count differs from the tile count. Deterministic.
 */
export function buildGuideImageHtml(
  image: GuideImage,
  layout: GuideLayout,
  captures: readonly { size: CaptureSize; png: Uint8Array }[],
): string {
  if (captures.length !== layout.tiles.length) {
    throw new Error(`${image.id}: ${layout.tiles.length} tiles but ${captures.length} captures`);
  }
  const size = `width:${px(image.width)};height:${px(image.height)}`;
  const tiles = layout.tiles.map((t, i) => {
    const capture = captures[i];
    const place = placeContained(t, capture.size);
    const b = t.box;
    return (
      `<div data-tile="${i}" style="position:absolute;overflow:hidden;` +
      `left:${px(b.x)};top:${px(b.y)};width:${px(b.width)};height:${px(b.height)};border-radius:${px(t.radius)}">` +
      `<img alt="" src="data:image/png;base64,${base64(capture.png)}" ` +
      `width="${capture.size.width}" height="${capture.size.height}" ` +
      `style="position:absolute;display:block;max-width:none;` +
      `left:${px(place.left)};top:${px(place.top)};width:${px(place.width)};height:${px(place.height)}">` +
      '</div>'
    );
  });
  return (
    '<!doctype html>' +
    `<html lang="en" style="margin:0;padding:0;overflow:hidden;background:${GUIDE_BACKGROUND};${size}">` +
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>' +
    `<body style="margin:0;padding:0;position:relative;overflow:hidden;background:${GUIDE_BACKGROUND};${size}">` +
    tiles.join('') +
    '</body></html>'
  );
}
