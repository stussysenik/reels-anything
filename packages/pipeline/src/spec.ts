import {
  feedSpecSchema,
  specHash,
  type FeedMode,
  type FeedSpec,
  type Range,
} from "@reels/core";

export const GENERATOR = "v0";

export type SpecSource = {
  assetId: string;
  contentKey: string;
  ranges: Range[];
};

export type SpecInput = {
  mode: FeedMode;
  budgetMs: number | null;
  sources: SpecSource[];
  generator?: string;
};

/**
 * The one place a FeedSpec is assembled. Ranges are sorted so insertion order
 * cannot change the hash; `feedSpecSchema` enforces the mode/budget contract.
 */
export function assembleFeedSpec(input: SpecInput): { spec: FeedSpec; hash: string } {
  const spec: FeedSpec = {
    version: 1,
    mode: input.mode,
    generator: input.generator ?? GENERATOR,
    budgetMs: input.budgetMs,
    sources: input.sources.map((source) => ({
      assetId: source.assetId,
      contentKey: source.contentKey,
      ranges: [...source.ranges].sort((a, b) => a.start - b.start),
    })),
  };

  const parsed = feedSpecSchema.parse(spec);
  return { spec: parsed, hash: specHash(parsed) };
}
