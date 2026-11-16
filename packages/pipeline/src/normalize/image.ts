import { contentKey } from "@reels/core";
import type { AssetRow, NormalizedAsset } from "../adapters";
import { assetLabel } from "./label";

export const IMAGE_EXTRACTOR = "image";
export const IMAGE_EXTRACTOR_VERSION = "1";
/** A still is a five-second reel, like a photo post. */
export const IMAGE_DURATION_MS = 5_000;

/**
 * Pictures have no text layer to extract, but they still need a finite extent
 * so they can be ranged, partitioned, and played. One anchor covers the still.
 */
export function normalizeImage(asset: AssetRow): NormalizedAsset {
  const label = assetLabel(asset.label, asset.uri, "Image");
  const durationMs =
    asset.durationMs !== null && asset.durationMs > 0 ? asset.durationMs : IMAGE_DURATION_MS;

  return {
    text: label,
    anchors: [{ t0: 0, t1: durationMs }],
    durationMs,
    pageCount: null,
    contentKey: contentKey(label),
    extractor: IMAGE_EXTRACTOR,
    extractorVersion: IMAGE_EXTRACTOR_VERSION,
  };
}
