import { Hono } from "hono";
import { and, asc, desc, eq, lte } from "drizzle-orm";
import {
  advance,
  asBuildId,
  asFeedId,
  DAY_MS,
  initialMemory,
  type MemoryEvent,
} from "@reels/core";
import { assets, builds, db, feeds, memory, progress, slides } from "@reels/db";
import { ApiError } from "../errors";
import { buildJson, slideJson, type BuildRow, type SlideRow } from "../serialize";

const SESSION_MODES = ["finish", "skim", "review"] as const;
type SessionMode = (typeof SESSION_MODES)[number];

const buildModeFor = (mode: SessionMode): "cover" | "extract" | undefined =>
  mode === "finish" ? "cover" : mode === "skim" ? "extract" : undefined;

type SlideMemoryKey = {
  assetId: string;
  start: number;
  end: number;
  unit: string;
};

const keyOf = (value: SlideMemoryKey): string =>
  `${value.assetId}:${value.start}:${value.end}:${value.unit}`;

/**
 * Progress drives the review ladder. Covered upserts a record keyed by the
 * covered interval; a repeated covering advances one rung. A skipped interval
 * that already has a record is deferred one day and keeps its rung.
 */
export async function recordMemory(
  feedId: string,
  slide: SlideRow,
  event: MemoryEvent,
  now = Date.now(),
): Promise<void> {
  const where = and(
    eq(memory.feedId, asFeedId(feedId)),
    eq(memory.assetId, slide.assetId),
    eq(memory.start, slide.start),
    eq(memory.end, slide.end),
  );
  const [existing] = await db.select().from(memory).where(where);

  if (event === "skipped") {
    if (existing === undefined) return;
    await db.update(memory).set({ dueAt: now + DAY_MS, updatedAt: now }).where(where);
    return;
  }

  if (existing === undefined) {
    const start = initialMemory(now);
    await db
      .insert(memory)
      .values({
        feedId: asFeedId(feedId),
        assetId: slide.assetId,
        start: slide.start,
        end: slide.end,
        unit: slide.unit,
        step: start.step,
        dueAt: start.dueAt,
        reps: 1,
        updatedAt: now,
      })
      .onConflictDoNothing();
    return;
  }

  const next = advance(existing.step, "covered", now);
  await db
    .update(memory)
    .set({ step: next.step, dueAt: next.dueAt, reps: existing.reps + 1, updatedAt: now })
    .where(where);
}

async function loadRows(buildId: string) {
  return db
    .select({ slide: slides, asset: assets, state: progress.state })
    .from(slides)
    .innerJoin(assets, eq(slides.assetId, assets.id))
    .leftJoin(progress, and(eq(progress.buildId, slides.buildId), eq(progress.slideId, slides.id)))
    .where(eq(slides.buildId, asBuildId(buildId)))
    .orderBy(asc(slides.ordinal));
}

type SlideRowSet = Awaited<ReturnType<typeof loadRows>>;

const dueMatches = (rows: SlideRowSet, due: SlideMemoryKey[]): number => {
  const keys = new Set(rows.map((row) => keyOf(row.slide)));
  return due.filter((entry) => keys.has(keyOf(entry))).length;
};

async function chooseBuild(
  feedId: string,
  mode: SessionMode,
  due: SlideMemoryKey[],
): Promise<{ build: BuildRow; rows: SlideRowSet } | null> {
  const buildMode = buildModeFor(mode);
  const ready = await db
    .select()
    .from(builds)
    .where(
      and(
        eq(builds.feedId, asFeedId(feedId)),
        eq(builds.status, "ready"),
        buildMode === undefined ? undefined : eq(builds.mode, buildMode),
      ),
    )
    .orderBy(desc(builds.createdAt));

  if (mode !== "review") {
    const build = ready[0];
    return build === undefined ? null : { build, rows: await loadRows(build.id) };
  }

  let best: { build: BuildRow; rows: SlideRowSet; matches: number } | null = null;
  for (const build of ready) {
    const rows = await loadRows(build.id);
    const matches = dueMatches(rows, due);
    if (best === null || matches > best.matches) best = { build, rows, matches };
    if (matches === due.length) break;
  }
  return best === null ? null : { build: best.build, rows: best.rows };
}

export const sessionRoutes = new Hono();

sessionRoutes.get("/", async (c) => {
  const mode = c.req.query("mode") ?? "finish";
  const feedId = c.req.query("feedId");
  if (!SESSION_MODES.includes(mode as SessionMode)) {
    throw new ApiError("spec_invalid", "mode must be finish, skim, or review");
  }
  if (feedId === undefined || feedId.length === 0) {
    throw new ApiError("spec_invalid", "feedId is required");
  }
  const sessionMode = mode as SessionMode;

  const [feed] = await db.select().from(feeds).where(eq(feeds.id, asFeedId(feedId)));
  if (feed === undefined || feed.archivedAt !== null) {
    throw new ApiError("not_found", "Unknown feed");
  }

  const now = Date.now();
  const dueRows = await db
    .select()
    .from(memory)
    .where(and(eq(memory.feedId, feed.id), lte(memory.dueAt, now)))
    .orderBy(asc(memory.dueAt));

  const chosen = await chooseBuild(feed.id, sessionMode, dueRows);
  if (chosen === null) {
    return c.json({
      mode: sessionMode,
      feedId: feed.id,
      buildId: null,
      covered: 0,
      total: 0,
      due: 0,
      slides: [],
    });
  }

  const { build, rows } = chosen;
  const dueCount = dueMatches(rows, dueRows);
  const covered = rows.filter((row) => row.state === "covered").length;
  let ordered = rows;

  if (sessionMode === "review") {
    const byKey = new Map(rows.map((row) => [keyOf(row.slide), row]));
    const seen = new Set<string>();
    const first: SlideRowSet = [];
    for (const entry of dueRows) {
      const row = byKey.get(keyOf(entry));
      if (row !== undefined && !seen.has(row.slide.id)) {
        first.push(row);
        seen.add(row.slide.id);
      }
    }
    const lastCovered = rows.reduce(
      (max, row) => (row.state === "covered" ? Math.max(max, row.slide.ordinal) : max),
      -1,
    );
    const resume = rows.filter(
      (row) => row.slide.ordinal > lastCovered && !seen.has(row.slide.id),
    );
    ordered = [...first, ...resume];
  }

  return c.json({
    mode: sessionMode,
    feedId: feed.id,
    build: buildJson(build),
    buildId: build.id,
    covered,
    total: rows.length,
    due: dueCount,
    slides: ordered.map((row) =>
      slideJson(
        row.slide,
        { kind: row.asset.kind, uri: row.asset.uri, label: row.asset.label },
        row.state ?? undefined,
      ),
    ),
  });
});
