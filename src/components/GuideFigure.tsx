import { useState } from 'react';
import { displaySize, guideImageUrl, type GuideImage } from '../content/guideImages.ts';

export interface GuideFigureProps {
  /** The Guide_Image definition for `file`, or `undefined` for an unknown file. */
  image: GuideImage | undefined;
  file: string;
}

type FrameState = 'loading' | 'loaded' | 'error';

/** Text shown in the box when `file` has no Guide_Image definition. */
const UNKNOWN_IMAGE_TEXT = 'Image not available';

/**
 * One figure of the help guide: a `figure` with a reserved box (inline
 * `aspect-ratio` and `max-width` from the Display_Size), a lazy `img`, and a
 * `figcaption` (criteria 9.2 to 9.5). On a load error the box keeps its size
 * and shows the alt text instead of the image; the caption stays (criterion 9.7).
 */
export function GuideFigure({ image, file }: GuideFigureProps) {
  // Track the file the state belongs to, so a new file starts in `loading`.
  const [load, setLoad] = useState<{ file: string; state: FrameState }>({ file, state: 'loading' });
  const frameState: FrameState = load.file === file ? load.state : 'loading';

  if (image === undefined) {
    return (
      <figure className="sb-guide__figure">
        <div className="sb-guide__mat">
          <div className="sb-guide__frame" data-state="error">
            <p className="sb-guide__fallback">{UNKNOWN_IMAGE_TEXT}</p>
          </div>
        </div>
      </figure>
    );
  }

  const size = displaySize(image);

  return (
    <figure className="sb-guide__figure">
      <div className="sb-guide__mat">
        <div
          className="sb-guide__frame"
          style={{ aspectRatio: `${image.width} / ${image.height}`, maxWidth: `${size.width}px` }}
          data-state={frameState}
        >
          {frameState === 'error' ? (
            <p className="sb-guide__fallback">{image.alt}</p>
          ) : (
            <img
              src={guideImageUrl(file)}
              width={size.width}
              height={size.height}
              alt={image.alt}
              loading="lazy"
              decoding="async"
              onLoad={() => setLoad({ file, state: 'loaded' })}
              onError={() => setLoad({ file, state: 'error' })}
            />
          )}
        </div>
      </div>
      <figcaption className="sb-guide__caption">{image.caption}</figcaption>
    </figure>
  );
}
