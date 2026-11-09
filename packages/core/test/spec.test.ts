import { describe, expect, test } from "bun:test";
import { type FeedSpec, feedSpecSchema, specHash, stableStringify } from "../src/spec";

const cover: FeedSpec = {
  version: 1,
  mode: "cover",
  generator: "v0",
  budgetMs: null,
  sources: [
    {
      assetId: "a",
      contentKey: "sha256:abc",
      ranges: [{ start: 0, end: 600_000, unit: "time" }],
    },
  ],
};

describe("feedSpecSchema", () => {
  test("accepts a cover spec without a budget", () => {
    expect(feedSpecSchema.parse(cover)).toEqual(cover);
  });

  test("rejects cover with a budget", () => {
    expect(feedSpecSchema.safeParse({ ...cover, budgetMs: 180_000 }).success).toBe(false);
  });

  test("requires a budget for extract", () => {
    expect(feedSpecSchema.safeParse({ ...cover, mode: "extract" }).success).toBe(false);
    expect(
      feedSpecSchema.safeParse({ ...cover, mode: "extract", budgetMs: 180_000 }).success,
    ).toBe(true);
  });

  test("requires at least one source and one range", () => {
    expect(feedSpecSchema.safeParse({ ...cover, sources: [] }).success).toBe(false);
    expect(
      feedSpecSchema.safeParse({
        ...cover,
        sources: [{ assetId: "a", contentKey: "k", ranges: [] }],
      }).success,
    ).toBe(false);
  });
});

describe("stableStringify and specHash", () => {
  test("key order does not change the string", () => {
    expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }));
  });

  test("spec hash is stable across key order", () => {
    const reordered = {
      sources: cover.sources,
      budgetMs: cover.budgetMs,
      generator: cover.generator,
      mode: cover.mode,
      version: cover.version,
    } as FeedSpec;
    expect(specHash(reordered)).toBe(specHash(cover));
  });

  test("a changed slice changes the hash", () => {
    const changed: FeedSpec = {
      ...cover,
      sources: [{ ...cover.sources[0]!, ranges: [{ start: 0, end: 300_000, unit: "time" }] }],
    };
    expect(specHash(changed)).not.toBe(specHash(cover));
  });

  test("hash is 64 hex characters", () => {
    expect(specHash(cover)).toMatch(/^[0-9a-f]{64}$/);
  });
});
