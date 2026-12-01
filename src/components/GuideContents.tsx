import type { MouseEvent } from 'react';
import type { ContentsEntry } from '../core/guide.ts';

export interface GuideContentsProps {
  entries: readonly ContentsEntry[];
  /** `aria-current="location"` on the link at this index. */
  activeIndex: number;
  onNavigate(entry: ContentsEntry): void;
}

/** True for a click the dialog handles itself: primary button, no modifier key. */
function isPlainPrimaryClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  );
}

/**
 * The Table_Of_Contents: `<nav aria-label="Guide contents">` with an `ol` of
 * `<a href="#sb-guide-<id>">` (criteria 5.1, 5.3). A plain primary click is
 * handled in the dialog without changing the URL; a click with a modifier key
 * or a middle button keeps the browser default.
 */
export function GuideContents({ entries, activeIndex, onNavigate }: GuideContentsProps) {
  return (
    <nav className="sb-help__toc" aria-label="Guide contents">
      <p className="sb-help__toc-label" aria-hidden="true">
        Contents
      </p>
      <ol className="sb-help__toc-list">
        {entries.map((entry, index) => (
          <li key={entry.id} className="sb-help__toc-item">
            <a
              className="sb-help__toc-link"
              href={`#${entry.headingId}`}
              aria-current={index === activeIndex ? 'location' : undefined}
              onClick={(event) => {
                if (!isPlainPrimaryClick(event)) return;
                event.preventDefault();
                onNavigate(entry);
              }}
            >
              <span className="sb-help__toc-num" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="sb-help__toc-title">{entry.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
