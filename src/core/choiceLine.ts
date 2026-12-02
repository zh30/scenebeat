import type { ExportFormat } from './savedWork.ts';

/** The Choice_Line while the Storyboard has no Scenes (criterion 4.4). */
export const EMPTY_CHOICE = 'Add some text first. There is nothing to download yet.';

export interface ChoiceInput {
  /** The effective Export_Format. */
  format: ExportFormat;
  /** The number of Scenes in the Storyboard. */
  sceneCount: number;
  /** The Aspect_Ratio label, for example "16:9". */
  ratioLabel: string;
  /** The video length from `videoLengthSeconds`, for example "42.5". */
  seconds: string;
}

/**
 * The one line of text in the Download_Bar that describes the current choice
 * (criteria 4.1 to 4.4).
 *
 * - sceneCount 0 or less, or not finite: EMPTY_CHOICE.
 * - video: "<ratio> · <seconds> seconds · no sound".
 * - subtitles: "<n> captions, one per scene" ("1 caption, one per scene").
 * - storyboard-json: "<n> scenes with text, style, and timing"
 *   ("1 scene with text, style, and timing").
 *
 * Pure and total: never throws.
 */
export function choiceLine(input: ChoiceInput): string {
  const { format, sceneCount, ratioLabel, seconds } = input;
  if (!Number.isFinite(sceneCount) || sceneCount <= 0) return EMPTY_CHOICE;
  const one = sceneCount === 1;
  switch (format) {
    case 'video':
      return `${ratioLabel} · ${seconds} seconds · no sound`;
    case 'subtitles':
      return one ? '1 caption, one per scene' : `${sceneCount} captions, one per scene`;
    case 'storyboard-json':
      return one
        ? '1 scene with text, style, and timing'
        : `${sceneCount} scenes with text, style, and timing`;
    default:
      return EMPTY_CHOICE;
  }
}
