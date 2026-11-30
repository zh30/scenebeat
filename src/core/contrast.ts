/**
 * WCAG 2.x contrast math for the scene palette (Requirement 9).
 * Pure: no I/O, no DOM.
 */

type Rgb = readonly [number, number, number];

/** Parses `#rgb` or `#rrggbb` (case-insensitive) into 0..255 channels. */
function parseHex(hex: string): Rgb {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (match === null) {
    throw new RangeError(`Not a hex colour: ${hex}`);
  }
  let digits = match[1];
  if (digits.length === 3) {
    digits = digits
      .split('')
      .map((d) => d + d)
      .join('');
  }
  return [
    parseInt(digits.slice(0, 2), 16),
    parseInt(digits.slice(2, 4), 16),
    parseInt(digits.slice(4, 6), 16),
  ];
}

/** sRGB channel (0..255) to linear light (0..1), WCAG 2.x. */
function linearize(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminanceOf([r, g, b]: Rgb): number {
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/** WCAG 2.x relative luminance of a `#rgb` or `#rrggbb` colour, in [0, 1]. */
export function relativeLuminance(hex: string): number {
  return luminanceOf(parseHex(hex));
}

/**
 * WCAG 2.x contrast ratio, in [1, 21], of `fg` drawn at `fgAlpha` (default 1,
 * clamped to [0, 1]) over the opaque `bg`. The foreground is composited over
 * the background in sRGB space first, as the browser and canvas do.
 */
export function contrastRatio(fg: string, bg: string, fgAlpha = 1): number {
  const alpha = Number.isFinite(fgAlpha) ? Math.min(1, Math.max(0, fgAlpha)) : 1;
  const f = parseHex(fg);
  const b = parseHex(bg);
  const composited: Rgb = [
    f[0] * alpha + b[0] * (1 - alpha),
    f[1] * alpha + b[1] * (1 - alpha),
    f[2] * alpha + b[2] * (1 - alpha),
  ];
  const l1 = luminanceOf(composited);
  const l2 = luminanceOf(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
