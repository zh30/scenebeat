import { act, render, screen } from '@testing-library/react';
import { useReducer, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExportPanel,
  type ExportFormat,
  type ExportHandle,
  type ExportPanelProps,
  type SubtitleFormat,
} from '../src/components/ExportPanel';
import type { AspectRatioId } from '../src/core/aspectRatio';
import { buildStoryboard } from '../src/core/buildStoryboard';
import { buildEditedStoryboard } from '../src/core/editedStoryboard';
import { totalDuration, videoLengthSeconds } from '../src/core/framePlan';
import { INITIAL_RENDER_STATUS, renderStatusReducer } from '../src/core/renderStatus';
import { buildCues, formatVtt } from '../src/core/subtitles';
import type { ValidationError } from '../src/core/types';
import type { FrameContext } from '../src/video/canvasTypes';
import type { FrameClock } from '../src/video/frameClock';
import { fallbackMeasure } from '../src/video/measure';
import type { Recorder } from '../src/video/recorder';
import type { RenderDeps } from '../src/video/renderJob';
import type { VideoSupport } from '../src/video/support';

const MP4 = 'video/mp4;codecs=avc1.640028';
const created = new Date('2026-10-31T12:00:00.000Z');
const storyboard = buildEditedStoryboard(
  buildStoryboard('Revenue grew 45% last year. She said "ship it today." 首先，我们打开编辑器。', created),
  {},
);
const TOTAL_MS = totalDuration(storyboard.scenes.map((s) => s.durationMs));
const fixedNow = () => new Date(2026, 9, 31, 13, 5, 9);
const SUPPORTED: VideoSupport = { supported: true, mimeType: MP4, container: 'mp4' };
const UNSUPPORTED: VideoSupport = { supported: false };

// ---------------------------------------------------------------------------
// Browser API fakes: object URLs and anchor clicks.
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Fake render dependencies (same shape as tests/ExportPanel.test.tsx).
// ---------------------------------------------------------------------------

function fakeContext(width: number, height: number): FrameContext {
  const noop = (): void => {};
  const gradient = () => ({ addColorStop: noop }) as unknown as CanvasGradient;
  return {
    canvas: { width, height },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    font: '10px sans-serif',
    textBaseline: 'alphabetic',
    textAlign: 'start',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    setTransform: noop,
    fillRect: noop,
    fillText: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    arcTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    createPattern: () => null,
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    measureText: (text) => ({ width: text.length * 10 }),
  };
}

function createFakeDeps() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, (now: number) => void>();
  const clock: FrameClock = {
    now: () => now,
    request: (cb) => {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    },
    cancel: (id) => {
      pending.delete(id);
    },
  };
  const advanceTo = (t: number) => {
    now = t;
    const due = [...pending.values()];
    pending.clear();
    for (const cb of due) cb(now);
  };
  const recorderLog: string[] = [];
  const recorder: Recorder = {
    start: () => {
      recorderLog.push('start');
    },
    stop: () => {
      recorderLog.push('stop');
      return Promise.resolve([new Blob(['video-bytes'])]);
    },
    discard: () => {
      recorderLog.push('discard');
    },
    onError: () => {},
  };
  const track = { kind: 'video', stop: vi.fn() };
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
    getAudioTracks: () => [],
  } as unknown as MediaStream;
  const canvasSizes: Array<[number, number]> = [];
  const deps: RenderDeps = {
    createCanvas: (w, h) => {
      canvasSizes.push([w, h]);
      return { ctx: fakeContext(w, h), captureStream: () => stream };
    },
    createRecorder: () => recorder,
    clock,
    fontsReady: () => Promise.resolve(),
    createTile: () => null,
    isTypeSupported: (t) => t === MP4,
    visibility: { isHidden: () => false, onHidden: () => () => {} },
    measure: fallbackMeasure,
  };
  return { deps, advanceTo, recorderLog, canvasSizes };
}

const flush = () =>
  act(async () => {
    await new Promise<void>((r) => setTimeout(r, 0));
  });

// ---------------------------------------------------------------------------
// Harness: real renderStatusReducer, local Download_Choices, and the handleRef.
// ---------------------------------------------------------------------------

interface HarnessProps {
  handleRef: { current: ExportHandle | null };
  ratio?: AspectRatioId;
  videoSupport?: VideoSupport;
  initialFormat?: ExportFormat;
  renderDeps?: RenderDeps;
  validate?: ExportPanelProps['validate'];
  onRenderStart?: () => void;
  onFormatChange?: (format: ExportFormat) => void;
  onSubtitleFormatChange?: (format: SubtitleFormat) => void;
}

function Harness({
  handleRef,
  ratio = '16:9',
  videoSupport = SUPPORTED,
  initialFormat = 'subtitles',
  renderDeps,
  validate,
  onRenderStart,
  onFormatChange,
  onSubtitleFormatChange,
}: HarnessProps) {
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [subtitleFormat, setSubtitleFormat] = useState<SubtitleFormat>('srt');
  const [status, dispatch] = useReducer(renderStatusReducer, INITIAL_RENDER_STATUS);
  return (
    <ExportPanel
      storyboard={storyboard}
      ratio={ratio}
      videoSupport={videoSupport}
      format={format}
      onFormatChange={(f) => {
        onFormatChange?.(f);
        setFormat(f);
      }}
      subtitleFormat={subtitleFormat}
      onSubtitleFormatChange={(f) => {
        onSubtitleFormatChange?.(f);
        setSubtitleFormat(f);
      }}
      renderStatus={status}
      dispatchRender={dispatch}
      onRenderStart={onRenderStart}
      renderDeps={renderDeps}
      validate={validate}
      now={fixedNow}
      handleRef={handleRef}
    />
  );
}

function handleOf(ref: { current: ExportHandle | null }): ExportHandle {
  if (!ref.current) throw new Error('ExportHandle not set');
  return ref.current;
}

describe('ExportHandle: subtitles and storyboard', () => {
  it('sets the handle on mount and clears it on unmount', () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const { unmount } = render(<Harness handleRef={ref} />);
    expect(ref.current).not.toBeNull();
    unmount();
    expect(ref.current).toBeNull();
  });

  it('exportSubtitles("vtt") downloads WebVTT while the panel keeps SRT (11.3, 11.5, 11.6)', async () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const onFormatChange = vi.fn();
    const onSubtitleFormatChange = vi.fn();
    render(
      <Harness
        handleRef={ref}
        onFormatChange={onFormatChange}
        onSubtitleFormatChange={onSubtitleFormatChange}
      />,
    );

    let outcome: ReturnType<ExportHandle['exportSubtitles']> | undefined;
    act(() => {
      outcome = handleOf(ref).exportSubtitles('vtt');
    });

    expect(outcome).toEqual({
      ok: true,
      fileName: 'scenebeat-subtitles-20261031-130509.vtt',
      count: storyboard.scenes.length,
    });
    expect(downloads).toEqual(['scenebeat-subtitles-20261031-130509.vtt']);
    expect(createdBlobs[0].type).toBe('text/vtt');
    expect(await createdBlobs[0].text()).toBe(formatVtt(buildCues(storyboard)));

    expect(onFormatChange).not.toHaveBeenCalled();
    expect(onSubtitleFormatChange).not.toHaveBeenCalled();
    const srt = screen.getByRole('radio', { name: 'SRT (works almost everywhere)' }) as HTMLInputElement;
    expect(srt.checked).toBe(true);
    expect((screen.getByRole('radio', { name: 'Subtitles' }) as HTMLInputElement).checked).toBe(true);
  });

  it('exportStoryboardJson() downloads the storyboard file (11.4)', () => {
    const ref: { current: ExportHandle | null } = { current: null };
    render(<Harness handleRef={ref} />);
    let outcome: ReturnType<ExportHandle['exportStoryboardJson']> | undefined;
    act(() => {
      outcome = handleOf(ref).exportStoryboardJson();
    });
    expect(outcome).toEqual({
      ok: true,
      fileName: 'scenebeat-storyboard-20261031-130509.json',
      count: storyboard.scenes.length,
    });
    expect(downloads).toEqual(['scenebeat-storyboard-20261031-130509.json']);
    expect(createdBlobs[0].type).toBe('application/json');
  });

  it('returns the problems of a failing validate, with no download and no error list (11.1, 11.2)', () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const problems: ValidationError[] = [{ path: '$', message: 'broken' }];
    render(<Harness handleRef={ref} validate={() => problems} />);

    let subs: ReturnType<ExportHandle['exportSubtitles']> | undefined;
    let json: ReturnType<ExportHandle['exportStoryboardJson']> | undefined;
    act(() => {
      subs = handleOf(ref).exportSubtitles('srt');
      json = handleOf(ref).exportStoryboardJson();
    });

    expect(subs).toEqual({ ok: false, problems });
    expect(json).toEqual({ ok: false, problems });
    expect(createdBlobs).toHaveLength(0);
    expect(downloads).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('ExportHandle: video', () => {
  it('startVideo() without support returns unsupported and starts nothing (12.1)', () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const onRenderStart = vi.fn();
    render(<Harness handleRef={ref} videoSupport={UNSUPPORTED} onRenderStart={onRenderStart} />);
    let start: ReturnType<ExportHandle['startVideo']> | undefined;
    act(() => {
      start = handleOf(ref).startVideo();
    });
    expect(start).toEqual({ kind: 'unsupported' });
    expect(onRenderStart).not.toHaveBeenCalled();
    expect(document.querySelector('progress')).toBeNull();
  });

  it('startVideo() with a failing validate returns invalid and starts nothing', async () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const fake = createFakeDeps();
    const onRenderStart = vi.fn();
    const problems: ValidationError[] = [{ path: '$', message: 'broken' }];
    render(
      <Harness handleRef={ref} renderDeps={fake.deps} onRenderStart={onRenderStart} validate={() => problems} />,
    );
    let start: ReturnType<ExportHandle['startVideo']> | undefined;
    act(() => {
      start = handleOf(ref).startVideo();
    });
    await flush();
    expect(start).toEqual({ kind: 'invalid', problems });
    expect(onRenderStart).not.toHaveBeenCalled();
    expect(fake.canvasSizes).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('startVideo() starts the render like the button and downloads on completion (12.2)', async () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const fake = createFakeDeps();
    const onRenderStart = vi.fn();
    render(
      <Harness
        handleRef={ref}
        ratio="9:16"
        initialFormat="video"
        renderDeps={fake.deps}
        onRenderStart={onRenderStart}
      />,
    );

    let start: ReturnType<ExportHandle['startVideo']> | undefined;
    act(() => {
      start = handleOf(ref).startVideo();
    });
    expect(start).toEqual({
      kind: 'started',
      ratio: '9:16',
      expectedSeconds: Number(videoLengthSeconds(TOTAL_MS)),
    });
    expect(onRenderStart).toHaveBeenCalledTimes(1);
    await flush();
    expect(fake.canvasSizes).toEqual([[1080, 1920]]);
    expect(document.querySelector('progress')).not.toBeNull();

    act(() => fake.advanceTo(TOTAL_MS));
    await flush();
    expect(document.querySelector('progress')).toBeNull();
    expect(downloads).toEqual(['scenebeat-video-9x16-20261031-130509.mp4']);
    expect(handleOf(ref).cancel()).toBe(false);
  });

  it('cancel() returns true during the render and false afterwards (12.4)', async () => {
    const ref: { current: ExportHandle | null } = { current: null };
    const fake = createFakeDeps();
    render(<Harness handleRef={ref} initialFormat="video" renderDeps={fake.deps} />);

    expect(handleOf(ref).cancel()).toBe(false);

    act(() => {
      handleOf(ref).startVideo();
    });
    await flush();
    act(() => fake.advanceTo(500));

    let cancelled: boolean | undefined;
    act(() => {
      cancelled = handleOf(ref).cancel();
    });
    expect(cancelled).toBe(true);
    await flush();

    expect(fake.recorderLog).toContain('discard');
    expect(createdBlobs).toHaveLength(0);
    expect(document.querySelector('progress')).toBeNull();
    expect(handleOf(ref).cancel()).toBe(false);
  });
});
