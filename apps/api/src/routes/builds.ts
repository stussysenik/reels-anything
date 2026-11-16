import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import {
  SLIDE_STATES,
  asAssetId,
  asBuildId,
  asSlideId,
  newSlideId,
  type FeedSpec,
} from "@reels/core";
import { assetTexts, assets, builds, db, feedSources, progress, slides } from "@reels/db";
import {
  createAuthor,
  segmentBuild,
  selectionStats,
  validateBuild,
  type SegmentSource,
} from "@reels/pipeline";
import { env } from "../env";
import { ApiError } from "../errors";
import { readJson } from "../http";
import { kickBuild } from "../jobs";
import { specForFeed } from "../spec-build";
import { buildJson, slideJson, type BuildRow } from "../serialize";
import { recordMemory } from "./session";

const progressSchema = z.object({
  slideId: z.string().min(1),
  state: z.enum(SLIDE_STATES),
  positionMs: z.number().int().nonnegative().optional(),
});

const author = createAuthor({
  apiKey: env.OPENAI_API_KEY,
  baseUrl: env.OPENAI_BASE_URL,
  model: env.LLM_MODEL,
});

class BuildFailure extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "BuildFailure";
  }
}

export async function loadBuild(id: string): Promise<BuildRow> {
  const [row] = await db.select().from(builds).where(eq(builds.id, asBuildId(id)));
  if (row === undefined) throw new ApiError("not_found", "Unknown build");
  return row;
}

async function loadSegmentSources(spec: FeedSpec): Promise<SegmentSource[]> {
  const sources: SegmentSource[] = [];
  for (const source of spec.sources) {
    const [row] = await db
      .select({ asset: assets, text: assetTexts })
      .from(assets)
      .leftJoin(assetTexts, eq(assets.id, assetTexts.assetId))
      .where(eq(assets.id, asAssetId(source.assetId)));

    if (row === undefined || row.asset.status !== "ready" || row.text === null) {
      throw new BuildFailure("asset_not_ready", `Asset ${source.assetId} is not ready`);
    }
    sources.push({
      assetId: source.assetId,
      ranges: source.ranges,
      text: row.text.text,
      anchors: row.text.anchors,
    });
  }
  return sources;
}

/**
 * Inline v0 job. One row moves queued → generating → ready | failed; the
 * spec is the only input, so a retry of the same row is the same build.
 */
export async function runBuild(buildId: string, spec: FeedSpec): Promise<void> {
  const build = await loadBuild(buildId);
  if (build.status !== "queued") return;

  await db.update(builds).set({ status: "generating" }).where(eq(builds.id, build.id));

  try {
    const sources = await loadSegmentSources(spec);
    const segments = segmentBuild(spec, sources);
    if (segments.length === 0) {
      throw new BuildFailure("invalid_partition", "The spec produced no slides");
    }

    const authored = await author(segments, spec.mode);
    const rangeSources = spec.sources.map((source) => ({
      assetId: source.assetId,
      ranges: source.ranges,
    }));
    const issues = validateBuild(spec, rangeSources, segments, authored);
    const first = issues[0];
    if (first !== undefined) {
      throw new BuildFailure("invalid_partition", `${first.code}: ${first.message}`);
    }

    await db.transaction(async (tx) => {
      await tx.delete(slides).where(eq(slides.buildId, build.id));
      await tx.insert(slides).values(
        segments.map((segment, ordinal) => ({
          id: newSlideId(),
          buildId: build.id,
          ordinal,
          assetId: segment.assetId,
          start: segment.start,
          end: segment.end,
          unit: segment.unit,
          headline: authored[ordinal]?.headline ?? "",
          body: authored[ordinal]?.body ?? null,
          quote: authored[ordinal]?.quote ?? null,
          anchors: segment.anchors,
          status: "ready" as const,
        })),
      );
      await tx
        .update(builds)
        .set({
          status: "ready",
          slideCount: segments.length,
          readyAt: Date.now(),
          error: null,
        })
        .where(eq(builds.id, build.id));
    });
  } catch (error) {
    const code = error instanceof BuildFailure ? error.code : "internal";
    await db
      .update(builds)
      .set({ status: "failed", error: code, readyAt: null })
      .where(eq(builds.id, build.id));
  }
}

export const buildRoutes = new Hono();

buildRoutes.post("/:id/retry", async (c) => {
  const build = await loadBuild(c.req.param("id"));
  if (build.status !== "failed") {
    throw new ApiError("spec_invalid", "Only a failed build retries");
  }

  const assembled = await specForFeed(build.feedId, build.mode, build.budgetMs);
  if (assembled.hash !== build.specHash) {
    throw new ApiError("spec_invalid", "The source snapshot changed; create a new build");
  }

  const [row] = await db
    .update(builds)
    .set({ status: "queued", error: null })
    .where(eq(builds.id, build.id))
    .returning();

  kickBuild(build.id, assembled.spec);
  return c.json(buildJson(row ?? build), 202);
});

buildRoutes.get("/:id", async (c) => {
  const build = await loadBuild(c.req.param("id"));
  return c.json(buildJson(build));
});

buildRoutes.get("/:id/slides", async (c) => {
  const build = await loadBuild(c.req.param("id"));
  const rows = await db
    .select({ slide: slides, asset: assets, state: progress.state })
    .from(slides)
    .innerJoin(assets, eq(slides.assetId, assets.id))
    .leftJoin(progress, and(eq(progress.buildId, slides.buildId), eq(progress.slideId, slides.id)))
    .where(eq(slides.buildId, build.id))
    .orderBy(asc(slides.ordinal));

  const sourceRows = await db
    .select()
    .from(feedSources)
    .where(eq(feedSources.feedId, build.feedId))
    .orderBy(asc(feedSources.ordinal));

  const stats = selectionStats(
    rows.map((row) => row.slide),
    sourceRows.map((row) => ({ ranges: row.ranges })),
  );

  return c.json({
    build: buildJson(build),
    slides: rows.map((row) =>
      slideJson(
        row.slide,
        { kind: row.asset.kind, uri: row.asset.uri, label: row.asset.label },
        row.state ?? undefined,
      ),
    ),
    selectedMs: stats.selectedMs,
    totalMs: stats.totalMs,
  });
});

buildRoutes.post("/:id/progress", async (c) => {
  const build = await loadBuild(c.req.param("id"));
  const input = await readJson(c, progressSchema);
  const slideId = asSlideId(input.slideId);

  const [slide] = await db
    .select()
    .from(slides)
    .where(and(eq(slides.id, slideId), eq(slides.buildId, build.id)));
  if (slide === undefined) throw new ApiError("not_found", "Unknown slide");

  const now = Date.now();
  const [row] = await db
    .insert(progress)
    .values({
      buildId: build.id,
      slideId,
      state: input.state,
      positionMs: input.positionMs ?? null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [progress.buildId, progress.slideId],
      set: {
        state: input.state,
        positionMs: input.positionMs ?? null,
        updatedAt: now,
      },
    })
    .returning();

  if (input.state === "covered" || input.state === "skipped") {
    await recordMemory(build.feedId, slide, input.state);
  }

  return c.json({
    buildId: build.id,
    slideId,
    state: row?.state ?? input.state,
    positionMs: row?.positionMs ?? null,
    updatedAt: row?.updatedAt ?? now,
  });
});
