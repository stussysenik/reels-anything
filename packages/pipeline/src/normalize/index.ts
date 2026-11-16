import { parseSource } from "@reels/core";
import type { AssetRow, NormalizedAsset, Storage, Transcriber } from "../adapters";
import { normalizeImage } from "./image";
import { normalizeMedia } from "./media";
import { normalizeNote } from "./note";
import { normalizePdf, type PdfBytesFetcher } from "./pdf";
import { normalizeWeb, type HtmlFetcher } from "./web";
import { normalizeYouTube, type TranscriptFetcher } from "./youtube";

export type NormalizeDeps = {
  storage: Storage;
  transcriber?: Transcriber;
  fetchHtml?: HtmlFetcher;
  fetchTranscript?: TranscriptFetcher;
  fetchPdf?: PdfBytesFetcher;
};

export async function normalizeAsset(
  asset: AssetRow,
  deps: NormalizeDeps,
  signal: AbortSignal = new AbortController().signal,
): Promise<NormalizedAsset> {
  switch (asset.kind) {
    case "note":
      return normalizeNote(asset);
    case "web":
      return normalizeWeb(asset, signal, { fetchHtml: deps.fetchHtml });
    case "document":
      return normalizePdf(asset, deps.storage, { fetchBytes: deps.fetchPdf });
    case "audio":
      return normalizeMedia(asset, deps.storage, deps.transcriber);
    case "video": {
      const parsed = parseSource(asset.uri);
      if (parsed.ok && parsed.source.kind === "youtube_video") {
        return normalizeYouTube(asset, { fetchTranscript: deps.fetchTranscript });
      }
      return normalizeMedia(asset, deps.storage, deps.transcriber);
    }
    case "image":
      return normalizeImage(asset);
  }
}
