import { Fragment, type ReactNode } from 'react';
import {
  keyLabel,
  NOTE_TITLES,
  sectionHeadingId,
  type GuideBlock,
  type GuideSection,
  type Inline,
  type NoteTone,
  type RichText,
} from '../core/guide.ts';
import { guideImageByFile, type GuideImage } from '../content/guideImages.ts';
import { GuideFigure } from './GuideFigure.tsx';
import { InfoIcon, LockIcon, TipIcon } from './icons.tsx';

export interface GuideArticleProps {
  sections: readonly GuideSection[];
  images: readonly GuideImage[];
  /** Id of the element that names the article (the dialog title). */
  labelledBy: string;
}

const TONE_ICONS: Readonly<Record<NoteTone, () => JSX.Element>> = {
  tip: TipIcon,
  limit: InfoIcon,
  privacy: LockIcon,
};

/** Caption id of a table block: `sb-guide-table-<id>`. */
function tableCaptionId(tableId: string): string {
  return `sb-guide-table-${tableId}`;
}

/** Title id of a note block, unique per section and block position. */
function noteTitleId(sectionId: string, blockIndex: number): string {
  return `sb-guide-note-${sectionId}-${blockIndex}`;
}

function eyebrow(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function renderKeys(keys: readonly string[], key: number): ReactNode {
  return (
    <kbd key={key} className="sb-key-combo">
      {keys.map((name, i) => {
        const label = keyLabel(name);
        return (
          <Fragment key={i}>
            {i > 0 && '+'}
            <kbd className="sb-key">
              <span aria-hidden="true">{label.glyph}</span>
              <span className="sb-visually-hidden">{label.name}</span>
            </kbd>
          </Fragment>
        );
      })}
    </kbd>
  );
}

function renderInline(part: Inline, key: number): ReactNode {
  if (typeof part === 'string') return <Fragment key={key}>{part}</Fragment>;
  switch (part.k) {
    case 'strong':
      return <strong key={key}>{part.text}</strong>;
    case 'code':
      return <code key={key}>{part.text}</code>;
    case 'ui':
      return (
        <strong key={key} className="sb-guide__ui">
          {part.text}
        </strong>
      );
    case 'keys':
      return renderKeys(part.keys, key);
  }
}

/** Rich text as React children; every string is a text child (criterion 6.3). */
function renderRich(text: RichText): ReactNode {
  return text.map((part, i) => renderInline(part, i));
}

function renderBlock(
  block: GuideBlock,
  sectionId: string,
  blockIndex: number,
  images: readonly GuideImage[],
): ReactNode {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p key={blockIndex} className={block.lead === true ? 'sb-guide__p sb-guide__lead' : 'sb-guide__p'}>
          {renderRich(block.text)}
        </p>
      );
    case 'subheading':
      return (
        <h4 key={blockIndex} className="sb-guide__h4">
          {block.title}
        </h4>
      );
    case 'list': {
      const items = block.items.map((item, i) => <li key={i}>{renderRich(item)}</li>);
      return block.style === 'steps' ? (
        <ol key={blockIndex} className="sb-guide__steps">
          {items}
        </ol>
      ) : (
        <ul key={blockIndex} className="sb-guide__list">
          {items}
        </ul>
      );
    }
    case 'table': {
      const captionId = tableCaptionId(block.id);
      return (
        <div
          key={blockIndex}
          className="sb-guide__table-wrap"
          role="region"
          tabIndex={0}
          aria-labelledby={captionId}
        >
          <table className="sb-guide__table">
            <caption id={captionId}>{block.caption}</caption>
            <thead>
              <tr>
                {block.header.map((cell, i) => (
                  <th key={i} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) =>
                    c === 0 && block.rowHeaders === true ? (
                      <th key={c} scope="row">
                        {renderRich(cell)}
                      </th>
                    ) : (
                      <td key={c}>{renderRich(cell)}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'note': {
      const titleId = noteTitleId(sectionId, blockIndex);
      const Icon = TONE_ICONS[block.tone];
      return (
        <aside key={blockIndex} className="sb-guide__note" data-tone={block.tone} aria-labelledby={titleId}>
          <Icon />
          <p id={titleId} className="sb-guide__note-title">
            {block.title ?? NOTE_TITLES[block.tone]}
          </p>
          <p className="sb-guide__p">{renderRich(block.text)}</p>
        </aside>
      );
    }
    case 'figure':
      return <GuideFigure key={blockIndex} image={guideImageByFile(block.file, images)} file={block.file} />;
  }
}

/**
 * The Guide_Article: one `section` per Guide_Section, each named by its `h3`
 * (`id` = `sectionHeadingId`, focusable by script for the Contents_Links), and
 * blocks rendered as semantic HTML (criteria 5.4, 5.5, 6.2). Text content only:
 * no raw HTML and no links (criteria 6.3, 6.5).
 */
export function GuideArticle({ sections, images, labelledBy }: GuideArticleProps) {
  return (
    <article className="sb-guide" aria-labelledby={labelledBy}>
      {sections.map((section, index) => {
        const headingId = sectionHeadingId(section.id);
        return (
          <section key={section.id} className="sb-guide__section" aria-labelledby={headingId}>
            <p className="sb-guide__eyebrow" aria-hidden="true">
              {eyebrow(index)}
            </p>
            <h3 id={headingId} className="sb-guide__h3" tabIndex={-1}>
              {section.title}
            </h3>
            {section.blocks.map((block, i) => renderBlock(block, section.id, i, images))}
          </section>
        );
      })}
    </article>
  );
}
