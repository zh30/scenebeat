// Feature: scenebeat-install-showcase, Property 101: Image size round trip
// For any width and height in [1, 3840], `readImageSize` returns
// `{ format: 'image/png', width, height }` for `encodePng` output (when
// `width × height ≤ 65 536`) and for `encodePngHeader` output (any size), and
// `{ format: 'image/jpeg', width, height }` for a synthetic JPEG of `FF D8`,
// 0 to 4 APPn or DQT segments with random payloads, optional `FF` fill bytes,
// and a start-of-frame segment (`C0`, `C1`, or `C2`) of that size; for any byte
// string that starts with neither signature, and any truncation of the above
// before the size bytes, it returns `{ format: 'unknown' }` without throwing.
// **Validates: Requirements 6.9, 6.10**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { encodePng, encodePngHeader } from '../../scripts/png';
import { readImageSize } from '../../scripts/imageSize';
import { encodeJpeg, imageSideArb, jpegSpecArb } from './arbitraries';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Bytes 16 to 23 of a PNG hold the IHDR width and height. */
const PNG_SIZE_END = 24;
const UNKNOWN = { format: 'unknown' };

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return bytes.length >= prefix.length && prefix.every((v, i) => bytes[i] === v);
}

/** A small PNG side pair with width × height ≤ 65 536. */
const smallPngSizeArb = fc
  .integer({ min: 1, max: 3840 })
  .chain((width) => fc.tuple(fc.constant(width), fc.integer({ min: 1, max: Math.max(1, Math.floor(65_536 / width)) })));

describe('Property 101: Image size round trip', () => {
  it('reads back the size of encodePngHeader output and its truncations give unknown', () => {
    fc.assert(
      fc.property(imageSideArb, imageSideArb, fc.nat(), (width, height, cut) => {
        const bytes = new Uint8Array(encodePngHeader(width, height));
        expect(readImageSize(bytes)).toEqual({ format: 'image/png', width, height });
        const truncated = bytes.subarray(0, cut % PNG_SIZE_END);
        expect(readImageSize(truncated)).toEqual(UNKNOWN);
      }),
      { numRuns: 100 },
    );
  });

  it('reads back the size of full encodePng output', () => {
    fc.assert(
      fc.property(smallPngSizeArb, ([width, height]) => {
        const png = encodePng(width, height, new Uint8Array(width * height * 4));
        expect(readImageSize(new Uint8Array(png))).toEqual({ format: 'image/png', width, height });
      }),
      { numRuns: 100 },
    );
  });

  it('reads back the size of synthetic JPEGs and truncations before sizeEnd give unknown', () => {
    fc.assert(
      fc.property(jpegSpecArb(), fc.nat(), (spec, cut) => {
        const { bytes, sizeEnd } = encodeJpeg(spec);
        expect(readImageSize(bytes)).toEqual({ format: 'image/jpeg', width: spec.width, height: spec.height });
        expect(readImageSize(bytes.subarray(0, cut % sizeEnd))).toEqual(UNKNOWN);
      }),
      { numRuns: 100 },
    );
  });

  it('gives unknown without throwing for bytes that start with neither signature', () => {
    fc.assert(
      fc.property(
        fc
          .uint8Array({ maxLength: 128 })
          .filter((b) => !startsWith(b, PNG_SIGNATURE) && !startsWith(b, [0xff, 0xd8])),
        (bytes) => {
          expect(readImageSize(bytes)).toEqual(UNKNOWN);
        },
      ),
      { numRuns: 100 },
    );
  });
});
