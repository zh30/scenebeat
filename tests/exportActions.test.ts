import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloadStoryboardFile,
  downloadSubtitleFile,
  prepareExport,
} from '../src/components/exportActions';
import { buildStoryboard } from '../src/core/buildStoryboard';
import { buildEditedStoryboard } from '../src/core/editedStoryboard';
import { serializeStoryboard } from '../src/core/serialize';
import { buildCues, formatSrt, formatVtt } from '../src/core/subtitles';
import type { ValidationError } from '../src/core/types';
import { validateStoryboard } from '../src/core/validate';

const created = new Date('2026-10-31T12:00:00.000Z');
const storyboard = buildEditedStoryboard(
  buildStoryboard('Revenue grew 45% last year. She said "ship it today." 首先，我们打开编辑器。', created),
  {},
);
// Local time, so file names do not depend on the machine's time zone.
const timestamp = new Date(2026, 9, 31, 13, 5, 9);

let createdBlobs: Blob[];
let downloads: string[];
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
  createdBlobs = [];
  downloads = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    createdBlobs.push(blob);
    return 'blob:scenebeat-test';
  }) as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

describe('prepareExport', () => {
  it('returns the serialized JSON for a valid storyboard', () => {
    const validate = vi.fn(validateStoryboard);
    const prepared = prepareExport(storyboard, validate);
    expect(prepared).toEqual({ ok: true, json: serializeStoryboard(storyboard) });
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate.mock.calls[0][0]).toEqual(JSON.parse(serializeStoryboard(storyboard)));
    expect(createdBlobs).toHaveLength(0);
  });

  it('returns the errors of the validator', () => {
    const errors: ValidationError[] = [
      { path: '$.scenes[0].text', message: 'broken' },
      { path: '$.sceneCount', message: 'wrong' },
    ];
    expect(prepareExport(storyboard, () => errors)).toEqual({ ok: false, errors });
    expect(createdBlobs).toHaveLength(0);
  });
});

describe('download helpers', () => {
  it('downloadStoryboardFile downloads the JSON as application/json with the storyboard name', async () => {
    const json = serializeStoryboard(storyboard);
    const fileName = downloadStoryboardFile(json, timestamp);
    expect(fileName).toBe('scenebeat-storyboard-20261031-130509.json');
    expect(downloads).toEqual([fileName]);
    expect(createdBlobs).toHaveLength(1);
    expect(createdBlobs[0].type).toBe('application/json');
    expect(await createdBlobs[0].text()).toBe(json);
  });

  it('downloadSubtitleFile downloads SRT as application/x-subrip', async () => {
    const result = downloadSubtitleFile(storyboard, 'srt', timestamp);
    expect(result).toEqual({
      fileName: 'scenebeat-subtitles-20261031-130509.srt',
      cueCount: storyboard.scenes.length,
    });
    expect(downloads).toEqual([result.fileName]);
    expect(createdBlobs[0].type).toBe('application/x-subrip');
    expect(await createdBlobs[0].text()).toBe(formatSrt(buildCues(storyboard)));
  });

  it('downloadSubtitleFile downloads WebVTT as text/vtt', async () => {
    const result = downloadSubtitleFile(storyboard, 'vtt', timestamp);
    expect(result).toEqual({
      fileName: 'scenebeat-subtitles-20261031-130509.vtt',
      cueCount: storyboard.scenes.length,
    });
    expect(downloads).toEqual([result.fileName]);
    expect(createdBlobs[0].type).toBe('text/vtt');
    const text = await createdBlobs[0].text();
    expect(text).toBe(formatVtt(buildCues(storyboard)));
    expect(text.startsWith('WEBVTT')).toBe(true);
  });
});
