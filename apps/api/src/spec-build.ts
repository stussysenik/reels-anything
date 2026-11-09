import { asc, eq } from "drizzle-orm";
import { ZodError } from "zod";
import { asFeedId, type FeedMode, type FeedSpec } from "@reels/core";
import { assetTexts, assets, db, feedSources } from "@reels/db";
import { assembleFeedSpec } from "@reels/pipeline";
import { ApiError } from "./errors";

export type AssembledSpec = {
  spec: FeedSpec;
  hash: string;
};

/** One assembly path for build creation and retry: same sources, same hash. */
export async function specForFeed(
  feedId: string,
  mode: FeedMode,
  budgetMs: number | null,
): Promise<AssembledSpec> {
  const rows = await db
    .select({ source: feedSources, asset: assets, text: assetTexts })
    .from(feedSources)
    .innerJoin(assets, eq(feedSources.assetId, assets.id))
    .leftJoin(assetTexts, eq(assets.id, assetTexts.assetId))
    .where(eq(feedSources.feedId, asFeedId(feedId)))
    .orderBy(asc(feedSources.ordinal));

  if (rows.length === 0) throw new ApiError("spec_invalid", "Feed has no sources");

  const sources = rows.map((row) => {
    if (row.asset.status !== "ready" || row.text === null) {
      throw new ApiError("asset_not_ready", `Asset ${row.asset.id} is not ready`);
    }
    return {
      assetId: row.asset.id,
      contentKey: row.text.contentKey,
      ranges: row.source.ranges,
    };
  });

  try {
    return assembleFeedSpec({ mode, budgetMs, sources });
  } catch (error) {
    if (error instanceof ZodError) {
      throw new ApiError("spec_invalid", error.issues[0]?.message ?? "Invalid spec");
    }
    throw error;
  }
}
