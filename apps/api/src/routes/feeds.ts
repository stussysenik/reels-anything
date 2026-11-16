import { Hono } from "hono";
import { z } from "zod";
import { and, asc, count, desc, eq, isNull, lte } from "drizzle-orm";
import {
  FEED_MODES,
  asAssetId,
  asBuildId,
  asFeedId,
  newBuildId,
  newFeedId,
  rangeSchema,
  validateRangeSet,
  type Bounds,
  type Range,
} from "@reels/core";
import { assets, builds, db, feedSources, feeds, memory, progress } from "@reels/db";
import { ApiError } from "../errors";
import { readJson } from "../http";
import { kickBuild } from "../jobs";
import { specForFeed } from "../spec-build";
import { buildJson, feedJson, feedSourceJson, type AssetRow, type FeedRow } from "../serialize";

const nameSchema = z.string().trim().min(1).max(120);

const sourceInputSchema = z.object({
  assetId: z.string().min(1),
  ranges: z.array(rangeSchema).min(1),
});

const createFeedSchema = z.object({
  name: nameSchema,
  defaultMode: z.enum(FEED_MODES),
  sources: z.array(sourceInputSchema).min(1),
});

const duplicateSchema = z.object({
  ranges: z.array(rangeSchema).optional(),
  mode: z.enum(FEED_MODES).optional(),
  budgetMs: z.number().int().positive().nullable().optional(),
});

const buildRequestSchema = z.object({
  mode: z.enum(FEED_MODES).optional(),
  budgetMs: z.number().int().positive().nullable().optional(),
});

type SourceInput = z.infer<typeof sourceInputSchema>;

const boundsFor = (asset: AssetRow): Bounds | null => {
  if (asset.kind === "document") {
    return asset.pageCount === null ? null : { unit: "page", max: asset.pageCount };
  }
  return asset.durationMs === null ? null : { unit: "time", max: asset.durationMs };
};

async function validateSources(sources: SourceInput[]): Promise<void> {
  for (const source of sources) {
    const [asset] = await db.select().from(assets).where(eq(assets.id, asAssetId(source.assetId)));
    if (asset === undefined) throw new ApiError("not_found", `Unknown asset ${source.assetId}`);
    if (asset.status !== "ready") {
      throw new ApiError("asset_not_ready", `Asset ${source.assetId} is ${asset.status}`);
    }
    const bounds = boundsFor(asset);
    if (bounds === null) {
      throw new ApiError("range_invalid", `Asset ${source.assetId} has no finite extent`);
    }
    const issue = validateRangeSet({ assetId: source.assetId, ranges: source.ranges }, bounds)[0];
    if (issue !== undefined) throw new ApiError("range_invalid", issue.message);
  }
}

async function loadFeed(id: string): Promise<FeedRow> {
  const [row] = await db.select().from(feeds).where(eq(feeds.id, asFeedId(id)));
  if (row === undefined) throw new ApiError("not_found", "Unknown feed");
  return row;
}

async function loadActiveFeed(id: string): Promise<FeedRow> {
  const row = await loadFeed(id);
  if (row.archivedAt !== null) throw new ApiError("not_found", "Unknown feed");
  return row;
}

function resolveMode(
  mode: "cover" | "extract",
  budgetMs: number | null | undefined,
): number | null {
  if (mode === "cover") {
    if (budgetMs !== undefined && budgetMs !== null) {
      throw new ApiError("spec_invalid", "cover takes no budget");
    }
    return null;
  }
  if (budgetMs === undefined || budgetMs === null) {
    throw new ApiError("spec_invalid", "extract requires a positive budget");
  }
  return budgetMs;
}

export const feedRoutes = new Hono();

feedRoutes.post("/", async (c) => {
  const input = await readJson(c, createFeedSchema);
  const unique = new Set(input.sources.map((source) => source.assetId));
  if (unique.size !== input.sources.length) {
    throw new ApiError("spec_invalid", "A feed has one source entry per asset");
  }
  await validateSources(input.sources);

  const id = newFeedId();
  await db.transaction(async (tx) => {
    await tx.insert(feeds).values({ id, name: input.name, defaultMode: input.defaultMode });
    await tx.insert(feedSources).values(
      input.sources.map((source, ordinal) => ({
        feedId: id,
        assetId: source.assetId,
        ordinal,
        ranges: source.ranges,
      })),
    );
  });

  const row = await loadFeed(id);
  return c.json(feedJson(row), 201);
});

feedRoutes.get("/", async (c) => {
  const rows = await db
    .select()
    .from(feeds)
    .where(isNull(feeds.archivedAt))
    .orderBy(desc(feeds.createdAt));

  const now = Date.now();
  const items = [];
  for (const row of rows) {
    const [latest] = await db
      .select()
      .from(builds)
      .where(eq(builds.feedId, row.id))
      .orderBy(desc(builds.createdAt))
      .limit(1);
    const [ready] = await db
      .select()
      .from(builds)
      .where(and(eq(builds.feedId, row.id), eq(builds.status, "ready")))
      .orderBy(desc(builds.createdAt))
      .limit(1);
    const covered =
      ready === undefined
        ? 0
        : ((
            await db
              .select({ value: count() })
              .from(progress)
              .where(and(eq(progress.buildId, ready.id), eq(progress.state, "covered")))
          )[0]?.value ?? 0);
    const due = (
      await db
        .select({ value: count() })
        .from(memory)
        .where(and(eq(memory.feedId, row.id), lte(memory.dueAt, now)))
    )[0]?.value ?? 0;

    items.push({
      ...feedJson(row),
      slideCount: ready?.slideCount ?? 0,
      coveredCount: covered,
      dueCount: due,
      buildStatus: latest?.status ?? null,
      latestBuildId: latest?.id ?? null,
      readyBuildId: ready?.id ?? null,
    });
  }

  return c.json({ feeds: items });
});

feedRoutes.get("/:id", async (c) => {
  const feed = await loadFeed(c.req.param("id"));
  const sourceRows = await db
    .select({ source: feedSources, asset: assets })
    .from(feedSources)
    .innerJoin(assets, eq(feedSources.assetId, assets.id))
    .where(eq(feedSources.feedId, feed.id))
    .orderBy(asc(feedSources.ordinal));
  const buildRows = await db
    .select()
    .from(builds)
    .where(eq(builds.feedId, feed.id))
    .orderBy(desc(builds.createdAt));

  const dueCount =
    (
      await db
        .select({ value: count() })
        .from(memory)
        .where(and(eq(memory.feedId, feed.id), lte(memory.dueAt, Date.now())))
    )[0]?.value ?? 0;

  return c.json({
    ...feedJson(feed),
    dueCount,
    sources: sourceRows.map((row) => feedSourceJson(row.source, row.asset)),
    builds: buildRows.map(buildJson),
  });
});

feedRoutes.patch("/:id", async (c) => {
  const input = await readJson(c, z.object({ name: nameSchema }));
  const [row] = await db
    .update(feeds)
    .set({ name: input.name })
    .where(eq(feeds.id, asFeedId(c.req.param("id"))))
    .returning();
  if (row === undefined) throw new ApiError("not_found", "Unknown feed");
  return c.json(feedJson(row));
});

feedRoutes.delete("/:id", async (c) => {
  const [row] = await db
    .update(feeds)
    .set({ archivedAt: Date.now() })
    .where(eq(feeds.id, asFeedId(c.req.param("id"))))
    .returning();
  if (row === undefined) throw new ApiError("not_found", "Unknown feed");
  return c.body(null, 204);
});

feedRoutes.post("/:id/duplicate", async (c) => {
  const original = await loadActiveFeed(c.req.param("id"));
  const input = await readJson(c, duplicateSchema);
  const sourceRows = await db
    .select()
    .from(feedSources)
    .where(eq(feedSources.feedId, original.id))
    .orderBy(asc(feedSources.ordinal));

  if (input.ranges !== undefined && sourceRows.length !== 1) {
    throw new ApiError("spec_invalid", "Range override needs a single-source feed");
  }

  const sources: SourceInput[] = sourceRows.map((row) => ({
    assetId: row.assetId,
    ranges: input.ranges ?? row.ranges,
  }));
  await validateSources(sources);

  const mode = input.mode ?? original.defaultMode;
  const budgetMs = resolveMode(mode, input.budgetMs);
  const id = newFeedId();
  const name = `${original.name} ${mode === "extract" ? "shorter" : "copy"}`;

  await db.transaction(async (tx) => {
    await tx.insert(feeds).values({ id, name, defaultMode: mode });
    await tx.insert(feedSources).values(
      sources.map((source, ordinal) => ({
        feedId: id,
        assetId: source.assetId,
        ordinal,
        ranges: source.ranges as Range[],
      })),
    );
  });

  const row = await loadFeed(id);
  return c.json(feedJson(row), 201);
});

feedRoutes.post("/:id/builds", async (c) => {
  const feed = await loadActiveFeed(c.req.param("id"));
  const input = await readJson(c, buildRequestSchema);
  const mode = input.mode ?? feed.defaultMode;
  const budgetMs = resolveMode(mode, input.budgetMs);

  const assembled = await specForFeed(feed.id, mode, budgetMs);
  const [existing] = await db
    .select()
    .from(builds)
    .where(and(eq(builds.feedId, feed.id), eq(builds.specHash, assembled.hash)));

  if (existing !== undefined) {
    return c.json(buildJson(existing), 200);
  }

  const id = newBuildId();
  let row;
  try {
    [row] = await db
      .insert(builds)
      .values({
        id,
        feedId: feed.id,
        mode,
        budgetMs,
        specHash: assembled.hash,
        generator: assembled.spec.generator,
        status: "queued",
      })
      .returning();
  } catch {
    const [raced] = await db
      .select()
      .from(builds)
      .where(and(eq(builds.feedId, feed.id), eq(builds.specHash, assembled.hash)));
    if (raced !== undefined) return c.json(buildJson(raced), 200);
    throw new ApiError("internal", "Build insert failed");
  }

  if (row === undefined) throw new ApiError("internal", "Build insert returned no row");
  kickBuild(asBuildId(id), assembled.spec);

  return c.json(buildJson(row), 201);
});
