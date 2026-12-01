import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { tableOfContents } from '../core/guide.ts';
import type { ContentsEntry, GuideSection } from '../core/guide.ts';
import { activeSectionIndex, scrollKeyTarget, sectionScrollTop } from '../core/guideScroll.ts';
import type { RegionMetrics } from '../core/guideScroll.ts';
import type { LayoutMode } from '../core/layoutMode.ts';
import { GUIDE_SECTIONS } from '../content/guide.ts';
import { GUIDE_IMAGES } from '../content/guideImages.ts';
import type { GuideImage } from '../content/guideImages.ts';
import { GuideArticle } from './GuideArticle.tsx';
import { GuideContents } from './GuideContents.tsx';
import { CloseIcon } from './icons.tsx';

export const HELP_TITLE = 'SceneBeat guide';
export const CLOSE_LABEL = 'Close guide';

export interface HelpDialogProps {
  /** Nothing is rendered while false. */
  open: boolean;
  /** Written to `data-layout` (criterion 4.3). */
  layout: LayoutMode;
  /** Escape, "Close guide", or a UA-initiated close. */
  onClose(): void;
  /** Article_Region scrollTop kept for the page lifetime (criterion 2.10). */
  scrollMemory: { current: number };
  sections?: readonly GuideSection[];
  images?: readonly GuideImage[];
}

/** Gap between the region top and a Contents_Link target heading (criterion 5.2). */
const HEADING_GAP = 16;
/** How far below the region top a heading still counts as the current section. */
const ACTIVE_THRESHOLD = 24;
const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex="0"]';

function nativeModalSupported(): boolean {
  return (
    typeof HTMLDialogElement !== 'undefined' &&
    typeof HTMLDialogElement.prototype.showModal === 'function'
  );
}

function metricsOf(region: HTMLElement): RegionMetrics {
  return {
    scrollTop: region.scrollTop,
    clientHeight: region.clientHeight,
    scrollHeight: region.scrollHeight,
  };
}

/** True when `a` comes before `b` in document order. */
function precedes(a: Node, b: Node): boolean {
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

/**
 * The Help_Dialog (criteria 2.2 to 2.6, 2.8 to 2.11, 3.3, 4.3, 4.5, 5.2, 5.3):
 * a native modal `<dialog>` where `showModal()` exists, else an accessible
 * `role="dialog" aria-modal="true"` element. It receives no app state and
 * calls nothing but `onClose`; focus return is done by `App`.
 */
export function HelpDialog({ open, ...rest }: HelpDialogProps) {
  if (!open) return null;
  return <HelpDialogBody {...rest} />;
}

function HelpDialogBody({
  layout,
  onClose,
  scrollMemory,
  sections = GUIDE_SECTIONS,
  images = GUIDE_IMAGES,
}: Omit<HelpDialogProps, 'open'>) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Decided once per opening so the rendered element never switches.
  const nativeRef = useRef<boolean | null>(null);
  if (nativeRef.current === null) nativeRef.current = nativeModalSupported();
  const native = nativeRef.current;

  const entries = useMemo(() => tableOfContents(sections), [sections]);
  const [activeIndex, setActiveIndex] = useState(() => (entries.length > 0 ? 0 : -1));

  const headingOf = useCallback((entry: ContentsEntry): HTMLElement | null => {
    const region = regionRef.current;
    if (!region) return null;
    const heading = region.ownerDocument.getElementById(entry.headingId);
    return heading && region.contains(heading) ? heading : null;
  }, []);

  const updateActive = useCallback(() => {
    const region = regionRef.current;
    if (!region) return;
    const offsets: number[] = [];
    for (const entry of entries) {
      const heading = headingOf(entry);
      offsets.push(heading ? heading.offsetTop : Number.POSITIVE_INFINITY);
    }
    const next = activeSectionIndex(offsets, region.scrollTop, ACTIVE_THRESHOLD);
    setActiveIndex((current) => (current === next ? current : next));
  }, [entries, headingOf]);

  // Open before App's inert effect: showModal, restore the scroll, focus the title.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const region = regionRef.current;
    let closing = false;
    let onCancel: ((e: Event) => void) | null = null;
    let onNativeClose: (() => void) | null = null;

    if (native && dialog) {
      onCancel = (e: Event) => {
        // Keep React in control of closing.
        e.preventDefault();
        onCloseRef.current();
      };
      onNativeClose = () => {
        // A close the dialog did not request (for example a repeated Escape).
        if (!closing) onCloseRef.current();
      };
      dialog.addEventListener('cancel', onCancel);
      dialog.addEventListener('close', onNativeClose);
      try {
        if (!dialog.open) dialog.showModal();
      } catch {
        dialog.setAttribute('open', '');
      }
    }
    if (region) region.scrollTop = scrollMemory.current;
    titleRef.current?.focus({ preventScroll: true });

    return () => {
      closing = true;
      if (region) scrollMemory.current = region.scrollTop;
      if (dialog) {
        if (onCancel) dialog.removeEventListener('cancel', onCancel);
        if (onNativeClose) dialog.removeEventListener('close', onNativeClose);
        try {
          if (dialog.open) dialog.close();
        } catch {
          /* element already detached */
        }
      }
    };
  }, [native, scrollMemory]);

  // Scroll spy: the Contents_Link of the section under the region top.
  useEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    updateActive();
    region.addEventListener('scroll', updateActive, { passive: true });
    return () => region.removeEventListener('scroll', updateActive);
  }, [updateActive]);

  const navigate = (entry: ContentsEntry) => {
    const region = regionRef.current;
    const heading = headingOf(entry);
    if (!region || !heading) return;
    region.scrollTop = sectionScrollTop(heading.offsetTop, HEADING_GAP, metricsOf(region));
    heading.focus({ preventScroll: true });
  };

  const container = (): HTMLElement | null => (native ? dialogRef.current : fallbackRef.current);

  const trapTab = (e: KeyboardEvent<HTMLElement>, root: HTMLElement) => {
    const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = root.ownerDocument.activeElement;
    const inList = active instanceof HTMLElement && items.includes(active);
    let target: HTMLElement | null = null;
    if (inList) {
      if (e.shiftKey && active === first) target = last;
      else if (!e.shiftKey && active === last) target = first;
    } else if (active instanceof Node && root.contains(active) && active !== root) {
      // Inside the dialog but not in the list (the title, a focused h3).
      target = e.shiftKey
        ? ([...items].reverse().find((el) => precedes(el, active)) ?? last)
        : (items.find((el) => precedes(active, el)) ?? first);
    } else {
      target = e.shiftKey ? last : first;
    }
    if (target) {
      e.preventDefault();
      target.focus();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const root = container();
    if (!root) return;
    if (e.key === 'Escape') {
      // The native path closes through the `cancel` event.
      if (native) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Tab') {
      trapTab(e, root);
      return;
    }
    if (e.target !== titleRef.current && e.target !== root) return;
    const region = regionRef.current;
    if (!region) return;
    const next = scrollKeyTarget(
      { key: e.key, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey },
      metricsOf(region),
    );
    if (next === null) return;
    e.preventDefault();
    region.scrollTop = next;
  };

  const body = (
    <>
      <header className="sb-help__header">
        <span className="sb-help__mark" aria-hidden="true" />
        <h2 ref={titleRef} id={titleId} className="sb-help__title" tabIndex={-1}>
          {HELP_TITLE}
        </h2>
        <button
          type="button"
          className="sb-help__close"
          aria-label={CLOSE_LABEL}
          title={CLOSE_LABEL}
          onClick={() => onClose()}
        >
          <CloseIcon />
        </button>
      </header>
      <div
        ref={regionRef}
        className="sb-help__region"
        data-scroll-region=""
        tabIndex={0}
        role="region"
        aria-label="Guide article"
      >
        <div className="sb-help__layout">
          <GuideContents entries={entries} activeIndex={activeIndex} onNavigate={navigate} />
          <GuideArticle sections={sections} images={images} labelledBy={titleId} />
        </div>
      </div>
    </>
  );

  if (native) {
    return (
      <dialog
        ref={dialogRef}
        className="sb-help"
        data-layout={layout}
        aria-labelledby={titleId}
        onKeyDown={handleKeyDown}
      >
        {body}
      </dialog>
    );
  }

  return (
    <div className="sb-help-backdrop">
      <div
        ref={fallbackRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sb-help sb-help--fallback"
        data-layout={layout}
        onKeyDown={handleKeyDown}
      >
        {body}
      </div>
    </div>
  );
}
