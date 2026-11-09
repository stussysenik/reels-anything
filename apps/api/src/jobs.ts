import { eq } from "drizzle-orm";
import { assets, db } from "@reels/db";
import type { FeedSpec } from "@reels/core";

export type AssetNormalizer = (assetId: string) => Promise<void>;
export type JobRunner = (buildId: string, spec: FeedSpec) => Promise<void>;

let normalizeAsset: AssetNormalizer = async (assetId) => {
  await db
    .update(assets)
    .set({ status: "ready", readyAt: Date.now() })
    .where(eq(assets.id, assetId));
};

let runBuild: JobRunner = async (buildId, spec) => {
  void buildId;
  void spec;
};

export function setAssetNormalizer(normalizer: AssetNormalizer): void {
  normalizeAsset = normalizer;
}

export function setBuildRunner(runner: JobRunner): void {
  runBuild = runner;
}

export function kickNormalize(assetId: string): void {
  void normalizeAsset(assetId).catch(async (error: unknown) => {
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
