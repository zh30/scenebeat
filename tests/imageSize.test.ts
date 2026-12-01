import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readImageSize } from '../scripts/imageSize';
import { encodePng } from '../scripts/png';

/** A JPEG segment: FF, marker, big-endian length (covering itself), then the payload. */
function segment(marker: number, payload: number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

/** A start-of-frame segment: precision 8, height, width, one component. */
function frame(marker: number, width: number, height: number): number[] {
  return segment(marker, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]);
}

const SOI = [0xff, 0xd8];
const APP0 = segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const DQT = segment(0xdb, [0x00, ...new Array<number>(64).fill(1)]);
const SOS = segment(0xda, [1, 1, 0, 0, 0x3f, 0]);

const jpeg = (...parts: number[][]) => new Uint8Array(parts.flat());

describe('readImageSize', () => {
  it('reads a committed icon', () => {
    const bytes = readFileSync(resolve(__dirname, '../public/icons/icon-192.png'));
    expect(readImageSize(bytes)).toEqual({ format: 'image/png', width: 192, height: 192 });
  });

  it('reads a 1x1 encodePng image', () => {
    const png = encodePng(1, 1, new Uint8Array([0, 0, 0, 255]));
    expect(readImageSize(png)).toEqual({ format: 'image/png', width: 1, height: 1 });
  });

  it('reads a baseline JPEG with APP0 and DQT before SOF0', () => {
    const bytes = jpeg(SOI, APP0, DQT, frame(0xc0, 1280, 720), SOS);
    expect(readImageSize(bytes)).toEqual({ format: 'image/jpeg', width: 1280, height: 720 });
  });

  it('reads a progressive SOF2 JPEG', () => {
    const bytes = jpeg(SOI, APP0, frame(0xc2, 750, 1334), SOS);
    expect(readImageSize(bytes)).toEqual({ format: 'image/jpeg', width: 750, height: 1334 });
  });

  it('skips FF fill bytes before markers', () => {
    const bytes = jpeg(SOI, [0xff, 0xff], APP0, [0xff, 0xff, 0xff], frame(0xc0, 320, 640));
    expect(readImageSize(bytes)).toEqual({ format: 'image/jpeg', width: 320, height: 640 });
  });

  it('gives unknown for a truncated IHDR', () => {
    const png = encodePng(4, 4, new Uint8Array(4 * 4 * 4));
    expect(readImageSize(png.subarray(0, 23))).toEqual({ format: 'unknown' });
  });

  it('gives unknown for a JPEG that reaches SOS before any SOF', () => {
    const bytes = jpeg(SOI, APP0, DQT, SOS, frame(0xc0, 1280, 720));
    expect(readImageSize(bytes)).toEqual({ format: 'unknown' });
  });

  it('gives unknown for a zero width', () => {
    const png = Buffer.from(encodePng(1, 1, new Uint8Array([0, 0, 0, 255])));
    png.writeUInt32BE(0, 16);
    expect(readImageSize(png)).toEqual({ format: 'unknown' });
    expect(readImageSize(jpeg(SOI, frame(0xc0, 0, 720)))).toEqual({ format: 'unknown' });
  });

  it('gives unknown for empty input', () => {
    expect(readImageSize(new Uint8Array(0))).toEqual({ format: 'unknown' });
  });

  it('gives unknown for GIF and WebP signatures', () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0, 0]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x1a, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 0x0d, 0, 0, 0, 0x2f, 0, 0,
      0, 0x10, 0x07, 0x10, 0x11, 0x11,
    ]);
    expect(readImageSize(gif)).toEqual({ format: 'unknown' });
    expect(readImageSize(webp)).toEqual({ format: 'unknown' });
  });
});
