/**
 * Demo library for physical and user testing.
 *
 * Every source is real and legally usable: US government films, LibriVox and
 * Internet Archive public-domain scans, Project Gutenberg and NASA feeds, and
 * MIT OCW / Walter Lewin lecture videos streamed from YouTube. Nothing is
 * copied into the repository; the API stores links and builds reels from them.
 *
 * Run the API first, then: `bun run demo` (migrates, then seeds).
 */
import { client } from "@reels/db";

const API = (
  process.env.SEED_API_URL ??
  process.env.EXPO_PUBLIC_API_URL ??
  "http://localhost:3001"
).replace(/\/$/, "");

const ASSET_TIMEOUT_MS = 180_000;
const BUILD_TIMEOUT_MS = 300_000;

type AssetJson = {
  id: string;
  kind: string;
  label: string | null;
  uri: string;
  status: string;
  durationMs: number | null;
  pageCount: number | null;
  error: string | null;
};

type FeedListItem = {
  id: string;
  name: string;
  defaultMode: "cover" | "extract";
  slideCount: number;
  dueCount: number;
  readyBuildId: string | null;
  buildStatus: string | null;
};

type FeedDetail = {
  id: string;
  name: string;
  sources: Array<{ assetId: string; ranges: Range[] }>;
};

type Build = {
  id: string;
  status: string;
  slideCount: number;
  error: string | null;
};

type Range =
  | { start: number; end: number; unit: "time" }
  | { start: number; end: number; unit: "page" };

// ---- sources (verified reachable, 2026-11-10) ------------------------------

const LECTURE_LINEAR_ALGEBRA = "https://www.youtube.com/watch?v=ZK3O402wf1c";
const LECTURE_PHYSICS = "https://www.youtube.com/watch?v=wWnfJ0-xXRE";
const FILM_DUCK_AND_COVER = "https://archive.org/download/DuckandC1951/DuckandC1951_512kb.mp4";
const AUDIO_ART_OF_WAR =
  "https://archive.org/download/art_of_war_librivox/art_of_war_01-02_sun_tzu_64kb.mp3";
const PDF_AESOP =
  "https://archive.org/download/aesop_fables_volume_one_librivox/aesops_fables_one_1012.pdf";
const IMAGE_EARTH =
  "https://images-assets.nasa.gov/image/PIA12348/PIA12348~orig.jpg";

const FEED_GUTENBERG = "https://www.gutenberg.org/cache/epub/feeds/today.rss";
const FEED_NASA_IMAGES = "https://www.nasa.gov/rss/dyn/lg_image_of_the_day.rss";
const FEED_NASA_NEWS = "https://www.nasa.gov/rss/dyn/breaking_news.rss";

const NOTE = [
  "Testing notes for Reels Anything.",
  "Add a source from the library, then choose Finish to cover all of it or Skim to cut it down to a budget. Every reel is a fixed cut; changing the source ranges makes a new one.",
  "Swipe up for the next slide. The reel plays each range and marks it covered when it reaches the end. Skip defers a slide one day instead of dropping it.",
  "The source action opens the exact page, timestamp, or paragraph the slide came from. Review returns what is due first.",
  "This note is the offline case: no network, no transcript, just paragraphs and a timer. It should always build, even when a feed or a video does not.",
].join("\n\n");

type SourceSpec =
  | { uri: string; kind?: "note"; feed?: never; limit?: never }
  | { feed: string; limit?: number; uri?: never; kind?: never };

type ReelSpec = {
  name: string;
  mode: "cover" | "extract";
  budgetMs: number | null;
  sources: SourceSpec[];
};

const REELS: ReelSpec[] = [
  {
    name: "Linear algebra · Lec 1",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: LECTURE_LINEAR_ALGEBRA }],
  },
  {
    name: "Physics · 8.01x Intro",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: LECTURE_PHYSICS }],
  },
  {
    name: "Duck and Cover (1951)",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: FILM_DUCK_AND_COVER }],
  },
  {
    name: "The Art of War · Book I",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: AUDIO_ART_OF_WAR }],
  },
  {
    name: "Aesop's Fables (PDF)",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: PDF_AESOP }],
  },
  {
    name: "Earth from Apollo 17",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: IMAGE_EARTH }],
  },
  {
    name: "Field notes",
    mode: "cover",
    budgetMs: null,
    sources: [{ uri: NOTE, kind: "note" }],
  },
  {
    name: "Gutenberg · New ebooks",
    mode: "cover",
    budgetMs: null,
    sources: [{ feed: FEED_GUTENBERG, limit: 5 }],
  },
  {
    name: "NASA · Image of the Day",
    mode: "cover",
    budgetMs: null,
    sources: [{ feed: FEED_NASA_IMAGES, limit: 4 }],
  },
  {
    name: "NASA · News brief",
    mode: "extract",
    budgetMs: 5 * 60_000,
    sources: [{ feed: FEED_NASA_NEWS, limit: 5 }],
  },
];

const REVIEW_REEL = "Gutenberg · New ebooks";
const REVIEW_SLIDES = 3;

// ---- plumbing -------------------------------------------------------------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined) headers.set("content-type", "application/json");
  const response = await fetch(`${API}${path}`, { ...init, headers });
  const payload = (await response.json().catch(() => null)) as
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `${response.status} ${response.statusText}`);
  }
  return payload as T;
}

async function waitForAsset(id: string): Promise<AssetJson> {
  const deadline = Date.now() + ASSET_TIMEOUT_MS;
  for (;;) {
    const asset = await request<AssetJson>(`/assets/${id}`);
    if (asset.status === "ready" || asset.status === "failed") return asset;
    if (Date.now() > deadline) return asset;
    await sleep(1_000);
  }
}

async function waitForBuild(id: string): Promise<Build> {
  const deadline = Date.now() + BUILD_TIMEOUT_MS;
  for (;;) {
    const build = await request<Build>(`/builds/${id}`);
    if (build.status === "ready" || build.status === "failed") return build;
    if (Date.now() > deadline) return build;
    await sleep(1_000);
  }
}

const rangeFor = (asset: AssetJson): Range | null => {
  if (asset.kind === "document") {
    return asset.pageCount === null || asset.pageCount <= 0
      ? null
      : { start: 0, end: asset.pageCount, unit: "page" };
  }
  return asset.durationMs === null || asset.durationMs <= 0
    ? null
    : { start: 0, end: asset.durationMs, unit: "time" };
};

// ---- run ------------------------------------------------------------------

async function main(): Promise<void> {
  const health = await request<{ ok: boolean }>("/health").catch(() => null);
  if (health === null || health.ok !== true) {
    console.error(`Cannot reach the API at ${API}.`);
    console.error("Start it first: bun run dev:api");
    process.exit(1);
  }

  console.log(`Seeding ${API}\n`);

  const feedList = await request<{ feeds: FeedListItem[] }>("/feeds");
  const feedsByName = new Map(feedList.feeds.map((feed) => [feed.name, feed]));

  const warnings: string[] = [];
  const report: Array<{ name: string; result: string }> = [];
  let reviewBuild: { feedId: string; buildId: string } | null = null;

  // Adding a link again is the seed's refresh: the API re-probes missing or
  // drifted media, retries failures, and otherwise returns the existing asset.
  const ensureAsset = async (uri: string, kind?: "note"): Promise<AssetJson | null> => {
    const created = await request<AssetJson>("/assets", {
      method: "POST",
      body: JSON.stringify({ uri, kind }),
    });
    const settled = await waitForAsset(created.id);
    if (settled.status !== "ready") {
      warnings.push(`${settled.label ?? settled.uri}: ${settled.error ?? settled.status}`);
      return null;
    }
    return settled;
  };

  /** Feed sources expand to many assets; the reel needs all of them. */
  const ensureFeedAssets = async (source: SourceSpec): Promise<AssetJson[] | null> => {
    if (source.feed === undefined) {
      const asset = await ensureAsset(source.uri, source.kind);
      return asset === null ? null : [asset];
    }

    const ingested = await request<{ assets: AssetJson[] }>("/assets/feed", {
      method: "POST",
      body: JSON.stringify({ url: source.feed, limit: source.limit }),
    });

    const ready: AssetJson[] = [];
    for (const asset of ingested.assets) {
      const settled =
        asset.status === "ready" || asset.status === "failed" ? asset : await waitForAsset(asset.id);
      if (settled.status === "ready") ready.push(settled);
      else warnings.push(`${settled.label ?? settled.id}: ${settled.error ?? settled.status}`);
    }
    return ready.length === 0 ? null : ready;
  };

  for (const reel of REELS) {
    try {
      const sources: Array<{ asset: AssetJson; ranges: Range[] }> = [];
      for (const source of reel.sources) {
        const assets = await ensureFeedAssets(source);
        for (const asset of assets ?? []) {
          const ranges = rangeFor(asset);
          if (ranges === null) {
            warnings.push(`${reel.name}: ${asset.label ?? asset.id} has no finite extent`);
            continue;
          }
          sources.push({ asset, ranges: [ranges] });
        }
      }

      if (sources.length === 0) {
        report.push({ name: reel.name, result: "skipped · no ready sources" });
        continue;
      }

      const wanted = sources.map((entry) => ({
        assetId: entry.asset.id,
        ranges: entry.ranges,
      }));

      let feed = feedsByName.get(reel.name);
      if (feed !== undefined) {
        const detail = await request<FeedDetail>(`/feeds/${feed.id}`);
        const same =
          detail.sources.length === wanted.length &&
          detail.sources.every((row, index) => {
            const target = wanted[index];
            if (
              target === undefined ||
              row.assetId !== target.assetId ||
              row.ranges.length !== target.ranges.length
            ) {
              return false;
            }
            return row.ranges.every((range, offset) => {
              const other = target.ranges[offset];
              return (
                other !== undefined &&
                other.start === range.start &&
                other.end === range.end &&
                other.unit === range.unit
              );
            });
          });

        // A source gained a real extent since the reel was cut; archive the old
        // cut and lay down a new one over the corrected ranges.
        if (!same) {
          await request(`/feeds/${feed.id}`, { method: "DELETE" });
          feedsByName.delete(reel.name);
          feed = undefined;
        }
      }

      if (feed === undefined) {
        const created = await request<{ id: string }>("/feeds", {
          method: "POST",
          body: JSON.stringify({
            name: reel.name,
            defaultMode: reel.mode,
            sources: sources.map((entry) => ({ assetId: entry.asset.id, ranges: entry.ranges })),
          }),
        });
        feed = {
          id: created.id,
          name: reel.name,
          defaultMode: reel.mode,
          slideCount: 0,
          dueCount: 0,
          readyBuildId: null,
          buildStatus: null,
        };
        feedsByName.set(reel.name, feed);
      }


      // Ask for the build every time: the API returns the existing build for an
      // unchanged spec and a new one when a source's content changed.
      const requested = await request<Build>(`/feeds/${feed.id}/builds`, {
        method: "POST",
        body: JSON.stringify(
          reel.mode === "extract"
            ? { mode: reel.mode, budgetMs: reel.budgetMs }
            : { mode: reel.mode },
        ),
      });
      let settled =
        requested.status === "ready" || requested.status === "failed"
          ? requested
          : await waitForBuild(requested.id);

      if (settled.status === "failed") {
        const retried = await request<Build>(`/builds/${settled.id}/retry`, { method: "POST" });
        settled = retried.status === "ready" ? retried : await waitForBuild(retried.id);
      }
      if (settled.status !== "ready") {
        report.push({ name: reel.name, result: `failed · ${settled.error ?? settled.status}` });
        continue;
      }
      const buildId = settled.id;

      const slides = await request<{ slides: unknown[] }>(`/builds/${buildId}/slides`);
      const count = slides.slides.length;
      report.push({ name: reel.name, result: `${count} slides · ready` });

      if (reel.name === REVIEW_REEL && feed.dueCount === 0) {
        reviewBuild = { feedId: feed.id, buildId };
      }
    } catch (error) {
      report.push({
        name: reel.name,
        result: `failed · ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  const width = Math.max(...report.map((row) => row.name.length), 12);
  for (const row of report) {
    console.log(`  ${row.name.padEnd(width)}  ${row.result}`);
  }

  if (warnings.length > 0) {
    console.log("\n  Source warnings");
    for (const warning of new Set(warnings)) console.log(`  · ${warning}`);
  }

  if (reviewBuild !== null) {
    try {
      const slides = await request<{
        slides: Array<{ id: string; assetId: string; start: number; end: number }>;
      }>(`/builds/${reviewBuild.buildId}/slides`);

      for (const slide of slides.slides.slice(0, REVIEW_SLIDES)) {
        await request(`/builds/${reviewBuild.buildId}/progress`, {
          method: "POST",
          body: JSON.stringify({ slideId: slide.id, state: "covered" }),
        });
      }

      // Covered memory is due tomorrow; pull it forward so Review is testable now.
      await client.execute({
        sql: "UPDATE memory SET due_at = ? WHERE feed_id = ?",
        args: [Date.now() - 60_000, reviewBuild.feedId],
      });

      const due = (
        await request<{ feeds: FeedListItem[] }>("/feeds")
      ).feeds.find((feed) => feed.id === reviewBuild?.feedId)?.dueCount;
      console.log(`\n  Review ready on “${REVIEW_REEL}”: ${due ?? REVIEW_SLIDES} due`);
    } catch (error) {
      warnings.push(`review seed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const ready = report.filter((row) => row.result.endsWith("ready")).length;
  console.log(`\n  ${ready}/${report.length} reels ready`);
  if (ready > 0) {
    console.log("  Open the app: bun run dev:app   (see README › Run on a phone)");
  }
  client.close();
  if (ready === 0) process.exit(1);
}

await main();
