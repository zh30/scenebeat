// Renderer tests of the Guide_Article and GuideFigure (scenebeat-help-guide
// criteria 4.10, 5.4, 5.5, 6.2, 6.3, 6.5, 9.2 to 9.5, 9.7).
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GuideArticle } from '../src/components/GuideArticle.tsx';
import { GUIDE_SECTIONS } from '../src/content/guide.ts';
import { displaySize, GUIDE_IMAGES, guideImageByFile } from '../src/content/guideImages.ts';
import { sectionHeadingId, type GuideSection } from '../src/core/guide.ts';

const FIGURE_IMAGE = GUIDE_IMAGES[0]!;

const FIXTURE: readonly GuideSection[] = [
  {
    id: 'every-kind',
    title: 'Every kind',
    blocks: [
      { kind: 'paragraph', text: ['Plain ', { k: 'code', text: 'npm' }, ' and <b>x</b>'] },
      { kind: 'subheading', title: 'A subheading' },
      { kind: 'list', style: 'bullets', items: [['Bullet one'], ['Bullet two']] },
      { kind: 'list', style: 'steps', items: [['Step one'], ['Step two']] },
      {
        kind: 'table',
        id: 'keys',
        caption: 'Keys table',
        header: ['Key', 'Action'],
        rows: [[[{ k: 'keys', keys: ['ArrowRight'] }], ['Next scene']]],
        rowHeaders: true,
      },
      { kind: 'note', tone: 'tip', title: 'Handy tip', text: ['Note body'] },
      { kind: 'figure', file: FIGURE_IMAGE.file },
    ],
  },
];

function renderFixture() {
  return render(
    <>
      <h2 id="title">Guide</h2>
      <GuideArticle sections={FIXTURE} images={GUIDE_IMAGES} labelledBy="title" />
    </>,
  );
}

describe('GuideArticle block rendering', () => {
  it('renders one block of each kind as semantic HTML', () => {
    const { container } = renderFixture();
    const article = container.querySelector('article')!;
    expect(article.getAttribute('aria-labelledby')).toBe('title');

    expect(article.querySelector('p.sb-guide__p')?.textContent).toBe('Plain npm and <b>x</b>');
    expect(article.querySelector('h4')?.textContent).toBe('A subheading');
    expect([...article.querySelectorAll('ul > li')].map((li) => li.textContent)).toEqual(['Bullet one', 'Bullet two']);
    expect([...article.querySelectorAll('ol > li')].map((li) => li.textContent)).toEqual(['Step one', 'Step two']);

    const table = article.querySelector('table')!;
    expect(table.querySelector('caption')?.textContent).toBe('Keys table');
    expect([...table.querySelectorAll('th[scope="col"]')].map((th) => th.textContent)).toEqual(['Key', 'Action']);
    const rowHeader = table.querySelector('th[scope="row"]')!;
    expect(rowHeader).not.toBeNull();
    expect(table.querySelector('td')?.textContent).toBe('Next scene');

    const key = rowHeader.querySelector('kbd kbd')!;
    expect(key.querySelector('[aria-hidden="true"]')?.textContent).toBe('→');
    expect(key.querySelector('.sb-visually-hidden')?.textContent).toBe('Right arrow');

    const aside = article.querySelector('aside')!;
    const titleId = aside.getAttribute('aria-labelledby')!;
    expect(titleId).toBeTruthy();
    expect(container.ownerDocument.getElementById(titleId)?.textContent).toBe('Handy tip');
    expect(aside.contains(container.ownerDocument.getElementById(titleId))).toBe(true);

    expect(article.querySelector('code')?.textContent).toBe('npm');

    const figure = article.querySelector('figure')!;
    expect(figure.querySelector('img')).not.toBeNull();
    expect(figure.querySelector('figcaption')?.textContent).toBe(FIGURE_IMAGE.caption);
  });

  it('renders markup-like text literally', () => {
    const { container } = renderFixture();
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>x</b>');
  });
});

describe('GuideArticle over GUIDE_SECTIONS', () => {
  function renderGuide() {
    return render(
      <>
        <h2 id="title">SceneBeat guide</h2>
        <GuideArticle sections={GUIDE_SECTIONS} images={GUIDE_IMAGES} labelledBy="title" />
      </>,
    );
  }

  it('uses h3 and h4 headings only, with prefixed section ids', () => {
    const { container } = renderGuide();
    const article = container.querySelector('article')!;
    const headings = [...article.querySelectorAll('h1, h2, h3, h4, h5, h6')];
    expect(headings.every((h) => h.tagName === 'H3' || h.tagName === 'H4')).toBe(true);
    const h3Ids = [...article.querySelectorAll('h3')].map((h) => h.id);
    expect(h3Ids).toEqual(GUIDE_SECTIONS.map((s) => sectionHeadingId(s.id)));
  });

  it('gives every image its Display_Size, lazy loading, a ./guide/ src, and its alt', () => {
    const { container } = renderGuide();
    const imgs = [...container.querySelectorAll('article img')];
    expect(imgs.length).toBeGreaterThan(0);
    for (const img of imgs) {
      const src = img.getAttribute('src')!;
      expect(src.startsWith('./guide/')).toBe(true);
      const def = guideImageByFile(src.slice('./guide/'.length), GUIDE_IMAGES)!;
      expect(def).toBeDefined();
      const size = displaySize(def);
      expect(img.getAttribute('width')).toBe(String(size.width));
      expect(img.getAttribute('height')).toBe(String(size.height));
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('decoding')).toBe('async');
      expect(img.getAttribute('alt')).toBe(def.alt);
    }
  });

  it('has no links', () => {
    const { container } = renderGuide();
    expect(container.querySelector('article [href]')).toBeNull();
  });
});

describe('GuideFigure load error', () => {
  it('shows the alt text in place of the image and keeps the caption', () => {
    const { container } = renderFixture();
    const figure = container.querySelector('figure')!;
    fireEvent.error(figure.querySelector('img')!);
    expect(figure.querySelector('img')).toBeNull();
    expect(within(figure as HTMLElement).getByText(FIGURE_IMAGE.alt)).toBeTruthy();
    expect(figure.querySelector('figcaption')?.textContent).toBe(FIGURE_IMAGE.caption);
  });
});
