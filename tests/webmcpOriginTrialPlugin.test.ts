// Feature: scenebeat-webmcp. The Vite plugin around the Origin_Trial_Injector.
// **Validates: Requirements 2.1, 2.2, 2.3, 2.8**
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite';
import { describe, expect, it } from 'vitest';
import { originTrialPlugin } from '../scripts/originTrialPlugin';

const TOKEN = 'AqLtR0oKsv+abc/DEF123=';
const INDEX_HTML = readFileSync(resolve(__dirname, '..', 'index.html'), 'utf8');

/** Runs the plugin's transformIndexHtml hook (function or object form) and returns its tags. */
function tagsOf(plugin: Plugin, html: string): HtmlTagDescriptor[] {
  const hook = plugin.transformIndexHtml;
  const fn = typeof hook === 'function' ? hook : hook?.handler;
  if (typeof fn !== 'function') throw new Error('plugin has no transformIndexHtml hook');
  const ctx = { path: '/index.html', filename: 'index.html' } as IndexHtmlTransformContext;
  const result = fn.call({} as never, html, ctx);
  if (!Array.isArray(result)) throw new Error('expected a tag descriptor array');
  return result;
}

/** Applies a tag descriptor to a parsed document, as Vite does for head-prepend. */
function applyTag(doc: Document, tag: HtmlTagDescriptor): void {
  const el = doc.createElement(tag.tag);
  for (const [name, value] of Object.entries(tag.attrs ?? {})) {
    if (typeof value === 'string') el.setAttribute(name, value);
    else if (value === true) el.setAttribute(name, '');
  }
  expect(tag.injectTo).toBe('head-prepend');
  doc.head.prepend(el);
}

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('originTrialPlugin', () => {
  it.each([
    ['undefined', undefined],
    ['an empty string', ''],
    ['whitespace', ' \t\n '],
  ])('returns null for %s (criterion 2.2)', (_label, raw) => {
    expect(originTrialPlugin(raw)).toBeNull();
  });

  it('injects exactly one origin-trial meta tag with the trimmed token (criterion 2.1)', () => {
    const plugin = originTrialPlugin(`  ${TOKEN}\n`);
    expect(plugin).not.toBeNull();
    const tags = tagsOf(plugin as Plugin, INDEX_HTML);
    expect(tags).toEqual([
      { tag: 'meta', attrs: { 'http-equiv': 'origin-trial', content: TOKEN }, injectTo: 'head-prepend' },
    ]);
  });

  it('throws for an invalid token, naming the variable without the token (criterion 2.3)', () => {
    const bad = 'secret<token>value';
    let error: unknown;
    try {
      originTrialPlugin(bad);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toContain('VITE_WEBMCP_ORIGIN_TRIAL');
    expect(message).not.toContain(bad);
    expect(message).not.toContain('secret');
  });

  it('leaves the rest of the real index.html head unchanged (criterion 2.8)', () => {
    const original = parse(INDEX_HTML);
    const transformed = parse(INDEX_HTML);
    const tags = tagsOf(originTrialPlugin(TOKEN) as Plugin, INDEX_HTML);
    expect(tags).toHaveLength(1);
    applyTag(transformed, tags[0]);

    const children = Array.from(transformed.head.children);
    const first = children[0];
    expect(first.tagName).toBe('META');
    expect(first.getAttribute('http-equiv')).toBe('origin-trial');
    expect(first.getAttribute('content')).toBe(TOKEN);
    expect(transformed.head.querySelectorAll('meta[http-equiv="origin-trial"]')).toHaveLength(1);

    first.remove();
    expect(transformed.head.innerHTML).toBe(original.head.innerHTML);
    expect(transformed.body.innerHTML).toBe(original.body.innerHTML);
  });
});
