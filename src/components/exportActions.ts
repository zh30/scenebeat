import type { AspectRatioId } from '../core/aspectRatio';
import { formatExportFilename, formatSubtitleFilename } from '../core/exportFilename';
import type { SubtitleFormat } from '../core/savedWork';
import { parseStoryboard, serializeStoryboard } from '../core/serialize';
import { buildCues, formatSrt, formatVtt } from '../core/subtitles';
import type { Storyboard, ValidationError } from '../core/types';
import { downloadBlob } from './download';

/** Result of the checks that run before any download. */
export type PreparedExport = { ok: true; json: string } | { ok: false; errors: ValidationError[] };

/** Result of a subtitle or storyboard download started through the ExportHandle. */
export type ExportOutcome =
  | { ok: true; fileName: string; count: number } // cue count or scene count
  | { ok: false; problems: readonly ValidationError[] };

/** Result of starting a video export through the ExportHandle. */
export type VideoStart =
  | { kind: 'started'; ratio: AspectRatioId; expectedSeconds: number }
  | { kind: 'unsupported' }
  | { kind: 'invalid'; problems: readonly ValidationError[] };

/** The Export_Panel's download paths, for callers outside the panel (the WebMCP tool host). */
export interface ExportHandle {
  exportSubtitles(format: SubtitleFormat): ExportOutcome;
  exportStoryboardJson(): ExportOutcome;
  startVideo(): VideoStart;
  /** Aborts the running Render_Job; true when one was running. */
  cancel(): boolean;
}

const SUBTITLE_MIME: Readonly<Record<SubtitleFormat, string>> = {
  srt: 'application/x-subrip',
  vtt: 'text/vtt',
};

/** serialize, parse, validate: the steps of the Export_Panel's download. */
export function prepareExport(
  storyboard: Storyboard,
  validate: (value: unknown) => ValidationError[],
): PreparedExport {
  const json = serializeStoryboard(storyboard);
  const parsed = parseStoryboard(json);
  const errors: ValidationError[] = parsed.ok
    ? validate(parsed.value)
    : [{ path: '$', message: parsed.error }];
  return errors.length > 0 ? { ok: false, errors } : { ok: true, json };
}

/** Downloads the serialized storyboard as JSON and returns the file name. */
export function downloadStoryboardFile(json: string, timestamp: Date): string {
  const fileName = formatExportFilename(timestamp);
  downloadBlob(new Blob([json], { type: 'application/json' }), fileName);
  return fileName;
}

/** Downloads one cue per scene as SRT or WebVTT and returns the file name and cue count. */
export function downloadSubtitleFile(
  storyboard: Storyboard,
  format: SubtitleFormat,
  timestamp: Date,
): { fileName: string; cueCount: number } {
  const cues = buildCues(storyboard);
  const text = format === 'srt' ? formatSrt(cues) : formatVtt(cues);
  const fileName = formatSubtitleFilename(timestamp, format);
  downloadBlob(new Blob([text], { type: SUBTITLE_MIME[format] }), fileName);
  return { fileName, cueCount: cues.length };
}
