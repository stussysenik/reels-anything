import { eq } from "drizzle-orm";
import { assetTexts, assets, db } from "@reels/db";
import type { FeedSpec } from "@reels/core";
import {
  NormalizeError,
  createTranscriber,
  normalizeAsset,
  type AssetRow,
  type Storage,
} from "@reels/pipeline";
import { env } from "./env";
import { storage } from "./storage";

export type AssetNormalizer = (assetId: string) => Promise<void>;
export type JobRunner = (buildId: string, spec: FeedSpec) => Promise<void>;

const pipelineStorage: Storage = {
  put: (id, bytes, mime) => storage.put(id, bytes, mime),
  open: async (uri, start, end) => (await storage.open(uri, start, end)).stream,
  stat: (uri) => storage.stat(uri),
};

// Undefined without a key: media still normalizes through the timeline fallback.
const transcriber = createTranscriber({
  apiKey: env.OPENAI_API_KEY,
  baseUrl: env.OPENAI_BASE_URL,
  model: env.TRANSCRIBE_MODEL,
});

async function normalizeAssetJob(assetId: string): Promise<void> {
  const [row] = await db.select().from(assets).where(eq(assets.id, assetId));
  if (row === undefined || row.status === "ready") return;

  await db.update(assets).set({ status: "fetching", error: null }).where(eq(assets.id, assetId));

  try {
    const result = await normalizeAsset(row as AssetRow, {
      storage: pipelineStorage,
      transcriber,
    });

    await db.update(assets).set({ status: "normalizing" }).where(eq(assets.id, assetId));
    await db.delete(assetTexts).where(eq(assetTexts.assetId, assetId));
    await db.insert(assetTexts).values({
      assetId,
      contentKey: result.contentKey,
      text: result.text,
      anchors: result.anchors,
      extractor: result.extractor,
      extractorVersion: result.extractorVersion,
    });
    await db
      .update(assets)
      .set({
        status: "ready",
        readyAt: Date.now(),
        durationMs: result.durationMs,
        pageCount: result.pageCount,
        contentHash: result.contentKey,
        error: null,
      })
      .where(eq(assets.id, assetId));
  } catch (error) {
    const code = error instanceof NormalizeError ? error.code : "internal";
    await db.update(assets).set({ status: "failed", error: code }).where(eq(assets.id, assetId));
  }
}

let normalizeAssetImpl: AssetNormalizer = normalizeAssetJob;
let runBuild: JobRunner = async (buildId, spec) => {
  void buildId;
  void spec;
};

export function setAssetNormalizer(normalizer: AssetNormalizer): void {
  normalizeAssetImpl = normalizer;
}

export function setBuildRunner(runner: JobRunner): void {
  runBuild = runner;
}

export function kickNormalize(assetId: string): void {
  void normalizeAssetImpl(assetId).catch(async (error: unknown) => {
    const message = error instanceof Error ? error.message : "normalize failed";
    await db
      .update(assets)
      .set({ status: "failed", error: message })
      .where(eq(assets.id, assetId));
  });
}

export function kickBuild(buildId: string, spec: FeedSpec): void {
  void runBuild(buildId, spec).catch((error: unknown) => {
    console.error("build job failed", buildId, error);
  });
}
