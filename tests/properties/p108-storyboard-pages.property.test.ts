// Feature: scenebeat-webmcp, Property 108: Storyboard pages cover the storyboard
// For any list of Scene_Summaries (0 to 80 scenes) and any `limit` from 1 to
// 25, following `next_start` from `start: 0` returns pages of at most `limit`
// scenes whose concatenation equals the full list in order with each scene
// once; each page holds the scenes from its `start` to
// `min(start + limit, count) - 1`; `next_start` is `null` exactly on the page
// that ends at the last scene; and any `start` at or beyond the count gives an
// empty page with `next_start: null`.
// **Validates: Requirements 6.1, 6.2, 6.3, 6.4**
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { getStoryboardResult, sceneSummary, storyboardPage } from '../../src/core/webmcpResults';
import type { AppSnapshot, SnapshotScene } from '../../src/core/webmcpSnapshot';
import { pageLimitArb, sceneSummariesArb, storyboardPageCaseArb } from './arbitraries';

function snapshotOf(scenes: readonly SnapshotScene[]): AppSnapshot {
  const snapshot: AppSnapshot = {
    transcript: '',
    scenes,
    currentIndex: 0,
    playing: false,
    aspectRatio: '16:9',
    exportFormat: 'video',
    subtitleFormat: 'srt',
    video: { supported: false },
    render: { phase: 'idle', notice: null },
    presentation: null,
    confirmationOpen: false,
    editing: false,
  };
  return snapshot;
}

describe('Property 108: Storyboard pages cover the storyboard', () => {
  it('paging from 0 visits every scene once, in order, in pages of at most limit', () => {
    fc.assert(
      fc.property(sceneSummariesArb, pageLimitArb, (scenes, limit) => {
        const snapshot = snapshotOf(scenes);
        const count = scenes.length;
        const visited: unknown[] = [];
        let start: number | null = 0;
        let pages = 0;
        while (start !== null) {
          const result = getStoryboardResult(snapshot, start, limit);
          expect(result.ok).toBe(true);
          expect(result.scene_count).toBe(count);
          expect(result.start).toBe(start);
          const page = result.scenes as unknown[];
          const end = Math.min(start + limit, count);
          expect(page.length).toBeLessThanOrEqual(limit);
          expect(page).toEqual(scenes.slice(start, end).map(sceneSummary));
          expect(result.next_start).toBe(end < count ? end : null);
          expect(storyboardPage(scenes, start, limit)).toEqual({
            scenes: page,
            next_start: result.next_start,
          });
          visited.push(...page);
          start = result.next_start as number | null;
          pages += 1;
          expect(pages).toBeLessThanOrEqual(Math.max(1, Math.ceil(count / limit)));
        }
        expect(visited).toEqual(scenes.map(sceneSummary));
        expect(pages).toBe(Math.max(1, Math.ceil(count / limit)));
      }),
      { numRuns: 100 },
    );
  });

  it('a start at or beyond the count gives an empty page with next_start null', () => {
    fc.assert(
      fc.property(storyboardPageCaseArb, ({ scenes, limit, start }) => {
        const result = getStoryboardResult(snapshotOf(scenes), start, limit);
        const count = scenes.length;
        if (start >= count) {
          expect(result.scenes).toEqual([]);
          expect(result.next_start).toBeNull();
        } else {
          const end = Math.min(start + limit, count);
          expect(result.scenes).toEqual(scenes.slice(start, end).map(sceneSummary));
          expect(result.next_start).toBe(end < count ? end : null);
        }
        expect(result.scene_count).toBe(count);
        expect(result.start).toBe(start);
      }),
      { numRuns: 100 },
    );
  });
});
