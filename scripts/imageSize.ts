// Image_Size_Reader: the format and pixel size of a PNG or JPEG from its header bytes.
// Pure: no file system, no clock, never throws.

export type ImageType = 'image/png' | 'image/jpeg';
export type ImageInfo = { format: ImageType; width: number; height: number } | { format: 'unknown' };

const UNKNOWN: ImageInfo = { format: 'unknown' };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR = [0x49, 0x48, 0x44, 0x52];

/** Start-of-frame markers: C0 to C3, C5 to C7, C9 to CB, CD to CF (not C4 DHT, C8 JPG, CC DAC). */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** Markers without a length field: RST0 to RST7, TEM, SOI. */
function hasNoLength(marker: number): boolean {
  return (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xd8;
}

function uint16(bytes: Uint8Array, at: number): number {
  return (bytes[at] << 8) | bytes[at + 1];
}

function uint32(bytes: Uint8Array, at: number): number {
  return ((bytes[at] << 24) >>> 0) + (bytes[at + 1] << 16) + (bytes[at + 2] << 8) + bytes[at + 3];
}

function startsWith(bytes: Uint8Array, prefix: readonly number[], at = 0): boolean {
  if (bytes.length < at + prefix.length) return false;
  return prefix.every((value, i) => bytes[at + i] === value);
}

function sized(format: ImageType, width: number, height: number): ImageInfo {
  return width > 0 && height > 0 ? { format, width, height } : UNKNOWN;
}

function readPng(bytes: Uint8Array): ImageInfo {
  if (bytes.length < 24 || !startsWith(bytes, IHDR, 12)) return UNKNOWN;
  return sized('image/png', uint32(bytes, 16), uint32(bytes, 20));
}

function readJpeg(bytes: Uint8Array): ImageInfo {
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return UNKNOWN;
    // Skip fill bytes: a marker may be preceded by any number of FF.
    while (i < bytes.length && bytes[i] === 0xff) i += 1;
    if (i >= bytes.length) return UNKNOWN;
    const markerAt = i - 1; // the last FF before the marker byte
    const marker = bytes[i];
    i += 1;
    if (hasNoLength(marker)) continue;
    if (marker === 0xd9 || marker === 0xda) return UNKNOWN;
    if (i + 2 > bytes.length) return UNKNOWN;
    const length = uint16(bytes, i);
    if (length < 2) return UNKNOWN;
    if (isStartOfFrame(marker)) {
      if (markerAt + 9 > bytes.length) return UNKNOWN;
      return sized('image/jpeg', uint16(bytes, markerAt + 7), uint16(bytes, markerAt + 5));
    }
    const end = i + length;
    if (end > bytes.length) return UNKNOWN;
    i = end;
  }
  return UNKNOWN;
}

/** Never throws; reads only the header bytes. */
export function readImageSize(bytes: Uint8Array): ImageInfo {
  try {
    // Realm-independent check: a Node Buffer is not `instanceof` another realm's Uint8Array (jsdom).
    if (!ArrayBuffer.isView(bytes) || bytes instanceof DataView) return UNKNOWN;
    if (startsWith(bytes, PNG_SIGNATURE)) return readPng(bytes);
    if (startsWith(bytes, [0xff, 0xd8])) return readJpeg(bytes);
    return UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}
