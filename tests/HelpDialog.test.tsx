import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CLOSE_LABEL, HELP_TITLE, HelpDialog } from '../src/components/HelpDialog';
import { GUIDE_SECTIONS } from '../src/content/guide';
import { sectionHeadingId } from '../src/core/guide';
import type { LayoutMode } from '../src/core/layoutMode';

// Feature: scenebeat-help-guide. The Help_Dialog component.
// Requirements 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 2.10, 3.3, 4.3, 4.5, 5.1, 5.2, 5.3.

// ---------------------------------------------------------------------------
// Prototype stubs: HTMLDialogElement showModal/close, and the layout metrics
// jsdom does not compute (clientHeight, scrollHeight, offsetTop).
// ---------------------------------------------------------------------------

type Stub = { target: object; key: string; original: PropertyDescriptor | undefined };
const stubs: Stub[] = [];

function stub(target: object, key: string, descriptor: PropertyDescriptor) {
  stubs.push({ target, key, original: Object.getOwnPropertyDescriptor(target, key) });
  Object.defineProperty(target, key, { configurable: true, ...descriptor });
}

function restoreStubs() {
  while (stubs.length > 0) {
    const { target, key, original } = stubs.pop()!;
    if (original) Object.defineProperty(target, key, original);
    else delete (target as Record<string, unknown>)[key];
  }
}

const REGION_CLIENT_HEIGHT = 500;
const REGION_SCROLL_HEIGHT = 20000;
/** Stubbed offsetTop of the heading of section i. */
const SECTION_STEP = 1000;
const headingOffsets = new Map<string, number>(
  GUIDE_SECTIONS.map((s, i) => [sectionHeadingId(s.id), i * SECTION_STEP]),
);

function stubMetrics() {
  const isRegion = (el: Element) => el.classList.contains('sb-help__region');
  stub(Element.prototype, 'clientHeight', {
    get(this: Element) {
      return isRegion(this) ? REGION_CLIENT_HEIGHT : 0;
    },
  });
  stub(Element.prototype, 'scrollHeight', {
    get(this: Element) {
      return isRegion(this) ? REGION_SCROLL_HEIGHT : 0;
    },
  });
  stub(HTMLElement.prototype, 'offsetTop', {
    get(this: HTMLElement) {
      return headingOffsets.get(this.id) ?? 0;
    },
  });
}

/** Forces the fallback path (no showModal). */
function useFallback() {
  stub(HTMLDialogElement.prototype, 'showModal', { value: undefined, writable: true });
}

function useNative() {
  const showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  const close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  });
  stub(HTMLDialogElement.prototype, 'showModal', { value: showModal, writable: true });
  stub(HTMLDialogElement.prototype, 'close', { value: close, writable: true });
  return { showModal, close };
}

function renderDialog(opts: { layout?: LayoutMode; memory?: { current: number } } = {}) {
  const onClose = vi.fn();
  const scrollMemory = opts.memory ?? { current: 0 };
  const layout = opts.layout ?? 'wide';
  const utils = render(
    <HelpDialog open layout={layout} onClose={onClose} scrollMemory={scrollMemory} />,
  );
  const root = utils.container.querySelector<HTMLElement>('.sb-help')!;
  const region = root.querySelector<HTMLElement>('.sb-help__region')!;
  const title = root.querySelector<HTMLHeadingElement>('h2')!;
  const closeButton = root.querySelector<HTMLButtonElement>('.sb-help__close')!;
  const rerenderWith = (next: { open?: boolean; layout?: LayoutMode }) =>
    utils.rerender(
      <HelpDialog
        open={next.open ?? true}
        layout={next.layout ?? layout}
        onClose={onClose}
        scrollMemory={scrollMemory}
      />,
    );
  return { ...utils, onClose, scrollMemory, root, region, title, closeButton, rerenderWith };
}

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex="0"]';

beforeEach(stubMetrics);
afterEach(() => {
  cleanup();
  restoreStubs();
});

describe('HelpDialog (fallback without showModal)', () => {
  beforeEach(useFallback);

  it('renders nothing while closed', () => {
    const { container } = render(
      <HelpDialog open={false} layout="wide" onClose={() => {}} scrollMemory={{ current: 0 }} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('is a modal role="dialog" named "SceneBeat guide" through aria-labelledby', () => {
    const { root, title } = renderDialog();
    expect(root.tagName).toBe('DIV');
    expect(root.getAttribute('role')).toBe('dialog');
    expect(root.getAttribute('aria-modal')).toBe('true');
    expect(title.textContent).toBe(HELP_TITLE);
    expect(root.getAttribute('aria-labelledby')).toBe(title.id);
    expect(screen.getByRole('dialog', { name: HELP_TITLE })).toBe(root);
  });

  it('moves focus to the title on open', () => {
    const { title } = renderDialog();
    expect(document.activeElement).toBe(title);
  });

  it('Escape calls onClose', () => {
    const { onClose, region } = renderDialog();
    fireEvent.keyDown(region, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('"Close guide" calls onClose and sits in the header, outside the Article_Region', () => {
    const { onClose, region, closeButton } = renderDialog();
    expect(closeButton.getAttribute('aria-label')).toBe(CLOSE_LABEL);
    expect(closeButton.closest('.sb-help__header')).not.toBeNull();
    expect(region.contains(closeButton)).toBe(false);
    fireEvent.click(closeButton);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // The trap follows DOM order over FOCUSABLE: "Close guide" first, then the
  // Article_Region, then the Contents_Links and table wrappers inside it. With
  // the full guide the last focusable element is a table wrapper, so the wrap
  // is tested from that last element, and Tab from "Close guide" is left to the
  // browser, whose next stop in DOM order is the Article_Region.
  it('keeps Tab and Shift+Tab inside the dialog', () => {
    const { root, region, closeButton, title } = renderDialog();
    const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
    expect(items[0]).toBe(closeButton);
    expect(items[1]).toBe(region);
    const last = items[items.length - 1]!;
    expect(region.contains(last)).toBe(true);

    // Tab from "Close guide" is not intercepted; the next stop is the region.
    closeButton.focus();
    expect(fireEvent.keyDown(closeButton, { key: 'Tab' })).toBe(true);
    expect(document.activeElement).toBe(closeButton);

    // Tab on the last element wraps to "Close guide".
    last.focus();
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(closeButton);

    // Shift+Tab on "Close guide" wraps to the last element.
    expect(fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);

    // From the title (not in the list), Tab goes to the next element: "Close guide".
    title.focus();
    fireEvent.keyDown(title, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);
  });

  it('puts the nav "Guide contents" first in the region layout with one link per section', () => {
    const { region } = renderDialog();
    const layout = region.querySelector('.sb-help__layout')!;
    const nav = layout.firstElementChild as HTMLElement;
    expect(nav.tagName).toBe('NAV');
    expect(nav.getAttribute('aria-label')).toBe('Guide contents');
    expect(screen.getByRole('navigation', { name: 'Guide contents' })).toBe(nav);
    const links = Array.from(nav.querySelectorAll('a'));
    expect(links).toHaveLength(GUIDE_SECTIONS.length);
    links.forEach((link, i) => {
      expect(link.querySelector('.sb-help__toc-title')!.textContent).toBe(GUIDE_SECTIONS[i]!.title);
      expect(link.getAttribute('href')).toBe(`#${sectionHeadingId(GUIDE_SECTIONS[i]!.id)}`);
    });
  });

  it('a Contents_Link click scrolls to the heading, focuses it, and leaves the URL and history alone', () => {
    const { region } = renderDialog();
    const href = window.location.href;
    const historyLength = window.history.length;
    const target = 3;
    const link = region.querySelectorAll('nav a')[target] as HTMLAnchorElement;
    fireEvent.click(link);
    // offsetTop (3000) minus the 16 px gap.
    expect(region.scrollTop).toBe(target * SECTION_STEP - 16);
    const heading = document.getElementById(sectionHeadingId(GUIDE_SECTIONS[target]!.id))!;
    expect(heading.tagName).toBe('H3');
    expect(document.activeElement).toBe(heading);
    expect(window.location.href).toBe(href);
    expect(window.history.length).toBe(historyLength);
  });

  it('ArrowDown on the title scrolls the Article_Region by 40', () => {
    const { region, title } = renderDialog();
    region.scrollTop = 100;
    fireEvent.keyDown(title, { key: 'ArrowDown' });
    expect(region.scrollTop).toBe(140);
  });

  it('data-layout follows the prop', () => {
    const { root, rerenderWith } = renderDialog({ layout: 'wide' });
    expect(root.getAttribute('data-layout')).toBe('wide');
    rerenderWith({ layout: 'compact' });
    expect(root.getAttribute('data-layout')).toBe('compact');
    rerenderWith({ layout: 'medium' });
    expect(root.getAttribute('data-layout')).toBe('medium');
  });

  it('reads the scroll memory on open and writes it on close', () => {
    const memory = { current: 1234 };
    const { region, rerenderWith } = renderDialog({ memory });
    expect(region.scrollTop).toBe(1234);
    region.scrollTop = 2500;
    rerenderWith({ open: false });
    expect(memory.current).toBe(2500);
    rerenderWith({ open: true });
    const reopened = document.querySelector<HTMLElement>('.sb-help__region')!;
    expect(reopened).not.toBe(region);
    expect(reopened.scrollTop).toBe(2500);
  });

  it('aria-current="location" follows the heading under the region top on scroll', () => {
    const { region } = renderDialog();
    const current = () =>
      Array.from(region.querySelectorAll('nav a')).findIndex(
        (a) => a.getAttribute('aria-current') === 'location',
      );
    expect(current()).toBe(0);
    expect(region.querySelectorAll('nav a[aria-current]')).toHaveLength(1);
    region.scrollTop = 2 * SECTION_STEP - 10;
    fireEvent.scroll(region);
    expect(current()).toBe(2);
    region.scrollTop = 5 * SECTION_STEP + 300;
    fireEvent.scroll(region);
    expect(current()).toBe(5);
    expect(region.querySelectorAll('nav a[aria-current]')).toHaveLength(1);
  });
});

describe('HelpDialog (native dialog)', () => {
  let showModal: ReturnType<typeof vi.fn>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    ({ showModal, close } = useNative());
  });

  it('opens a <dialog> named "SceneBeat guide" with showModal and closes it on unmount', () => {
    const { root, title, onClose, unmount } = renderDialog();
    expect(root.tagName).toBe('DIALOG');
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(root.getAttribute('aria-labelledby')).toBe(title.id);
    expect(title.textContent).toBe(HELP_TITLE);
    unmount();
    expect(close).toHaveBeenCalledTimes(1);
    // A close requested by the dialog itself does not call onClose.
    expect(onClose).not.toHaveBeenCalled();
  });

  it('moves focus to the title on open', () => {
    const { title } = renderDialog();
    expect(document.activeElement).toBe(title);
  });

  it('the cancel event (Escape) calls onClose and is prevented', () => {
    const { root, onClose } = renderDialog();
    const event = new Event('cancel', { cancelable: true });
    root.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('an unrequested close event calls onClose', () => {
    const { root, onClose } = renderDialog();
    root.dispatchEvent(new Event('close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab and Shift+Tab inside the dialog', () => {
    const { root, closeButton, region } = renderDialog();
    const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
    expect(items[1]).toBe(region);
    const last = items[items.length - 1]!;
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);
    fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('data-layout follows the prop and the close button sits outside the region', () => {
    const { root, region, closeButton, rerenderWith } = renderDialog({ layout: 'medium' });
    expect(root.getAttribute('data-layout')).toBe('medium');
    rerenderWith({ layout: 'compact' });
    expect(root.getAttribute('data-layout')).toBe('compact');
    expect(region.contains(closeButton)).toBe(false);
  });

  it('reads the scroll memory on open and writes it on close', () => {
    const memory = { current: 640 };
    const { region, rerenderWith } = renderDialog({ memory });
    expect(region.scrollTop).toBe(640);
    region.scrollTop = 900;
    rerenderWith({ open: false });
    expect(memory.current).toBe(900);
  });
});
