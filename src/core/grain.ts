/**
 * Static Grain data (Requirement 7.3 to 7.5): a square RGBA tile of white or
 * black pixels with a low alpha, generated from a fixed seed so every frame and
 * every renderer draws the same noise. Pure: no DOM, no canvas; the painter
 * turns the data into a pattern surface through an injected factory.
 */

/** Edge length of the grain tile in pixels. */
export const GRAIN_TILE = 128;

/** Highest alpha of a grain pixel: 10 of 255, about 3.9% (at most 4%). */
export const GRAIN_MAX_ALPHA = 10;

/** mulberry32: a small deterministic 32-bit PRNG returning values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns `size × size` RGBA pixels (length `size * size * 4`). Each pixel is
 * white or black with an alpha in [0, GRAIN_MAX_ALPHA]. The same `size` and
 * `seed` always give the same data.
 */
export function grainTile(size: number, seed: number): Uint8ClampedArray {
  const edge = Math.max(0, Math.floor(size));
  const data = new Uint8ClampedArray(edge * edge * 4);
  const random = mulberry32(seed);
  for (let i = 0; i < data.length; i += 4) {
    const shade = random() < 0.5 ? 0 : 255;
    data[i] = shade;
    data[i + 1] = shade;
    data[i + 2] = shade;
    data[i + 3] = Math.floor(random() * (GRAIN_MAX_ALPHA + 1));
  }
  return data;
}
