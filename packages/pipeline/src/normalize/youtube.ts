import { contentKey, parseSource } from "@reels/core";
import { YoutubeTranscript } from "youtube-transcript";
import type { AssetRow, NormalizedAsset } from "../adapters";
import { NormalizeError } from "../errors";

export const YOUTUBE_EXTRACTOR = "youtube-transcript";
export const YOUTUBE_EXTRACTOR_VERSION = "1";

export type TranscriptEntry = {
  text: string;
  offset: number;
  duration: number;
};

export type TranscriptFetcher = (videoId: string) => Promise<TranscriptEntry[]>;

const defaultFetcher: TranscriptFetcher = async (videoId) => {
  try {
    return await YoutubeTranscript.fetchTranscript(videoId);
  } catch {
    throw new NormalizeError("no_transcript", "This video has no available captions");
  }
};

export type YouTubeNormalizeDeps = {
  fetchTranscript?: TranscriptFetcher;
};

export async function normalizeYouTube(
  asset: AssetRow,
  deps: YouTubeNormalizeDeps = {},
): Promise<NormalizedAsset> {
  const parsed = parseSource(asset.uri);
  if (!parsed.ok || parsed.source.kind !== "youtube_video") {
    throw new NormalizeError("invalid_input", "Not a YouTube video");
  }

  const fetchTranscript = deps.fetchTranscript ?? defaultFetcher;
  const entries = await fetchTranscript(parsed.source.ref);

  const usable = entries
    .map((entry) => ({ ...entry, text: entry.text.replace(/\s+/g, " ").trim() }))
    .filter((entry) => entry.text.length > 0);

  if (usable.length === 0) {
    throw new NormalizeError("no_transcript", "This video has no available captions");
  }

  const text = usable.map((entry) => entry.text).join("\n\n");
  const anchors = usable.map((entry) => ({
    t0: Math.round(entry.offset),
    t1: Math.round(entry.offset + entry.duration),
  }));

  return {
    text,
    anchors,
    durationMs: anchors.at(-1)?.t1 ?? null,
    pageCount: null,
    contentKey: contentKey(text),
    extractor: YOUTUBE_EXTRACTOR,
    extractorVersion: YOUTUBE_EXTRACTOR_VERSION,
  };
}
