import { describe, expect, test } from "bun:test";
import { contentKey, type FeedSpec } from "@reels/core";
import {
  mockAuthor,
  normalizeAsset,
  segmentBuild,
  selectionStats,
  validateBuild,
  type SegmentSource,
  type Storage,
} from "../src";
import { LECTURE_DURATION_MS, LECTURE_SEGMENTS, LECTURE_TEXT } from "../fixtures/lecture";
import { ARTICLE_HTML } from "../fixtures/article";

const emptyStorage: Storage = {
  put: async () => "local:test",
  stat: async () => ({ size: 0, mime: "application/octet-stream" }),
  open: async () => new Blob([]).stream(),
};

const lectureSource: SegmentSource = {
  assetId: "01LECTUREFIXTURE00000000000",
  ranges: [{ start: 0, end: LECTURE_DURATION_MS, unit: "time" }],
  text: LECTURE_TEXT,
  anchors: LECTURE_SEGMENTS.map(({ t0, t1 }) => ({ t0, t1 })),
};

const lectureSpec: FeedSpec = {
  version: 1,
  mode: "cover",
  generator: "v0",
  budgetMs: null,
  sources: [
    {
      assetId: lectureSource.assetId,
      contentKey: contentKey(LECTURE_TEXT),
      ranges: lectureSource.ranges,
    },
  ],
};

describe("segmentBuild", () => {
  test("47-minute fixture partitions into 94 contiguous cover slides under 2 s", async () => {
    const started = performance.now();
    const segments = segmentBuild(lectureSpec, [lectureSource]);
    const authored = await mockAuthor(segments, "cover");
    const issues = validateBuild(
      lectureSpec,
      [{ assetId: lectureSource.assetId, ranges: lectureSource.ranges }],
      segments,
      authored,
    );
    const elapsed = performance.now() - started;

    expect(segments).toHaveLength(94);
    expect(segments[0]?.start).toBe(0);
    expect(segments.at(-1)?.end).toBe(LECTURE_DURATION_MS);
    for (let index = 1; index < segments.length; index += 1) {
      expect(segments[index]?.start).toBe(segments[index - 1]?.end);
    }
    expect(issues).toEqual([]);
    expect(elapsed).toBeLessThan(2000);
  });

  test("article extract stays inside the budget and leaves omissions visible", async () => {
    const article = await normalizeAsset(
      { id: "01ARTICLEFIXTURE0000000000", kind: "web", uri: "https://fixture.example/clock", mime: null, durationMs: null },
      { storage: emptyStorage, fetchHtml: async () => ARTICLE_HTML },
    );
    const source: SegmentSource = {
      assetId: "01ARTICLEFIXTURE0000000000",
      ranges: [{ start: 0, end: article.durationMs ?? 0, unit: "time" }],
      text: article.text,
      anchors: article.anchors,
    };
    const spec: FeedSpec = {
      version: 1,
      mode: "extract",
      generator: "v0",
      budgetMs: 45_000,
      sources: [
        { assetId: source.assetId, contentKey: article.contentKey, ranges: source.ranges },
      ],
    };

    const first = segmentBuild(spec, [source]);
    const second = segmentBuild(spec, [source]);
    const authored = await mockAuthor(first, "extract");
    const stats = selectionStats(first, [{ ranges: source.ranges }]);
    const issues = validateBuild(
      spec,
      [{ assetId: source.assetId, ranges: source.ranges }],
      first,
      authored,
    );

    expect(first.length).toBeGreaterThan(0);
    expect(stats.selectedMs).toBeLessThanOrEqual(45_000);
    expect(stats.selectedMs).toBeGreaterThan(0);
    expect(stats.selectedMs).toBeLessThan(stats.totalMs);
    expect(first.map((segment) => [segment.start, segment.end])).toEqual(
      second.map((segment) => [segment.start, segment.end]),
    );
    expect(issues).toEqual([]);
  });
});
